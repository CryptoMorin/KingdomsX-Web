import { guiPositionBounds, isConditionalStateFallback, NON_STATE_OPTION_CHILD_KEYS } from "./gui-preview.js";
import { classifySequenceItem } from "./kingdoms-yaml.js";
import { directChildren, samePath } from "./yaml-path.js";
import {
  applyDocumentTransaction,
  assertSafeEntryAnchorMutation,
  formatSimpleSequence,
  formatStringLiteral,
  insertDocumentMapping,
  insertDocumentValue,
  moveDocumentMappingEntryToIndex,
  parseSimpleLiteral,
  pathKey,
  removeDocumentEntry,
  replaceDocumentValue
} from "./yaml-source.js";

export function supportsGuiBorderFill(preview) {
  if (!preview) {
    return false;
  }

  return preview.columns >= 3
    && preview.rows >= 2
    && preview.slotCount === preview.columns * preview.rows;
}

export function guiBorderSlots(preview) {
  if (!supportsGuiBorderFill(preview)) {
    return [];
  }

  const { rows, columns } = preview;
  const slots = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (row === 0 || row === rows - 1 || column === 0 || column === columns - 1) {
        slots.push(row * columns + column);
      }
    }
  }

  return slots;
}

export function guiEmptySlots(preview) {
  if (!preview?.slots) {
    return [];
  }

  return preview.slots
    .filter((slot) => !slot.options.length)
    .map((slot) => slot.slot);
}

function uniqueGuiKey(index, parent, base) {
  let key = base;
  let suffix = 2;

  while (index.byPath.has(pathKey([...parent, key]))
    || (parent.length > 1 && (key === "else" || NON_STATE_OPTION_CHILD_KEYS.has(key)))) {
    key = `${base}-${suffix++}`;
  }

  return key;
}

export function uniqueGuiStateKey(index, optionPath, name) {
  const base = name.trim().toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return uniqueGuiKey(index, optionPath, base || "state");
}

export function canEditLocalOptionPlacement(option) {
  return option?.path[0] === "options" && !option.inherited && !option.generated && !option.switchShared && !option.switchName;
}

export function canMoveSingleSlotOption(option, preview) {
  if (!canEditLocalOptionPlacement(option)) {
    return false;
  }

  if (option.slots.length !== 1) {
    return false;
  }

  if (!["slot", "coordinates"].includes(option.position?.kind)) {
    return false;
  }

  const slotIndex = option.slots[0];
  const slotInfo = preview?.slots?.[slotIndex];

  return !slotInfo || slotInfo.options.length === 1;
}

function validatePlacementDestination(preview, targetSlots, ignoreOptionPath = null) {
  const slots = [...new Set(targetSlots)];

  for (const slotNumber of slots) {
    if (!Number.isInteger(slotNumber) || slotNumber < 0 || slotNumber >= (preview?.slotCount ?? 0)) {
      throw new Error(`Slot ${slotNumber} is outside this ${preview?.type ?? "GUI"} layout.`);
    }

    const existing = preview.slots[slotNumber]?.options ?? [];
    const conflicting = existing.filter((candidate) =>
      !ignoreOptionPath || !samePath(candidate.path, ignoreOptionPath)
    );

    if (conflicting.length) {
      throw new Error(`Slot ${slotNumber} is already used by ${conflicting.map((item) => item.label).join(", ")}.`);
    }
  }
}

export function moveGuiOptionTransaction(document, option, nextSlot, preview) {
  if (!canMoveSingleSlotOption(option, preview)) {
    throw new Error("Only local buttons with one fixed position can be moved here.");
  }

  assertUnambiguousPlacementKeys(document.index, option.path);
  const placementPaths = option.position.kind === "slot"
    ? [option.position.path]
    : [option.position.xPath, option.position.yPath];
  assertSafeEntryAnchorMutation(document, placementPaths);
  assertSimpleSlotList(document.index, option.path);
  validatePlacementDestination(preview, [nextSlot], option.path);

  if (option.slots[0] === nextSlot) {
    return false;
  }

  return applyDocumentTransaction(document, () => {
    applySingleSlotUpdate(document, option, nextSlot, preview);
    return true;
  });
}

function canSwapPlacement(option, slot, preview) {
  return canEditLocalOptionPlacement(option)
    && ["slot", "slots", "coordinates"].includes(option.position?.kind)
    && option.slots.includes(slot)
    && preview.slots[slot]?.options.length === 1
    && samePath(preview.slots[slot].options[0].path, option.path);
}

export function guiSwapTarget(option, destination, preview) {
  const target = preview.slots[destination]?.options[0];

  if (!target || option.slots.length !== 1 || samePath(option.path, target.path)) {
    return null;
  }

  return canSwapPlacement(option, option.slots[0], preview) && canSwapPlacement(target, destination, preview)
    ? target
    : null;
}

export function swapGuiOptionsTransaction(document, firstOption, secondOption, preview, destination = secondOption.slots[0]) {
  const target = guiSwapTarget(firstOption, destination, preview);

  if (!target || !samePath(target.path, secondOption.path)) {
    throw new Error("Only local buttons without slot collisions can be swapped.");
  }

  const paths = [firstOption, target].flatMap((option) => {
    assertUnambiguousPlacementKeys(document.index, option.path);
    const position = option.position;
    return position.kind === "coordinates" ? [position.xPath, position.yPath] : [position.path];
  });
  assertSafeEntryAnchorMutation(document, paths);
  assertSimpleSlotList(document.index, firstOption.path);
  assertSimpleSlotList(document.index, target.path);

  const origin = firstOption.slots[0];
  return applyDocumentTransaction(document, () => {
    applySwapPlacement(document, firstOption, origin, destination, preview);
    applySwapPlacement(document, target, destination, origin, preview);
    return true;
  });
}

function applySwapPlacement(document, option, from, to, preview) {
  if (option.position.kind !== "slots") {
    applySingleSlotUpdate(document, option, to, preview);
    return;
  }

  const entry = document.index.byPath.get(pathKey(option.position.path));
  const values = entry.collectionItems.map((item) => item.source);
  const index = values.findIndex((source) => Number(parseSimpleLiteral(source).value) === from);

  if (index < 0) {
    throw new Error("The selected slot is not a fixed number in this list.");
  }

  values[index] = String(to);
  replaceDocumentValue(document, option.position.path, formatSimpleSequence(entry, values, (value) => value));
}

export function placeUnplacedGuiOptionTransaction(document, option, targetSlot, preview) {
  if (!option || option.inherited || option.generated || option.switchShared) {
    throw new Error("Only local unplaced buttons can be placed directly.");
  }

  if (hasAnyPlacementKey(document.index, option.path)) {
    throw new Error(`${option.label} already defines a placement key.`);
  }

  validatePlacementDestination(preview, [targetSlot], option.path);

  return applyDocumentTransaction(document, () => {
    insertDocumentValue(document, [...option.path, "slot"], String(targetSlot));
    return [...option.path, "slot"];
  });
}

export function setGuiOptionSlotsTransaction(document, option, nextSlots, preview) {
  if (!canEditLocalOptionPlacement(option)) {
    throw new Error("This button's placement is inherited or managed by a shared template.");
  }

  assertUnambiguousPlacementKeys(document.index, option.path);

  const slotPath = [...option.path, "slot"];
  const slotsPath = [...option.path, "slots"];
  const xPath = [...option.path, "posx"];
  const yPath = [...option.path, "posy"];
  assertSafeEntryAnchorMutation(document, [slotPath, slotsPath, xPath, yPath]);
  assertSimpleSlotList(document.index, option.path);

  const normalizedSlots = [...new Set(nextSlots)]
    .filter((slot) => Number.isInteger(slot))
    .sort((left, right) => left - right);

  validatePlacementDestination(preview, normalizedSlots, option.path);

  return applyDocumentTransaction(document, () => {
    const hasSlot = document.index.byPath.has(pathKey(slotPath));
    const hasSlots = document.index.byPath.has(pathKey(slotsPath));
    const hasCoords = document.index.byPath.has(pathKey(xPath)) && document.index.byPath.has(pathKey(yPath));

    if (normalizedSlots.length === 0) {
      for (const path of [slotPath, slotsPath, xPath, yPath]) {
        if (document.index.byPath.has(pathKey(path))) {
          removeDocumentEntry(document, path);
        }
      }

      return true;
    }

    if (normalizedSlots.length === 1) {
      const target = normalizedSlots[0];

      if (hasCoords) {
        applyCoordinateUpdate(document, xPath, yPath, target, preview);
        return true;
      }

      if (hasSlots) {
        removeDocumentEntry(document, slotsPath);
        insertDocumentValue(document, slotPath, String(target));
        return true;
      }

      if (hasSlot) {
        const slotEntry = document.index.byPath.get(pathKey(slotPath));

        if (slotEntry?.collectionItems && slotEntry.sequenceStyle !== "flow") {
          const newline = slotEntry.sequenceNewline || "\n";
          const trailing = slotEntry.sequenceFinalNewline ? newline : "";
          const prefix = slotEntry.sequencePrefix ? `${slotEntry.sequencePrefix} ` : " ";
          replaceDocumentValue(document, slotPath, `${prefix}${target}${trailing}`);
        } else {
          replaceDocumentValue(document, slotPath, String(target));
        }

        return true;
      }

      insertDocumentValue(document, slotPath, String(target));
      return true;
    }

    const listText = `[ ${normalizedSlots.join(", ")} ]`;

    if (hasCoords) {
      removeDocumentEntry(document, xPath);
      removeDocumentEntry(document, yPath);
      insertDocumentValue(document, slotsPath, listText);
      return true;
    }

    if (hasSlot || hasSlots) {
      const path = hasSlot ? slotPath : slotsPath;
      const entry = document.index.byPath.get(pathKey(path));
      const nextSource = entry.collectionItems
        ? formatSimpleSequence(entry, normalizedSlots.map(String), (value) => value)
        : listText;
      replaceDocumentValue(document, path, nextSource);
      return true;
    }

    insertDocumentValue(document, slotsPath, listText);
    return true;
  });
}

export function applyGuiMultiSlotFiller(document, { material, slots, preview }) {
  const normalizedSlots = [...new Set(slots)].sort((left, right) => left - right);

  if (!normalizedSlots.length) {
    throw new Error("Select at least one inventory slot first.");
  }

  validatePlacementDestination(preview, normalizedSlots);
  const optionPath = ["options", uniqueGuiKey(document.index, ["options"], "glass-pane")];
  const slotsText = `[ ${normalizedSlots.join(", ")} ]`;

  return applyDocumentTransaction(document, () => {
    insertDocumentMapping(document, optionPath, [
      ["name", '""'],
      ["material", formatStringLiteral(material || "BLACK_STAINED_GLASS_PANE")],
      ["slots", slotsText]
    ]);
    return optionPath;
  });
}

export function addGuiConditionalStateTransaction(document, optionPath, {
  stateKey,
  condition = "",
  name = "",
  material = ""
} = {}) {
  if (!document?.editable) {
    throw new Error("This file cannot be edited in visual mode.");
  }

  const trimmedKey = String(stateKey ?? "").trim();

  if (!trimmedKey || NON_STATE_OPTION_CHILD_KEYS.has(trimmedKey)) {
    throw new Error("Choose a unique state name that does not match a reserved item field.");
  }

  const statePath = [...optionPath, trimmedKey];

  if (document.index.byPath.has(pathKey(statePath))) {
    throw new Error(`A state named "${trimmedKey}" already exists on this button.`);
  }

  const fields = [];
  const trimmedCondition = String(condition ?? "").trim();
  const trimmedMaterial = String(material ?? "").trim();
  const trimmedName = String(name ?? "");

  if (trimmedCondition) {
    fields.push(["condition", formatStringLiteral(trimmedCondition)]);
  }

  if (trimmedName) {
    fields.push(["name", formatStringLiteral(trimmedName)]);
  }

  if (trimmedMaterial) {
    fields.push(["material", formatStringLiteral(trimmedMaterial)]);
  }

  if (!fields.length) {
    fields.push(["condition", formatStringLiteral("true")]);
  }

  return applyDocumentTransaction(document, () => {
    insertDocumentMapping(document, statePath, fields);

    if (trimmedCondition) {
      const siblings = directChildren(document.index, optionPath);
      const fallback = siblings.findIndex((entry) =>
        entry.key !== trimmedKey && isConditionalStateFallback(document.index, entry)
      );

      if (fallback >= 0) {
        moveDocumentMappingEntryToIndex(document, statePath, fallback);
      }
    }

    return statePath;
  });
}

export function updateGuiMenuLayoutTransaction(document, { title, rows, type } = {}) {
  if (!document?.editable) {
    throw new Error("This file cannot be edited in visual mode.");
  }

  return applyDocumentTransaction(document, () => {
    const paths = [];

    if (title !== undefined) {
      paths.push(["title"]);
    }

    if (type !== undefined) {
      paths.push(["type"]);
    }

    if (rows !== undefined || type !== undefined) {
      paths.push(["rows"]);
    }

    assertSafeEntryAnchorMutation(document, paths);

    if (title !== undefined) {
      const formatted = formatStringLiteral(title, document.index.byPath.get("title")?.source);

      if (document.index.byPath.has("title")) {
        replaceDocumentValue(document, ["title"], formatted);
      } else {
        insertDocumentValue(document, ["title"], formatted);
      }
    }

    if (type !== undefined) {
      const normalizedType = String(type).trim().toLocaleUpperCase("en-US") || "CHEST";

      if (document.index.byPath.has("type")) {
        replaceDocumentValue(document, ["type"], normalizedType);
      } else if (normalizedType !== "CHEST") {
        insertDocumentValue(document, ["type"], normalizedType);
      }

      if (normalizedType !== "CHEST" && document.index.byPath.has("rows")) {
        removeDocumentEntry(document, ["rows"]);
      }
    }

    if (rows !== undefined) {
      const typeEntry = document.index.byPath.get("type");
      const rawCurrentType = type !== undefined
        ? type
        : typeEntry
          ? (parseSimpleLiteral(typeEntry.source).value ?? typeEntry.source)
          : "CHEST";
      const currentType = String(rawCurrentType || "CHEST").trim().toLocaleUpperCase("en-US");

      if (currentType === "CHEST") {
        const nextRows = String(clampRows(rows));

        if (document.index.byPath.has("rows")) {
          replaceDocumentValue(document, ["rows"], nextRows);
        } else {
          insertDocumentValue(document, ["rows"], nextRows);
        }
      }
    }

    return true;
  });
}

function clampRows(value) {
  return Math.min(6, Math.max(1, Number.parseInt(value, 10) || 1));
}

function hasAnyPlacementKey(index, optionPath) {
  return ["slot", "slots", "posx", "posy"].some((key) => index.byPath.has(pathKey([...optionPath, key])));
}

function assertUnambiguousPlacementKeys(index, optionPath) {
  const hasSlot = index.byPath.has(pathKey([...optionPath, "slot"]));
  const hasSlots = index.byPath.has(pathKey([...optionPath, "slots"]));
  const hasPosx = index.byPath.has(pathKey([...optionPath, "posx"]));
  const hasPosy = index.byPath.has(pathKey([...optionPath, "posy"]));
  const hasPartialCoord = hasPosx !== hasPosy;
  const activeForms = [hasSlot, hasSlots, hasPosx || hasPosy].filter(Boolean).length;

  if (hasPartialCoord || activeForms > 1) {
    throw new Error("This button mixes multiple placement keys. Resolve conflicting slot, slots, or posx/posy fields first.");
  }
}

function assertSimpleSlotList(index, optionPath) {
  for (const key of ["slot", "slots"]) {
    const entry = index.byPath.get(pathKey([...optionPath, key]));

    if (!entry) {
      continue;
    }

    if (entry.collectionItems) {
      const unsupported = entry.collectionItems.some((item) => {
        if (classifySequenceItem(item.source)) {
          return true;
        }

        const literal = parseSimpleLiteral(item.source);
        return (literal.kind !== "integer" && literal.kind !== "string")
          || !/^-?\d+$/.test(String(literal.value).trim());
      });

      if (unsupported) {
        throw new Error("This slot list uses advanced YAML syntax. Edit it in settings instead.");
      }

      continue;
    }

    const literal = parseSimpleLiteral(entry.source);

    if (entry.advancedOnly
      || (literal.kind !== "integer" && literal.kind !== "string")
      || !/^-?\d+$/.test(String(literal.value).trim())) {
      throw new Error("This slot setting uses advanced YAML syntax. Edit it in settings instead.");
    }
  }
}

function applySingleSlotUpdate(document, option, targetSlot, preview) {
  if (option.position.kind === "slot") {
    replaceDocumentValue(document, option.position.path, String(targetSlot));
    return;
  }

  applyCoordinateUpdate(document, option.position.xPath, option.position.yPath, targetSlot, preview);
}

function applyCoordinateUpdate(document, xPath, yPath, targetSlot, preview) {
  const xBounds = guiPositionBounds(preview.type, "posx");
  const yBounds = guiPositionBounds(preview.type, "posy");

  if (!xBounds || !yBounds) {
    throw new Error(`${preview.type} inventories do not support posx/posy coordinates.`);
  }

  const nextX = targetSlot % preview.columns + 1;
  const nextY = Math.floor(targetSlot / preview.columns) + 1;

  if (nextX > xBounds.maximum || nextY > yBounds.maximum) {
    throw new Error(`Coordinates (${nextX}, ${nextY}) fall outside ${preview.type}.`);
  }

  replaceDocumentValue(document, xPath, String(nextX));
  replaceDocumentValue(document, yPath, String(nextY));
}
