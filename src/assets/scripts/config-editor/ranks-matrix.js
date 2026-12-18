import Sortable from "sortablejs";
import { element, iconButton, pluralize } from "./dom.js";
import { KINGDOM_PERMISSIONS } from "./editor-values.js";
import { classifySequenceItem, parseAliasName, parseAnchorName } from "./kingdoms-yaml.js";
import { labelForKey } from "./schema-options.js";
import { directChildren } from "./yaml-path.js";
import {
  applyDocumentTransaction,
  detachDocumentAlias,
  formatSimpleSequence,
  formatStringLiteral,
  insertDocumentValue,
  parseSimpleLiteral,
  pathKey,
  replaceDocumentValue
} from "./yaml-source.js";

const RANK_SCOPES = [
  { id: "kingdom-ranks", label: "Kingdom ranks", categoryPath: ["permission-categories"] },
  { id: "national-ranks", label: "National ranks", categoryPath: ["national-permission-categories"] }
];

const KNOWN_PERMISSION_INDEX = new Map(KINGDOM_PERMISSIONS.map((permission, index) => [permission, index]));

export function availableRankScopes(index) {
  return RANK_SCOPES.filter(({ id }) => index?.byPath?.has(id));
}

export function buildRanksMatrixModel(index, { scope = "" } = {}) {
  const scopes = availableRankScopes(index);
  const selectedScope = scopes.find((candidate) => candidate.id === scope)
    ?? scopes[0]
    ?? RANK_SCOPES[0];
  const scopeId = selectedScope.id;
  const rawRanks = directChildren(index, [scopeId]);
  const member = rawRanks.length > 1
    ? resolveEntryPermissions(index, [...rawRanks.at(-1).path, "permissions"])
    : null;
  const memberPermissions = member?.permissions ?? [];

  const ranks = rawRanks.map(({ key, path }, position) => {
    const resolved = resolveEntryPermissions(index, [...path, "permissions"], memberPermissions);
    const memberIssue = resolved.usesMemberMacro && member?.unsupportedReason;

    return {
      key,
      path,
      name: readScalarText(index, [...path, "name"]) || labelForKey(key),
      symbol: readScalarText(index, [...path, "symbol"]),
      isLeader: position === 0,
      ...resolved,
      unsupportedReason: memberIssue ? "Resolve the default member permissions before editing @MEMBER." : resolved.unsupportedReason,
      permissionSet: new Set(resolved.permissions)
    };
  });

  const categories = buildPermissionCategories(index, selectedScope.categoryPath, ranks);

  return {
    scopes,
    scope: scopeId,
    ranks,
    categories,
    defaultMemberPermissions: memberPermissions
  };
}

export function toggleRankPermission(document, rank, permission, {
  allowAliasDetach = false,
  allowMemberExpand = false,
  defaultMemberPermissions = []
} = {}) {
  if (!document?.editable) {
    throw new Error("The visual editor cannot update rank permissions safely.");
  }

  if (!rank || rank.isLeader) {
    return { changed: false, reason: "leader" };
  }

  if (rank.unsupportedReason) {
    throw new Error(rank.unsupportedReason);
  }

  const permPath = [...rank.path, "permissions"];
  let entry = document.index.byPath.get(pathKey(permPath));
  const aliasName = entry ? parseAliasName(entry.source) : null;
  let effectiveItems;
  let definition = null;

  if (aliasName) {
    definition = findEarlierAnchorDefinition(document.index, entry.line, aliasName);

    if (!definition) {
      throw new Error(`Shared value *${aliasName} could not be unlinked safely.`);
    }

    effectiveItems = collectionStrings(definition);
  } else {
    effectiveItems = collectionStrings(entry);
  }

  const usesMemberMacro = effectiveItems[0] === "@MEMBER";
  const hasInherited = defaultMemberPermissions.includes(permission);
  const needsAliasDetach = Boolean(aliasName && !allowAliasDetach);
  const needsMemberExpand = Boolean(usesMemberMacro && hasInherited && !allowMemberExpand);
  const syntaxIssue = permissionSyntaxIssue(aliasName ? definition : entry);

  if (syntaxIssue) {
    throw new Error(syntaxIssue);
  }

  if (needsAliasDetach || needsMemberExpand) {
    return {
      changed: false,
      ...(needsAliasDetach ? { needsAliasDetach: true, aliasName: aliasName || null } : {}),
      ...(needsMemberExpand ? { needsMemberExpand: true } : {})
    };
  }

  return applyDocumentTransaction(document, () => {
    if (aliasName) {
      detachDocumentAlias(document, permPath, definition.path);
      entry = document.index.byPath.get(pathKey(permPath));
    }

    const currentItems = collectionStrings(entry);
    let nextValues;

    if (currentItems[0] === "@MEMBER") {
      const tail = uniqueStrings(currentItems.slice(1).filter((value) => value && value !== "@MEMBER"));

      if (!tail.includes(permission) && !hasInherited) {
        nextValues = ["@MEMBER", ...sortPermissions([...tail, permission])];
      } else if (!hasInherited) {
        nextValues = ["@MEMBER", ...sortPermissions(tail.filter((value) => value !== permission))];
      } else {
        nextValues = sortPermissions(
          uniqueStrings([...defaultMemberPermissions, ...tail]).filter((value) => value !== permission)
        );
      }
    } else {
      const uniqueCurrent = uniqueStrings(currentItems);
      const exists = uniqueCurrent.includes(permission);
      nextValues = exists
        ? uniqueCurrent.filter((value) => value !== permission)
        : sortPermissions([...uniqueCurrent, permission]);
    }

    if (entry?.collectionItems) {
      const nextSource = formatSimpleSequence(entry, nextValues);
      replaceDocumentValue(document, permPath, nextSource);
    } else if (entry) {
      replaceDocumentValue(document, permPath, formatInlinePermissionList(nextValues));
    } else {
      insertDocumentValue(document, permPath, formatInlinePermissionList(nextValues));
    }

    return { changed: true, path: permPath };
  });
}

// The horizontal scroller traps sticky headers
// Pin a copy in the editor scroll area instead
function trackMatrixHeaders({ ranksTable, ranksContext }) {
  const scroller = ranksTable.parentElement;
  const viewport = element("div", "editor-ranks-head-viewport position-sticky z-1 overflow-hidden pe-auto");
  const mirror = ranksTable.cloneNode(false);
  mirror.removeAttribute("data-ranks-table");
  viewport.append(mirror);

  const syncColumns = () => {
    viewport.scrollLeft = scroller.scrollLeft;
  };
  scroller.addEventListener("scroll", syncColumns, { passive: true });

  const measure = () => {
    const head = ranksTable.tHead;

    if (!head || !ranksTable.offsetWidth) {
      return;
    }

    const height = head.getBoundingClientRect().height;
    const widths = [...head.rows[0].cells].map((cell) => cell.getBoundingClientRect().width);
    const groups = [...ranksTable.tBodies].map((body) => ({
      height: body.getBoundingClientRect().height,
      label: body.querySelector(".editor-ranks-category-row th")
    }));
    const categoryHeight = groups[0]?.label?.getBoundingClientRect().height ?? 0;

    const copy = head.cloneNode(true);
    widths.forEach((width, index) => {
      copy.rows[0].cells[index].style.width = `${width}px`;
    });
    mirror.style.width = `${widths.reduce((sum, width) => sum + width, 0)}px`;
    mirror.replaceChildren(copy);

    ranksTable.style.setProperty("--matrix-header-height", `${height + categoryHeight}px`);
    ranksContext.style.setProperty("--rank-heading-height", `${height}px`);
    ranksContext.replaceChildren(viewport);

    for (const group of groups) {
      if (!group.label) {
        continue;
      }

      const section = element("div");
      section.style.height = `${group.height}px`;
      section.append(element("div", "editor-ranks-category-title position-sticky p-1 fw-bold pe-auto", group.label.textContent));
      ranksContext.append(section);
    }

    syncColumns();
  };

  const resize = new ResizeObserver(measure);
  resize.observe(ranksTable);
  resize.observe(scroller);
  return measure;
}

export function createRanksMatrixController(elements, {
  onSelectScope,
  onMoveRankPriority,
  onTogglePermission,
  onOpenRankSettings,
  onAddRank,
  onBackToSettings
}) {
  const measureHeaders = trackMatrixHeaders(elements);
  let activeModel = null;
  let activeEditable = true;
  let rankSortable = null;
  let pendingFocus = null;
  let pendingCheckboxFocus = null;

  const priorityMoveButton = (direction, iconClass, rank, targetIndex, boundary) => {
    const label = `Move ${rank.name} ${direction} in priority`;
    const button = iconButton(label, iconClass, "editor-icon-button editor-interactive-surface d-inline-grid flex-shrink-0");
    button.disabled = boundary;
    button.dataset.rankMove = direction;
    button.addEventListener("click", () => {
      const nextDirection = direction === "higher"
        ? (targetIndex === 0 ? "lower" : "higher")
        : (targetIndex === activeModel.ranks.length - 1 ? "higher" : "lower");
      pendingFocus = { rankKey: rank.key, action: nextDirection };

      if (onMoveRankPriority(activeModel.scope, rank.key, targetIndex) === false) {
        pendingFocus = null;
      }
    });
    return button;
  };

  const renderPriorityList = (model, editable) => {
    const activeControl = document.activeElement instanceof Element
      ? document.activeElement.closest("[data-rank-move]")
      : null;
    const activeChip = activeControl?.closest("[data-rank-key]");
    const focusedMove = activeChip && elements.ranksPriorityList.contains(activeChip)
      ? { rankKey: activeChip.dataset.rankKey, action: activeControl.dataset.rankMove }
      : null;
    rankSortable?.destroy();
    rankSortable = null;

    if (!model.ranks.length) {
      elements.ranksPriorityList.replaceChildren(
        element("li", "editor-control-hint", "No ranks are defined in this scope yet.")
      );
      pendingFocus = null;
      return;
    }

    const chips = model.ranks.map((rank, index) => {
      const chip = element("li", "editor-rank-chip d-flex align-items-center gap-1 px-1 px-sm-2 py-1");
      chip.dataset.rankKey = rank.key;

      const labelText = rank.symbol ? `${rank.symbol} ${rank.name}` : rank.name;
      chip.append(
        element("span", "editor-pill fw-bold text-nowrap px-1", `#${index + 1}`),
        element("span", "small fw-semibold min-w-0 text-break me-auto", labelText)
      );

      if (editable) {
        chip.append(
          priorityMoveButton("higher", "fa-solid fa-arrow-up", rank, index - 1, index === 0),
          priorityMoveButton("lower", "fa-solid fa-arrow-down", rank, index + 1, index === model.ranks.length - 1)
        );
      }

      const openRank = iconButton(`Edit ${rank.name} settings`, "fa-solid fa-sliders", "editor-icon-button editor-interactive-surface d-inline-grid flex-shrink-0");
      openRank.setAttribute("aria-label", `Edit ${rank.name} in settings`);
      openRank.addEventListener("click", () => onOpenRankSettings(rank.path));
      chip.append(openRank);

      if (editable) {
        const handle = element("span", "editor-rank-drag text-secondary ms-1 ms-sm-2");
        handle.title = "Drag to reorder rank priority";
        handle.setAttribute("aria-hidden", "true");
        handle.append(element("i", "fa-solid fa-grip-vertical"));
        chip.append(handle);
      }

      return chip;
    });

    elements.ranksPriorityList.replaceChildren(...chips);

    if (editable && model.ranks.length > 1) {
      rankSortable = Sortable.create(elements.ranksPriorityList, {
        animation: 150,
        direction: "vertical",
        handle: ".editor-rank-drag",
        ghostClass: "is-sortable-ghost",
        onEnd: (event) => {
          if (event.oldIndex === event.newIndex || event.newIndex == null) {
            return;
          }

          const movedRank = model.ranks[event.oldIndex];

          if (movedRank && onMoveRankPriority(model.scope, movedRank.key, event.newIndex) === false) {
            renderPriorityList(model, editable);
          }
        }
      });
    }

    const restoreFocus = pendingFocus ?? focusedMove;
    pendingFocus = null;

    if (restoreFocus) {
      const target = elements.ranksPriorityList.querySelector(
        `[data-rank-key="${CSS.escape(restoreFocus.rankKey)}"] [data-rank-move="${restoreFocus.action}"]`
      );
      target?.focus();
    }
  };

  const renderTable = (model, filterText, editable) => {
    const query = String(filterText ?? "").trim().toLocaleLowerCase("en-US");
    const headRow = element("tr");
    const permHeading = element("th", "editor-ranks-sticky-col position-sticky start-0 z-3");
    permHeading.scope = "col";
    permHeading.textContent = "Permission";
    headRow.append(permHeading);

    for (const rank of model.ranks) {
      const col = element("th", "text-center");
      col.scope = "col";
      const headerContent = element("div", "d-inline-flex flex-column align-items-center gap-1 small");
      if (rank.symbol) {
        headerContent.append(element("span", "lh-1", rank.symbol));
      }

      headerContent.append(element("span", "fw-bold", rank.name));

      if (!rank.isLeader) {
        if (rank.unsupportedReason) {
          const unsupportedBadge = element("span", "editor-pill fw-bold text-warning", "Advanced YAML");
          unsupportedBadge.title = rank.unsupportedReason;
          headerContent.append(unsupportedBadge);
        } else if (rank.aliasName) {
          headerContent.append(element("span", "editor-pill fw-bold", `*${rank.aliasName}`));
        } else if (rank.usesMemberMacro) {
          headerContent.append(element("span", "editor-pill fw-bold", "@MEMBER"));
        }
      }

      col.append(headerContent);
      headRow.append(col);
    }

    const thead = element("thead", "align-middle");
    thead.append(headRow);

    const bodies = [];
    let visibleCount = 0;

    for (const category of model.categories) {
      const matchingPermissions = category.permissions.filter((permission) => !query || [
        permission,
        labelForKey(permission),
        category.label
      ].join(" ").toLocaleLowerCase("en-US").includes(query));

      if (!matchingPermissions.length) {
        continue;
      }

      const tbody = element("tbody");
      bodies.push(tbody);
      const categoryRow = element("tr", "editor-ranks-category-row opacity-0");
      const categoryHeading = element("th", "");
      categoryHeading.colSpan = Math.max(1, model.ranks.length + 1);
      categoryHeading.scope = "rowgroup";
      categoryHeading.textContent = category.label;
      categoryRow.append(categoryHeading);
      tbody.append(categoryRow);

      for (const permission of matchingPermissions) {
        visibleCount += 1;
        const row = element("tr");
        const labelCell = element("th", "editor-ranks-sticky-col position-sticky start-0 z-1");
        labelCell.scope = "row";
        const labelWrap = element("div", "d-flex flex-column");
        labelWrap.append(
          element("span", "fw-semibold", labelForKey(permission)),
          element("code", "editor-control-hint", permission)
        );
        labelCell.append(labelWrap);
        row.append(labelCell);

        for (const rank of model.ranks) {
          const cell = element("td", "text-center");

          if (rank.isLeader) {
            const mark = element("span", "editor-control-hint fw-semibold", "All");
            mark.title = `${rank.name} automatically has every permission`;
            cell.append(mark);
            row.append(cell);
            continue;
          }

          const checked = rank.permissionSet.has(permission);
          const checkbox = element("input", "form-check-input");
          checkbox.type = "checkbox";
          checkbox.checked = checked;
          checkbox.disabled = !editable || Boolean(rank.unsupportedReason);

          if (rank.unsupportedReason) {
            checkbox.title = rank.unsupportedReason;
          }

          checkbox.dataset.rankKey = rank.key;
          checkbox.dataset.permission = permission;
          checkbox.setAttribute("aria-label", `${rank.name}: ${labelForKey(permission)}`);
          cell.append(checkbox);
          row.append(cell);
        }

        tbody.append(row);
      }
    }

    elements.ranksCount.textContent = query
      ? `${visibleCount.toLocaleString()} matching ${visibleCount === 1 ? "permission" : "permissions"}`
      : `${pluralize(visibleCount, "permission")} across ${pluralize(model.ranks.length, "rank")}`;

    if (!visibleCount) {
      const emptyRow = element("tr");
      const emptyCell = element("td", "text-secondary py-4");
      emptyCell.append(element("span", "editor-ranks-empty position-sticky d-block text-center", "No permissions match this filter."));
      emptyCell.colSpan = Math.max(1, model.ranks.length + 1);
      emptyRow.append(emptyCell);

      const emptyBody = element("tbody");
      emptyBody.append(emptyRow);
      bodies.push(emptyBody);
    }

    elements.ranksTable.style.setProperty("--editor-table-columns", String(headRow.cells.length));
    elements.ranksTable.replaceChildren(thead, ...bodies);
    measureHeaders();

    const focusTarget = pendingCheckboxFocus;
    pendingCheckboxFocus = null;

    if (focusTarget) {
      elements.ranksTable.querySelector(
        `input[data-rank-key="${CSS.escape(focusTarget.rankKey)}"][data-permission="${CSS.escape(focusTarget.permission)}"]`
      )?.focus({ preventScroll: true });
    }
  };

  const render = ({ index, scope = "", editable = true }) => {
    const scopes = availableRankScopes(index);

    if (!scopes.length) {
      rankSortable?.destroy();
      rankSortable = null;
      activeModel = null;
      return false;
    }

    const model = buildRanksMatrixModel(index, { scope });
    activeModel = model;
    activeEditable = editable;

    const showScopes = model.scopes.length > 1;
    elements.ranksScopes.hidden = !showScopes;

    if (showScopes) {
      const activeIndex = Math.max(0, model.scopes.findIndex((candidate) => candidate.id === model.scope));
      const thumb = element("span", "editor-segmented-switch-thumb position-absolute");
      thumb.setAttribute("aria-hidden", "true");
      elements.ranksScopes.style.setProperty("--editor-segment-index", String(activeIndex));
      elements.ranksScopes.replaceChildren(
        thumb,
        ...model.scopes.map((candidate) => {
          const active = candidate.id === model.scope;
          const button = element(
            "button",
            `editor-segmented-switch-button position-relative d-inline-flex align-items-center justify-content-center${active ? " is-active" : ""}`,
            candidate.label
          );
          button.type = "button";
          button.setAttribute("aria-pressed", active ? "true" : "false");
          button.addEventListener("click", () => {
            if (candidate.id !== model.scope) {
              onSelectScope(candidate.id);
            }
          });
          return button;
        })
      );
    } else {
      elements.ranksScopes.replaceChildren();
    }

    elements.ranksAdd.disabled = !editable;

    renderPriorityList(model, editable);
    renderTable(model, elements.ranksFilter.value, editable);
    return true;
  };

  elements.ranksFilter.addEventListener("input", () => {
    if (activeModel) {
      renderTable(activeModel, elements.ranksFilter.value, activeEditable);
    }
  });

  elements.ranksAdd.addEventListener("click", () => {
    if (activeModel && activeEditable) {
      onAddRank(activeModel.scope);
    }
  });

  elements.ranksBackSettings.addEventListener("click", () => {
    onBackToSettings(activeModel?.scope || "");
  });

  elements.ranksTable.addEventListener("change", (event) => {
    const target = event.target;

    if (!(target instanceof HTMLInputElement) || !target.dataset.permission || !activeModel || !activeEditable) {
      return;
    }

    const rank = activeModel.ranks.find((candidate) => candidate.key === target.dataset.rankKey);

    if (!rank) {
      return;
    }

    pendingCheckboxFocus = { rankKey: rank.key, permission: target.dataset.permission };
    Promise.resolve(
      onTogglePermission(rank, target.dataset.permission, target, activeModel.defaultMemberPermissions)
    ).then((applied) => {
      if (applied === false) {
        pendingCheckboxFocus = null;
      }
    });
  });

  return {
    render,
    clear: () => {
      rankSortable?.destroy();
      rankSortable = null;
      activeModel = null;
      pendingFocus = null;
      pendingCheckboxFocus = null;
      elements.ranksFilter.value = "";
      elements.ranksCount.textContent = "";
      elements.ranksScopes.hidden = true;
      elements.ranksScopes.replaceChildren();
      elements.ranksPriorityList.replaceChildren();
      elements.ranksTable.replaceChildren();
      elements.ranksContext.replaceChildren();
    }
  };
}

function resolveEntryPermissions(index, permPath, memberPermissions = []) {
  const entry = index.byPath.get(pathKey(permPath));
  const aliasName = entry ? parseAliasName(entry.source) : null;
  const source = aliasName ? findEarlierAnchorDefinition(index, entry.line, aliasName) : entry;
  const items = collectionStrings(source);
  const usesMemberMacro = items[0] === "@MEMBER";

  return {
    aliasName,
    usesMemberMacro,
    permissions: uniqueStrings(usesMemberMacro ? [...memberPermissions, ...items.slice(1)] : items),
    unsupportedReason: aliasName && !source
      ? `Linked shared value *${aliasName} could not be resolved safely.`
      : permissionSyntaxIssue(source)
  };
}

function permissionSyntaxIssue(entry) {
  if (!entry) {
    return null;
  }

  if (entry.container || entry.advancedOnly || entry.complexSequence) {
    return "This rank uses advanced YAML syntax. Edit it in rank settings or Code mode.";
  }

  if (entry.syntax && entry.syntax.kind !== "anchor" && entry.syntax.kind !== "alias") {
    return "This permission list uses generated or template syntax. Edit it in rank settings or Code mode.";
  }

  if (!entry.collectionItems && parseSimpleLiteral(entry.source).value !== null) {
    return "This rank uses a single value instead of a permission list. Edit it in rank settings or Code mode.";
  }

  const hasUnsupportedItem = (entry.collectionItems ?? []).some((item) => {
    const raw = typeof item === "string" ? item.trim() : String(item.source ?? "").trim();
    return Boolean(classifySequenceItem(raw, entry.path) || parseAliasName(raw) || parseAnchorName(raw));
  });

  if (hasUnsupportedItem) {
    return "This permission list contains YAML aliases, anchors, or merge items. Edit it in rank settings or Code mode.";
  }

  return null;
}

function buildPermissionCategories(index, categoryPath, ranks) {
  const seen = new Set();
  const categories = [];
  const scoped = directChildren(index, categoryPath);
  const configuredCategories = scoped.length ? scoped : directChildren(index, ["permission-categories"]);

  for (const category of configuredCategories) {
    const permEntry = index?.byPath?.get(pathKey([...category.path, "permissions"]));
    const list = collectionStrings(permEntry).filter((permission) => {
      if (!permission || permission === "@MEMBER" || seen.has(permission)) {
        return false;
      }

      seen.add(permission);
      return true;
    });

    if (list.length) {
      categories.push({
        id: category.key,
        label: labelForKey(category.key),
        permissions: list
      });
    }
  }

  const extra = uniqueStrings([
    ...KINGDOM_PERMISSIONS,
    ...ranks.flatMap((rank) => rank.permissions)
  ]).filter((permission) => permission && permission !== "@MEMBER" && !seen.has(permission));

  if (extra.length) {
    categories.push({
      id: "other",
      label: "Other permissions",
      permissions: extra
    });
  }

  return categories;
}

function findEarlierAnchorDefinition(index, beforeLine, aliasName) {
  let nearest = null;

  for (const candidate of index?.entries ?? []) {
    if (candidate.line >= beforeLine) {
      break;
    }

    if (parseAnchorName(candidate.source) === aliasName) {
      nearest = candidate;
    }
  }

  return nearest;
}

function collectionStrings(entry) {
  if (!entry?.collectionItems) {
    return [];
  }

  return entry.collectionItems
    .map((item) => {
      if (typeof item === "string") {
        const trimmed = item.trim();
        return classifySequenceItem(trimmed, entry.path) || parseAliasName(trimmed) || parseAnchorName(trimmed)
          ? ""
          : trimmed;
      }

      const raw = String(item.source ?? "").trim();

      if (item.syntax || classifySequenceItem(raw, entry.path) || parseAliasName(raw) || parseAnchorName(raw)) {
        return "";
      }

      const parsed = parseSimpleLiteral(item.source).value;
      return String(parsed ?? item.value ?? item.source ?? "").trim();
    })
    .filter(Boolean);
}

function readScalarText(index, path) {
  const entry = index?.byPath?.get(pathKey(path));

  if (!entry || entry.container) {
    return "";
  }

  const value = parseSimpleLiteral(entry.source).value;
  return value === null || value === undefined ? "" : String(value);
}

function sortPermissions(values) {
  return [...new Set(values)].sort((left, right) => {
    const leftIndex = KNOWN_PERMISSION_INDEX.get(left);
    const rightIndex = KNOWN_PERMISSION_INDEX.get(right);

    if (leftIndex !== undefined && rightIndex !== undefined) {
      return leftIndex - rightIndex;
    }

    if (leftIndex !== undefined) {
      return -1;
    }

    if (rightIndex !== undefined) {
      return 1;
    }

    return left.localeCompare(right, "en-US");
  });
}

function formatInlinePermissionList(values) {
  return values.length ? `[ ${values.map((value) => formatStringLiteral(value)).join(", ")} ]` : "[ ]";
}

function uniqueStrings(values) {
  return [...new Set(values)];
}
