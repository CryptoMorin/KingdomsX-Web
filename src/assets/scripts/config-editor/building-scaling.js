import { element } from "./dom.js";
import { analyzeExpression, openExpressionEditorDialog } from "./expression-assist.js";
import { evaluateExpressionWithSteps, formatExpressionResult } from "./expression-evaluator.js";
import { canMaterializeEffectiveEntry } from "./inherited-settings.js";
import { parseAnchorName } from "./kingdoms-yaml.js";
import { BUILDING_LEVEL_PREVIEW_LIMIT, configuredBuildingMaxLevel, DEFAULT_BUILDING_LEVELS } from "./schematic-catalog.js";
import { labelForKey } from "./schema-options.js";
import { formatStringLiteral, parseSimpleLiteral, pathKey } from "./yaml-source.js";

const KNOWN_SCALING_FIELDS = [
  { path: ["upgrade-cost"], label: "Upgrade cost" },
  { path: ["cost"], label: "Purchase cost" },
  { path: ["sell"], label: "Sell refund" },
  { path: ["durability"], label: "Durability" },
  { path: ["range"], label: "Range" },
  { path: ["cooldown"], label: "Cooldown" },
  { path: ["speed"], label: "Speed" },
  { path: ["damage"], label: "Damage" },
  { path: ["max-ammo"], label: "Max ammo" },
  { path: ["max-targets"], label: "Max targets" },
  { path: ["fuel", "capacity"], label: "Fuel capacity" },
  { path: ["fuel", "every"], label: "Fuel interval" },
  { path: ["fuel", "fill-cost"], label: "Fuel fill cost" },
  { path: ["capacity"], label: "Capacity" },
  { path: ["interval"], label: "Interval" },
  { path: ["amount"], label: "Amount" }
];

const IGNORED_EXTRA_ROOTS = new Set([
  "item",
  "items",
  "hologram",
  "holograms",
  "effects",
  "sounds",
  "particles",
  "conditions",
  "condition",
  "name",
  "lore",
  "skull",
  "material",
  "max-level",
  "limits"
]);

const SPECIAL_SYNTAX_KINDS = new Set([
  "alias",
  "anchor",
  "function-call",
  "imported-anchor",
  "imported-anchor-template",
  "module-template",
  "named-function-call"
]);

export function buildBuildingScalingModel(effectiveIndex, localIndex, {
  schemaId = ""
} = {}) {
  const buildingType = schemaId === "Turrets/turret"
    ? "Turret"
    : schemaId === "Structures/structure"
      ? "Structure"
      : "";

  if (!buildingType || !effectiveIndex) {
    return null;
  }

  const rawMaxLevel = configuredBuildingMaxLevel(effectiveIndex) ?? DEFAULT_BUILDING_LEVELS;
  const maxLevel = Math.min(rawMaxLevel, BUILDING_LEVEL_PREVIEW_LIMIT);
  const capped = rawMaxLevel > maxLevel;
  const levels = Array.from({ length: maxLevel }, (_, offset) => offset + 1);
  const seenKeys = new Set();
  const candidates = [];

  for (const field of KNOWN_SCALING_FIELDS) {
    const key = pathKey(field.path);
    const entry = effectiveIndex.byPath.get(key);

    if (!entry || entry.container) {
      continue;
    }

    seenKeys.add(key);
    candidates.push({
      key,
      path: field.path,
      label: field.label,
      entry,
      isKnown: true
    });
  }

  for (const entry of effectiveIndex.entries) {
    if (entry.container || seenKeys.has(pathKey(entry.path))) {
      continue;
    }

    if (entry.path.some((segment) => IGNORED_EXTRA_ROOTS.has(segment))) {
      continue;
    }

    const expression = extractScalarFormula(entry.source);

    if (!expression) {
      continue;
    }

    const analysis = analyzeExpression(expression);

    if (!analysis.variables.some((variable) => variable === "lvl" || variable === "level")) {
      continue;
    }

    seenKeys.add(pathKey(entry.path));
    candidates.push({
      key: pathKey(entry.path),
      path: entry.path,
      label: entry.path.map(labelForKey).join(" → "),
      entry,
      isKnown: false
    });
  }

  const rows = candidates
    .map((candidate) => evaluateScalingRow(candidate, levels, localIndex))
    .filter(Boolean);

  if (!rows.length) {
    return null;
  }

  return {
    buildingType,
    configuredMaxLevel: rawMaxLevel,
    maxLevel,
    capped,
    levels,
    rows
  };
}

export function createBuildingScalingController(elements, {
  onSelectLevel,
  onUpdateFormula,
  onOverrideFormula,
  onOpenSetting,
  onOpenSchematic,
  onBackToSettings
}) {
  let activeLevel = 1;

  const setLevelHighlight = (level) => {
    activeLevel = level;
    elements.scalingTable.querySelectorAll("[data-scaling-level]").forEach((cell) => {
      const matches = cell.dataset.scalingLevel === String(level);
      cell.classList.toggle("is-active-level", matches);

      if (cell.matches("button")) {
        cell.setAttribute("aria-pressed", matches ? "true" : "false");
      }
    });
  };

  const render = ({
    model,
    activeLevel: requestedLevel = 1,
    hasPreview = false,
    hasSchematic = false,
    editable = true
  }) => {
    if (!model) {
      return false;
    }

    activeLevel = Math.max(1, Math.min(model.maxLevel, requestedLevel || 1));
    elements.scalingEyebrow.textContent = `${model.buildingType} level progression`;
    elements.scalingMeta.replaceChildren(
      element("span", "editor-pill fw-bold d-inline-flex align-items-center", `Max level ${model.configuredMaxLevel}`),
      ...(model.capped
        ? [element("span", "editor-pill fw-bold d-inline-flex align-items-center", `Showing levels 1-${model.maxLevel} of ${model.configuredMaxLevel}`)]
        : [])
    );

    elements.scalingViewSchematic.hidden = !hasPreview;
    elements.scalingViewSchematic.querySelector("span").textContent = hasSchematic ? "View schematic" : "3D preview";

    const headRow = element("tr");
    const settingCol = element("th", "editor-scaling-sticky-col position-sticky top-0 start-0 z-3 fw-semibold text-start");
    settingCol.scope = "col";
    settingCol.textContent = "Setting";
    headRow.append(settingCol);

    for (const level of model.levels) {
      const col = element("th", "position-sticky top-0 z-2");
      col.scope = "col";
      col.dataset.scalingLevel = String(level);
      col.classList.toggle("is-active-level", level === activeLevel);
      const levelBtn = element(
        "button",
        "btn btn-sm btn-link text-nowrap text-decoration-none fw-bold p-0 editor-scaling-level-btn",
        `Level ${level}`
      );
      levelBtn.type = "button";
      levelBtn.dataset.scalingLevel = String(level);
      levelBtn.setAttribute("aria-pressed", level === activeLevel ? "true" : "false");
      levelBtn.addEventListener("click", () => {
        setLevelHighlight(level);
        onSelectLevel(level);
      });
      col.append(levelBtn);
      headRow.append(col);
    }

    const actionsCol = element("th", "position-sticky top-0 z-2");
    actionsCol.scope = "col";
    actionsCol.textContent = "Actions";
    headRow.append(actionsCol);

    const thead = element("thead", "align-middle");
    thead.append(headRow);
    const tbody = element("tbody");

    for (const row of model.rows) {
      const tr = element("tr");
      const labelCell = element("th", "editor-scaling-sticky-col position-sticky start-0 z-1 fw-semibold text-start");
      labelCell.scope = "row";

      const titleLine = element("div", "d-flex flex-wrap align-items-center gap-2");
      titleLine.append(element("span", "", row.label));

      if (row.inherited) {
        const badge = element(
          "span",
          "editor-pill fw-bold text-break mw-100",
          row.origin ? `Inherited · ${row.origin}` : "Inherited"
        );
        titleLine.append(badge);
      }

      if (row.dynamicPlaceholder) {
        titleLine.append(element("span", "editor-pill fw-bold", "Needs live value"));
      } else if (row.problem) {
        const warn = element("span", "editor-pill fw-bold text-warning", "Check formula");
        warn.title = row.problem;
        titleLine.append(warn);
      }

      const formulaCode = element("code", "d-block editor-scaling-formula mt-1 text-truncate", row.formula);
      formulaCode.title = row.formula;
      labelCell.append(titleLine, formulaCode);
      tr.append(labelCell);

      for (const cellData of row.values) {
        const td = element("td", "font-monospace");

        if (cellData.level) {
          td.dataset.scalingLevel = String(cellData.level);
          td.classList.toggle("is-active-level", cellData.level === activeLevel);
        }

        if (cellData.error) {
          td.classList.add("text-warning");
          td.title = cellData.error;
        } else if (cellData.liveValue) {
          td.classList.add("text-secondary");
          td.title = "Depends on live server placeholders";
        }

        td.textContent = cellData.text;
        tr.append(td);
      }

      const actionCell = element("td");
      const actionWrap = element("div", "editor-scaling-actions d-inline-flex align-items-center gap-1");
      const canEditLocal = canEditScalingRow(row, editable);
      const canOverride = canOverrideScalingRow(row, editable);

      if (canEditLocal || canOverride) {
        const editBtn = element(
          "button",
          "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-1",
          canOverride ? "Override here" : "Edit formula"
        );
        editBtn.type = "button";
        editBtn.setAttribute(
          "aria-label",
          canOverride ? `Override ${row.label} in this file` : `Edit formula for ${row.label}`
        );
        editBtn.addEventListener("click", () => {
          openExpressionEditorDialog({
            language: "math",
            eyebrow: `${model.buildingType} formula`,
            title: canOverride ? `Override ${row.label}` : `Edit ${row.label}`,
            value: row.formula,
            defaultSource: row.formula,
            saveLabel: canOverride ? "Save override" : "Save formula",
            onSave: (nextFormula) => {
              const formatted = formatStringLiteral(nextFormula, row.isLocal ? row.entry.source : undefined);

              if (canOverride) {
                return onOverrideFormula(row.path, formatted);
              }

              return onUpdateFormula(row.path, formatted);
            }
          });
        });
        actionWrap.append(editBtn);
      }

      const jumpBtn = element("button", "btn btn-sm btn-site-secondary", row.isLocal ? "Show in config" : "Source");
      jumpBtn.type = "button";
      jumpBtn.title = row.isLocal ? `Show ${row.label} in config` : `Show the source of ${row.label}`;
      jumpBtn.setAttribute("aria-label", jumpBtn.title);
      jumpBtn.addEventListener("click", () => onOpenSetting(row));
      actionWrap.append(jumpBtn);

      actionCell.append(actionWrap);
      tr.append(actionCell);
      tbody.append(tr);
    }

    elements.scalingTable.style.setProperty("--editor-table-columns", String(headRow.cells.length));
    elements.scalingTable.replaceChildren(thead, tbody);
    return true;
  };

  elements.scalingViewSchematic.addEventListener("click", () => {
    onOpenSchematic(activeLevel);
  });

  elements.scalingBackSettings.addEventListener("click", () => {
    onBackToSettings();
  });

  return { render, setActiveLevel: setLevelHighlight };
}

export function canEditScalingRow(row, editable = true) {
  const syntaxEntry = row?.localEntry ?? row?.entry;

  return Boolean(
    editable
    && row?.isLocal
    && !SPECIAL_SYNTAX_KINDS.has(syntaxEntry?.syntax?.kind)
    && !parseAnchorName(syntaxEntry?.source)
  );
}

export function canOverrideScalingRow(row, editable = true) {
  return Boolean(
    editable
    && row
    && !row.isLocal
    && canMaterializeEffectiveEntry(row.entry)
    && !row.entry?.annotations?.some((annotation) => annotation.id === "final")
  );
}

function evaluateScalingRow(candidate, levels, localIndex) {
  const formula = extractScalarFormula(candidate.entry.source);

  if (!formula) {
    return null;
  }

  const localEntry = localIndex?.byPath?.get(candidate.key) ?? null;
  const isLocal = Boolean(localEntry);
  const row = {
    path: candidate.path,
    label: candidate.label,
    formula,
    entry: candidate.entry,
    localEntry,
    isLocal,
    inherited: !isLocal || Boolean(candidate.entry.inherited || candidate.entry.generated),
    origin: candidate.entry.origin || candidate.entry.generatedBy || "",
    values: []
  };

  if (/%[A-Za-z0-9_@.-]+%|\{[A-Za-z0-9_@.-]+\}/.test(formula)) {
    return liveScalingRow(row, levels);
  }

  for (const level of levels) {
    const result = evaluateExpressionWithSteps(formula, { lvl: level, level });

    if (result.problem) {
      if (result.missingVariable) {
        return liveScalingRow(row, levels);
      }

      row.problem ??= result.problem;
      row.values.push({ level, text: "Invalid", error: result.problem });
    } else {
      row.values.push({ level, text: formatExpressionResult(result.value, result.resultType) });
    }
  }

  return !candidate.isKnown && row.values.every((cell) => cell.error) ? null : row;
}

function liveScalingRow(row, levels) {
  return {
    ...row,
    dynamicPlaceholder: true,
    values: levels.map((level) => ({ level, text: "Live", liveValue: true }))
  };
}

function extractScalarFormula(source) {
  const parsed = parseSimpleLiteral(source).value;

  return String(parsed ?? source ?? "").trim();
}
