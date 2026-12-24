import Sortable from "sortablejs";
import {
  actionButton,
  controlWithHint,
  createFloatingControl,
  element,
  floatingLabelField,
  iconButton,
  labelControl,
  moreActionsMenu,
  nextControlId,
  selectOption
} from "./dom.js";
import { holdNewRow } from "./editor-focus.js";
import {
  classifySequenceItem,
  formatAnchoredValue,
  formatCommandSpec,
  formatFunctionCall,
  formatImportedAnchor,
  formatPotionSpec,
  formatSequenceMerge,
  formatStringMatcher,
  parseAliasName,
  parseAnchorName,
  parseAnchoredValue,
  parseCommandSpec,
  parseFunctionCall,
  parseImportedAnchor,
  parsePotionSpec,
  parseSequenceMerge,
  parseStringMatcher
} from "./kingdoms-yaml.js";
import { messagePreviewElement, readableCondition } from "./message-preview.js";
import { richValueTrigger } from "./rich-value-dialog.js";
import { labelForKey } from "./schema-options.js";
import { unwrapNullable } from "./schema-types.js";
import { attachRegistry, registryContains, registryForType } from "./spigot-registry.js";
import { optionPathMarker } from "./yaml-path.js";
import { formatSimpleSequence, formatStringLiteral, indexYamlSource, parseSimpleLiteral } from "./yaml-source.js";

function settingFloatingControl(label, control) {
  return createFloatingControl(label, control, {
    idPrefix: "editor-setting-control",
    floatingField: floatingLabelField(control),
    setAriaLabel: true
  });
}

export function enumOptionLabel(type, value) {
  return type.valueLabels?.[value] ?? value;
}

export function isCommandKey(key) {
  return /^(?:command|commands|smart-command)$/i.test(String(key));
}

export function basicTextEditor(value, onUpdate) {
  const input = element("input", "form-control editor-input editor-input--code");
  input.value = value;
  input.addEventListener("change", () => onUpdate(input.value));
  return inputEditor(input);
}

export function inputEditor(input, getValue = () => input.value) {
  return {
    root: input,
    value: getValue,
    reportValidity: () => input.reportValidity(),
    setDuplicate: (duplicate) => input.setCustomValidity(duplicate ? "Set values must be unique." : ""),
    focus: () => input.focus()
  };
}

export function compoundEditor(root, inputs, getValue, primary) {
  return {
    root,
    value: getValue,
    reportValidity: () => inputs.every((input) => input.reportValidity()),
    setDuplicate: (duplicate) => primary.setCustomValidity(duplicate ? "Set values must be unique." : ""),
    focus: () => primary.focus()
  };
}

export function labeledInput(label, value, type = "text") {
  const input = element("input", "form-control editor-input");
  input.type = type;
  input.value = value;
  input.setAttribute("aria-label", label);
  return { root: settingFloatingControl(label, input), input };
}

export function simpleSequenceControl(type, entry, onChange, anchorActions = {}, options = {}) {
  const wrapper = element("div", "editor-list d-grid gap-2");
  const rows = element("div", "d-grid gap-2");
  const collectionItems = options.collectionItems ?? entry.collectionItems;
  const itemName = options.itemName ?? "item";
  const items = collectionItems.map((item) => ({
    value: String(parseSimpleLiteral(item.source).value),
    original: item
  }));
  let editors = [];
  let sortable;
  const nextValue = options.nextValue ?? ((currentValues) => nextListValue(type, currentValues));
  // Fixed-choice sets write immediately on add and mark chosen values unavailable across sibling rows
  const commitOnAdd = options.commitOnAdd || isFixedChoiceSet(type);
  const refreshChoiceAvailability = () => {
    if (!isFixedChoiceSet(type)) {
      return;
    }

    editors.forEach((editor, index) =>
      editor.setUnavailable?.(items.filter((_, itemIndex) => itemIndex !== index).map((item) => item.value))
    );
  };

  const commit = () => {
    editors.forEach((editor) => editor.setDuplicate(false));

    if (type.kind === "set") {
      const seen = new Set();
      items.forEach((item, index) => {
        const normalized = item.value.trim().toLocaleLowerCase("en-US");

        if (seen.has(normalized)) {
          editors[index].setDuplicate(true);
        }

        seen.add(normalized);
      });
    }

    if (editors.some((editor) => !editor.reportValidity())) {
      return;
    }

    const nextValues = items.map((item) => item.value);
    const replacement = options.formatValues
      ? options.formatValues(nextValues)
      : formatSimpleSequence(entry, nextValues, (value, original, index) =>
          formatListItem(type.elements, value, items[index]?.original?.source ?? original)
        );
    sortable?.destroy();
    sortable = null;
    holdNewRow(null);
    onChange(entry.path, replacement, { literal: false });
  };

  const moveItem = (from, to, { focus = false } = {}) => {
    moveListItem(items, from, to);
    renderRows();
    commit();
    if (focus) {
      focusListHandle(entry.path, to);
    }
  };

  const renderRows = () => {
    rows.replaceChildren();
    editors = [];
    items.forEach((item, index) => {
      const row = element("div", "editor-list-row d-grid gap-2 align-items-center rounded-3");
      const handle = dragHandle(`${itemName} ${index + 1}`, index, items.length, moveItem);
      const editor = listItemEditor(
        type.elements,
        item.value,
        item.original,
        entry.key,
        (nextValue) => {
          items[index].value = nextValue;
          refreshChoiceAvailability();
          commit();
        },
        anchorActions,
        entry.path,
        entry,
        index,
        options
      );
      labelControl(editor.root, `${labelForKey(entry.key)}: ${itemName} ${index + 1}`);
      editors.push(editor);
      const sharingMenu = listItemSharingMenu(item, index, entry, anchorActions);
      const remove = iconButton(
        `Remove ${itemName} ${index + 1}`,
        "fa-solid fa-xmark",
        "editor-icon-button editor-interactive-surface editor-icon-button--danger d-inline-grid"
      );
      remove.addEventListener("click", () => {
        items.splice(index, 1);
        renderRows();
        commit();
      });
      const value = element("div", "editor-list-value d-grid gap-2");
      value.append(editor.root);
      row.append(handle, value);
      if (sharingMenu) {
        row.append(sharingMenu);
      }

      row.append(remove);
      rows.append(row);
    });
    refreshChoiceAvailability();
  };

  const add = actionButton(`Add ${itemName}`, "fa-solid fa-plus", "btn btn-sm btn-site-secondary align-self-start");
  add.addEventListener("click", () => {
    const currentValues = items.map((item) => item.value);
    const value = nextValue(currentValues);

    if (value === null || value === undefined) {
      return;
    }

    items.push({ value: String(value), original: null });
    renderRows();
    if (commitOnAdd) {
      commit();
      return;
    }

    editors.at(-1)?.focus();
    holdNewRow(rows.lastElementChild);
  });

  const updateAddState = () => {
    const value = nextValue(items.map((item) => item.value));
    add.disabled = value === null || value === undefined;
    add.title = add.disabled ? (options.unavailableTitle ?? "No more values are available.") : "";
  };

  renderRows();
  updateAddState();
  sortable = makeSortable(rows, moveItem);
  wrapper.append(
    rows,
    add,
    element("small", "editor-control-hint", options.hint ?? "Drag the grip to change the order.")
  );
  return wrapper;
}

function listItemSharingMenu(item, itemIndex, entry, anchorActions) {
  const syntax = item.original?.syntax;
  const target = { path: entry.path, itemIndex };
  const actions = [];

  if (!syntax && anchorActions.create) {
    actions.push({
      label: "Create shared value",
      description: "Name this line so later list items can link to it.",
      icon: "fa-solid fa-link",
      action: () => anchorActions.create(target, `item ${itemIndex + 1} in ${labelForKey(entry.key)}`)
    });
  }

  if (syntax?.kind !== "anchor" && anchorActions.use) {
    actions.push({
      label: syntax?.kind === "alias" ? "Link to another shared value" : "Link to shared value",
      description: "Use a compatible line defined earlier in this file.",
      icon: "fa-solid fa-share",
      action: () => anchorActions.use(target, `item ${itemIndex + 1} in ${labelForKey(entry.key)}`)
    });
  }

  if (syntax?.kind === "alias" && anchorActions.detachList) {
    const name = parseAliasName(item.value);
    actions.push({
      label: "Unlink and edit separately",
      description: `Copy the current value from "${name}" into this list item.`,
      icon: "fa-solid fa-link-slash",
      action: () => anchorActions.detachList(target, name)
    });
  }

  if (syntax?.kind === "alias" && anchorActions.revealList) {
    const name = parseAliasName(item.value);
    actions.unshift({
      label: "Go to shared value",
      description: `Show where "${name}" is defined.`,
      icon: "fa-solid fa-arrow-up-right-from-square",
      action: () => anchorActions.revealList(target, name)
    });
  }

  if (syntax?.kind === "anchor" && anchorActions.removeList) {
    const name = parseAnchorName(item.value);
    actions.push({
      label: "Stop sharing",
      description: `Keep "${name}" and every linked item as independent values.`,
      icon: "fa-solid fa-link-slash",
      action: () => anchorActions.removeList(target, name)
    });
  }

  if (!actions.length) {
    return null;
  }

  return moreActionsMenu(actions, `Shared value actions for item ${itemIndex + 1}`);
}

function makeSortable(rows, onMove) {
  return Sortable.create(rows, {
    animation: 160,
    draggable: ".editor-list-row",
    handle: ".editor-drag-handle",
    chosenClass: "is-sorting",
    ghostClass: "is-sortable-ghost",
    onEnd(event) {
      if (event.oldIndex === undefined || event.newIndex === undefined || event.oldIndex === event.newIndex) {
        return;
      }

      onMove(event.oldIndex, event.newIndex);
    }
  });
}

function dragHandle(label, index, itemCount, onMove) {
  const handle = iconButton(
    `Drag to reorder ${label}. Use the arrow keys to move it.`,
    "fa-solid fa-grip-vertical",
    "editor-icon-button editor-interactive-surface editor-drag-handle editor-drag-surface d-inline-grid align-self-start"
  );
  handle.addEventListener("keydown", (event) => {
    const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    const nextIndex = index + offset;

    if (!offset || nextIndex < 0 || nextIndex >= itemCount) {
      return;
    }

    event.preventDefault();
    onMove(index, nextIndex, { focus: true });
  });
  return handle;
}

function focusListHandle(path, index) {
  window.requestAnimationFrame(() => {
    const marker = optionPathMarker(path);
    const field = [...document.querySelectorAll("[data-option-path]")].find(
      (candidate) => candidate.dataset.optionPath === marker
    );
    field?.querySelectorAll(".editor-drag-handle")[index]?.focus();
  });
}

function moveListItem(items, from, to) {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return;
  }

  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
}

function listItemEditor(
  type,
  value,
  item,
  parentKey,
  onUpdate,
  anchorActions,
  parentPath,
  parentEntry,
  itemIndex = -1,
  options = {}
) {
  const current = unwrapNullable(type);

  if (item?.syntax?.kind === "function-call") {
    return functionListEditor(value, onUpdate, parentEntry, item);
  }

  if (item?.syntax?.kind === "imported-anchor") {
    return importedAnchorListEditor(value, onUpdate, anchorActions?.rename, parentPath, parentEntry);
  }

  if (item?.syntax?.kind === "anchor") {
    return anchoredListEditor(
      value,
      current,
      parentKey,
      onUpdate,
      anchorActions?.rename,
      parentPath,
      parentEntry,
      options
    );
  }

  if (item?.syntax?.kind === "sequence-merge") {
    return sequenceMergeEditor(value, onUpdate, anchorActions?.names);
  }

  if (item?.syntax?.kind === "alias") {
    const target = { path: parentPath, itemIndex };

    return reusableAliasListEditor(value, onUpdate, {
      type: current,
      parentKey,
      parentEntry,
      names: anchorActions?.listNames?.(target) ?? [],
      resolvedSource: anchorActions?.resolveList?.(target, parseAliasName(value) ?? "") ?? "",
      unionChoiceForEntry: options.unionChoiceForEntry
    });
  }

  if (current.typeName === "Potion") {
    return potionEditor(value, onUpdate);
  }

  if (["StringMatcher", "StringMatcher<Material>"].includes(current.typeName)) {
    return matcherEditor(value, current.typeName === "StringMatcher<Material>", onUpdate);
  }

  if (isCommandKey(parentKey) || /^(?:CONSOLE|PLAYER|OP):/.test(value)) {
    return commandEditor(value, onUpdate);
  }

  if (current.typeName === "Message") {
    return messageListEditor(value, parentKey, parentEntry, onUpdate, options.openMessageEditor);
  }

  if (current.kind === "enum") {
    const select = element("select", "form-select editor-input");
    const values = [...current.values];

    if (value && !values.includes(value)) {
      values.unshift(value);
    }

    values.forEach((candidate) =>
      select.append(selectOption(enumOptionLabel(current, candidate), candidate, candidate === value))
    );
    select.addEventListener("change", () => onUpdate(select.value));
    const editor = inputEditor(select);
    editor.setUnavailable = (otherValues) => {
      for (const candidate of select.options) {
        candidate.disabled = listChoiceUnavailable(candidate.value, select.value, otherValues);
      }
    };
    return editor;
  }

  if (current.kind === "boolean") {
    const select = element("select", "form-select editor-input");
    select.append(selectOption("Enabled", "true", value.toLocaleLowerCase("en-US") === "true"));
    select.append(selectOption("Disabled", "false", value.toLocaleLowerCase("en-US") === "false"));
    select.addEventListener("change", () => onUpdate(select.value));
    return inputEditor(select);
  }

  const input = element("input", "form-control editor-input");
  input.type = current.kind === "integer" || current.kind === "decimal" ? "number" : "text";
  if (current.kind === "integer") {
    input.step = "1";
  }

  if (current.kind === "decimal") {
    input.step = "any";
  }

  input.value = value;
  if (current.minimum !== undefined) {
    input.min = String(current.minimum);
  }

  if (current.maximum !== undefined) {
    input.max = String(current.maximum);
  }

  const registry = registryForType(current);
  const inputControl = registry ? attachRegistry(input, registry) : input;
  input.addEventListener("change", () => {
    if (registry && current.allowCustom === false) {
      const original = String(parseSimpleLiteral(item?.source ?? "").value ?? "");
      const unchangedUnknown = input.value === original && !registryContains(registry, original);
      input.setCustomValidity(
        registryContains(registry, input.value) || unchangedUnknown
          ? ""
          : `Choose a ${registry.typeName} value from the list.`
      );
    }

    if (input.reportValidity()) {
      onUpdate(input.value);
    }
  });
  const editor = inputEditor(input);
  editor.root = inputControl;
  return editor;
}

function messageListEditor(value, parentKey, parentEntry, onUpdate, openMessageEditor) {
  const trigger = richValueTrigger(
    `Edit formatted ${labelForKey(parentKey).toLocaleLowerCase("en-US")} line`,
    messagePreviewElement(value, {
      macros: parentEntry.messageMacros,
      showHeading: false,
      showDetails: false,
      interactive: false
    })
  );
  let duplicate = false;
  trigger.addEventListener("click", () =>
    openMessageEditor?.({
      entry: parentEntry,
      source: value,
      title: `Edit ${labelForKey(parentKey)} line`,
      eyebrow: "Formatted message",
      onSave: onUpdate
    })
  );
  return {
    root: trigger,
    value: () => value,
    reportValidity: () => !duplicate,
    setDuplicate: (next) => {
      duplicate = next;
      trigger.classList.toggle("is-invalid", next);
      trigger.setAttribute("aria-invalid", String(next));
    },
    focus: () => trigger.focus()
  };
}

function formatListItem(type, value, original) {
  const current = unwrapNullable(type);

  if (classifySequenceItem(value)) {
    return value;
  }

  if (current.kind === "boolean") {
    return value === "true" ? "true" : "false";
  }

  if (current.kind === "integer" || current.kind === "decimal") {
    return value;
  }

  return formatStringLiteral(value, original);
}

function initialListValue(type) {
  const current = unwrapNullable(type);

  if (current.typeName === "Potion") {
    return "SPEED, 60, 1";
  }

  if (current.kind === "boolean") {
    return "false";
  }

  if (current.kind === "integer" || current.kind === "decimal") {
    return String(current.minimum ?? 0);
  }

  if (current.kind === "enum") {
    return current.values[0] ?? "";
  }

  return "";
}

export function nextListValue(type, currentValues = []) {
  const current = unwrapNullable(type);
  const elements = unwrapNullable(current.elements);

  if (current.kind !== "set" || elements?.kind !== "enum") {
    return initialListValue(current.elements);
  }

  const used = new Set(currentValues.map((value) => String(value).toLocaleLowerCase("en-US")));

  return elements.values.find((value) => !used.has(String(value).toLocaleLowerCase("en-US"))) ?? null;
}

export function listChoiceUnavailable(candidate, currentValue, otherValues = []) {
  const normalizedCandidate = String(candidate).toLocaleLowerCase("en-US");

  if (normalizedCandidate === String(currentValue).toLocaleLowerCase("en-US")) {
    return false;
  }

  return otherValues.some((value) => String(value).toLocaleLowerCase("en-US") === normalizedCandidate);
}

function isFixedChoiceSet(type) {
  const current = unwrapNullable(type);

  return current.kind === "set" && unwrapNullable(current.elements)?.kind === "enum";
}

export function potionEditor(value, onUpdate) {
  const parsed = parsePotionSpec(value);

  if (!parsed) {
    const input = element("input", "form-control editor-input editor-input--code");
    input.value = value;
    input.placeholder = "SPEED, 60, 1 %100";
    input.addEventListener("change", () => onUpdate(input.value));
    const editor = inputEditor(input);
    editor.root = controlWithHint(input, "Potion format: effect, duration in seconds, level, and optional %chance.");
    return editor;
  }

  const root = element("div", "editor-compound d-grid gap-2");
  const grid = element("div", "editor-compound-grid editor-potion-grid d-grid gap-2");
  const effect = labeledInput("Effect", parsed.effect);
  attachRegistry(effect.input, registryForType({ typeName: "PotionEffectType" }));
  const duration = labeledInput("Seconds", parsed.duration, "number");
  duration.input.min = "0";
  duration.input.step = "any";
  const level = labeledInput("Level", parsed.level, "number");
  level.input.min = "1";
  level.input.step = "1";
  const chance = labeledInput("Chance %", parsed.chance, "number");
  chance.input.min = "0";
  chance.input.max = "100";
  chance.input.step = "any";
  const inputs = [effect.input, duration.input, level.input, chance.input];
  const getValue = () =>
    formatPotionSpec({
      effect: effect.input.value,
      duration: duration.input.value,
      level: level.input.value,
      chance: chance.input.value
    });
  inputs.forEach((input) =>
    input.addEventListener("change", () => {
      if (inputs.every((candidate) => candidate.reportValidity())) {
        onUpdate(getValue());
      }
    })
  );
  grid.append(effect.root, duration.root, level.root, chance.root);
  root.append(
    grid,
    element(
      "small",
      "editor-control-hint",
      "Potion effect, duration in seconds, level (starting at 1), and optional chance."
    )
  );
  return compoundEditor(root, inputs, getValue, effect.input);
}

export function matcherEditor(value, material, onUpdate) {
  const parsed = parseStringMatcher(value);
  const root = element("div", "editor-compound d-grid gap-2");
  const grid = element("div", "editor-compound-grid editor-compound-grid--two d-grid gap-2");
  const mode = element("select", "form-select editor-input");
  ["EXACT", "CI", "CONTAINS", "STARTS", "ENDS", "REGEX", "REGEX@CI"].forEach((candidate) => {
    mode.append(selectOption(labelForKey(candidate.replace("@", " ")), candidate, candidate === parsed.mode));
  });
  const modeField = settingFloatingControl("Match", mode);
  const pattern = labeledInput(material ? "Material or pattern" : "Value or pattern", parsed.value);

  if (material) {
    attachRegistry(pattern.input, registryForType({ typeName: "Material" }));
  }

  const inputs = [mode, pattern.input];
  const getValue = () => formatStringMatcher(mode.value, pattern.input.value);
  const commit = () => {
    pattern.input.setCustomValidity("");
    if (mode.value.startsWith("REGEX")) {
      try {
        new RegExp(pattern.input.value);
      } catch (error) {
        pattern.input.setCustomValidity(error.message);
      }
    }

    if (pattern.input.reportValidity()) {
      onUpdate(getValue());
    }
  };
  mode.addEventListener("change", commit);
  pattern.input.addEventListener("change", commit);
  grid.append(modeField, pattern.root);
  root.append(
    grid,
    element(
      "small",
      "editor-control-hint",
      "Choose exact, case-insensitive, contains, starts/ends with, or regular-expression matching."
    )
  );
  return compoundEditor(root, inputs, getValue, pattern.input);
}

export function commandEditor(value, onUpdate) {
  const parsed = parseCommandSpec(value);
  const root = element("div", "editor-compound d-grid gap-2");
  const grid = element("div", "editor-compound-grid editor-compound-grid--two d-grid gap-2");
  const executor = element("select", "form-select editor-input");
  [
    ["Default player", "DEFAULT"],
    ["Console", "CONSOLE"],
    ["Player", "PLAYER"],
    ["Temporary operator", "OP"]
  ].forEach(([label, candidate]) => executor.append(selectOption(label, candidate, candidate === parsed.executor)));
  const executorField = settingFloatingControl("Run as", executor);
  const command = labeledInput("Command", parsed.command);
  const inputs = [executor, command.input];
  const getValue = () => formatCommandSpec(executor.value, command.input.value);
  inputs.forEach((input) => input.addEventListener("change", () => onUpdate(getValue())));
  grid.append(executorField, command.root);
  root.append(
    grid,
    element("small", "editor-control-hint", "The leading slash is optional. Choose who should run this command.")
  );
  return compoundEditor(root, inputs, getValue, command.input);
}

function functionListEditor(value, onUpdate, parentEntry, item) {
  const parsed = parseFunctionCall(value);

  if (!parsed) {
    return basicTextEditor(value, onUpdate);
  }

  const definitions = parentEntry?.templateDefinitions ?? [];
  const callLine = item?.line ?? parentEntry?.line ?? Infinity;
  const definition = definitions
    .filter((candidate) => candidate.name === parsed.name && candidate.entry.line <= callLine)
    .at(-1);
  const root = element("div", "editor-ghost-card rounded-3 p-2 d-grid gap-2");
  const names = [
    ...new Set([
      ...definitions.filter((candidate) => candidate.entry.line <= callLine).map((candidate) => candidate.name),
      parsed.name
    ])
  ];
  const name =
    names.length > 1
      ? element("select", "form-select editor-input editor-input--code")
      : element("input", "form-control editor-input editor-input--code");

  if (name.tagName === "SELECT") {
    names.forEach((candidate) => name.append(selectOption(candidate, candidate, candidate === parsed.name)));
  } else {
    name.value = parsed.name;
    name.pattern = "[A-Za-z0-9_\\-]+";
  }

  const values = [...parsed.args];
  const parameterNames = definition?.parameters ?? [];

  while (values.length < parameterNames.length) {
    values.push('""');
  }

  const controls = element("div", "editor-compound-grid editor-compound-grid--two d-grid gap-2");
  const inputs = [name];
  values.forEach((argument, index) => {
    const input = element("input", "form-control editor-input editor-input--code");
    input.value = argument;
    inputs.push(input);
    const label = parameterNames[index]
      ? parameterNames[index]
          .replace(/^<|>$/g, "")
          .replaceAll(/[-_]+/g, " ")
          .replace(/\b\w/g, (letter) => letter.toUpperCase())
      : `Extra input ${index - parameterNames.length + 1}`;
    controls.append(settingFloatingControl(label, input));
  });
  const getValue = () =>
    formatFunctionCall(
      name.value,
      inputs.slice(1).map((input) => input.value)
    );
  const commit = () => {
    if (inputs.every((input) => input.reportValidity())) {
      onUpdate(getValue());
    }
  };
  inputs.forEach((input) => input.addEventListener("change", commit));
  root.append(
    settingFloatingControl("Entry template", name),
    controls,
    element(
      "small",
      "editor-control-hint",
      definition
        ? "This list item is generated from the entry template above."
        : "The referenced entry template could not be resolved earlier in this file."
    )
  );
  if (definition && parsed.args.length !== parameterNames.length) {
    root.append(
      element(
        "small",
        "editor-validation--warning",
        `This call supplies ${parsed.args.length} ${parsed.args.length === 1 ? "input" : "inputs"}. The template declares ${parameterNames.length}.`
      )
    );
  }

  if (definition && parentEntry?.onNavigateTemplate) {
    const reveal = actionButton(
      "Show entry template",
      "fa-solid fa-arrow-up-right-from-square",
      "btn btn-sm btn-site-secondary justify-self-start"
    );
    reveal.addEventListener("click", () => parentEntry.onNavigateTemplate({ path: definition.entry.path }));
    root.append(reveal);
  }

  return compoundEditor(root, inputs, getValue, name);
}

function importedAnchorListEditor(value, onUpdate, onRenameAnchor, parentPath, parentEntry) {
  const parsed = parseImportedAnchor(value);

  if (!parsed) {
    return basicTextEditor(value, onUpdate);
  }

  const imported = parentEntry?.templateContext?.imported;
  const root = element("div", "editor-ghost-card rounded-3 p-2 d-grid gap-2");
  const fields = element("div", "editor-compound-grid editor-compound-grid--two d-grid gap-2");
  const local = labeledInput("Shared value name in this file", parsed.localName);
  const parentInput = imported?.anchors?.length
    ? element("select", "form-select editor-input editor-input--code")
    : element("input", "form-control editor-input editor-input--code");

  if (parentInput.tagName === "SELECT") {
    const names = [...new Set([parsed.parentName, ...imported.anchors.map((candidate) => candidate.name)])];
    names.forEach((name) => parentInput.append(selectOption(name, name, name === parsed.parentName)));
  } else {
    parentInput.value = parsed.parentName;
    parentInput.pattern = "[A-Za-z0-9_\\-]+";
  }

  const parent = settingFloatingControl("Value from the parent template", parentInput);
  const inputs = [local.input, parentInput];
  local.input.pattern = "[A-Za-z0-9_\\-]+";
  const getValue = () => formatImportedAnchor(local.input.value, parentInput.value);
  local.input.addEventListener("change", () => {
    if (!inputs.every((candidate) => candidate.reportValidity())) {
      return;
    }

    if (onRenameAnchor) {
      onRenameAnchor(parentPath, local.input.value, parsed.localName);
    } else {
      onUpdate(getValue());
    }
  });
  parentInput.addEventListener("change", () => {
    if (inputs.every((candidate) => candidate.reportValidity())) {
      onUpdate(getValue());
    }
  });
  fields.append(local.root, parent);
  root.append(
    fields,
    element(
      "small",
      "editor-control-hint",
      imported?.resolved
        ? `Imports a named value from ${imported.parentFileName}.`
        : "The parent template is not among the open files, so its available values cannot be listed."
    )
  );
  if (imported?.resolved && parentEntry?.onNavigateTemplate) {
    const reveal = actionButton(
      "Open parent value",
      "fa-solid fa-arrow-up-right-from-square",
      "btn btn-sm btn-site-secondary justify-self-start"
    );
    reveal.addEventListener("click", () => {
      const target = imported.anchors.find((candidate) => candidate.name === parentInput.value);

      if (target) {
        parentEntry.onNavigateTemplate({ fileName: imported.parentFileName, path: target.path });
      }
    });
    root.append(reveal);
  }

  return compoundEditor(root, inputs, getValue, local.input);
}

function anchoredListEditor(value, type, parentKey, onUpdate, onRenameAnchor, parentPath, parentEntry, options = {}) {
  const parsed = parseAnchoredValue(value);

  if (!parsed) {
    return basicTextEditor(value, onUpdate);
  }

  const name = element("input", "form-control editor-input editor-input--code editor-list-anchor-name");
  name.value = parsed.name;
  name.pattern = "[A-Za-z0-9_\\-]+";
  name.setAttribute("aria-label", "Shared value name");
  const literal = parseSimpleLiteral(parsed.value);
  const current = unwrapNullable(type);
  let sharedValue = String(literal.value);
  const getValue = () => formatAnchoredValue(name.value, formatListItem(current, sharedValue, parsed.value));
  const shared = listItemEditor(
    current,
    sharedValue,
    null,
    parentKey,
    (nextValue) => {
      sharedValue = nextValue;
      onUpdate(getValue());
    },
    {},
    parentPath,
    parentEntry,
    -1,
    options
  );
  name.addEventListener("change", () => {
    if (!name.reportValidity() || name.value.trim() === parsed.name) {
      return;
    }

    if (onRenameAnchor) {
      onRenameAnchor(parentPath, name.value, parsed.name);
    } else {
      onUpdate(getValue());
    }
  });
  const relationship = reusableListItemFrame({
    eyebrow: "Shared value",
    relationLabel: "Shared as",
    help: "Later compatible list items can link to this value.",
    control: name
  });
  const root = reusableRelationshipFlow(shared.root, relationship);

  return {
    root,
    value: getValue,
    reportValidity: () => name.reportValidity() && shared.reportValidity(),
    setDuplicate: (duplicate) => shared.setDuplicate(duplicate),
    focus: () => shared.focus()
  };
}

function sequenceMergeEditor(value, onUpdate, anchorNames = []) {
  const parsed = parseSequenceMerge(value) ?? { operator: "<<", anchor: "shared" };
  const root = element("div", "editor-ghost-card rounded-3 p-2 d-grid gap-2");
  const primary = element("div", "d-grid gap-2");
  const names = [...new Set([parsed.anchor, ...anchorNames].filter(Boolean))];
  const input =
    names.length > 1
      ? element("select", "form-select editor-input editor-input--code")
      : element("input", "form-control editor-input editor-input--code");

  if (input.tagName === "SELECT") {
    names.forEach((name) => input.append(selectOption(name, name, name === parsed.anchor)));
  } else {
    input.value = parsed.anchor;
    input.pattern = "[A-Za-z0-9_\\-]+";
  }

  primary.append(settingFloatingControl("Include lore lines from shared list", input));
  const advanced = element("details", "editor-advanced-syntax");
  const advancedSummary = element("summary", "", "Advanced merge behavior");
  const operator = element("select", "form-select editor-input editor-input--code");
  operator.append(
    selectOption("Insert one shared list", "<", parsed.operator === "<"),
    selectOption("Splice all list items", "<<", parsed.operator === "<<")
  );
  const getValue = () => formatSequenceMerge(operator.value, input.value);

  for (const control of [operator, input]) {
    control.addEventListener("change", () => {
      if (input.reportValidity()) {
        onUpdate(getValue());
      }
    });
  }

  advanced.append(advancedSummary, settingFloatingControl("How to include it", operator));
  root.append(primary, advanced);
  const editor = compoundEditor(root, [operator, input], getValue, input);
  editor.root = controlWithHint(root, "This is a structural include. It is not rendered as literal lore text.");
  return editor;
}

function reusableAliasListEditor(value, onUpdate, context = {}) {
  const name = parseAliasName(value) ?? "";
  const input = element("select", "form-select editor-input editor-input--code");
  const names = [...new Set([name, ...(context.names ?? [])].filter(Boolean))];
  names.forEach((candidate) => input.append(selectOption(candidate, candidate, candidate === name)));
  input.setAttribute("aria-label", "Shared value");
  const getValue = () => `*${input.value}`;
  input.addEventListener("change", () => {
    if (input.reportValidity()) {
      onUpdate(getValue());
    }
  });
  const editor = inputEditor(input, getValue);
  const resolved = parseAnchoredValue(context.resolvedSource)?.value || context.resolvedSource;
  const valuePresentation = resolvedValueControl(resolved, {
    type: context.type,
    messageMacros: context.parentEntry?.messageMacros,
    unionChoiceForEntry: context.unionChoiceForEntry
  });
  const relationship = reusableListItemFrame({
    eyebrow: "Linked value",
    relationLabel: "Linked to",
    help: "This list item follows the shared value.",
    control: input
  });
  editor.root = reusableRelationshipFlow(valuePresentation, relationship);
  return editor;
}

function reusableListItemFrame({ eyebrow, relationLabel, help, control }) {
  return reusableRelationshipCard({ eyebrow, relationLabel, help, control, compact: true });
}

export function reusableRelationshipCard({ eyebrow, relationLabel, help, control, actions = null, compact = false }) {
  const classes = compact
    ? "editor-reusable editor-reusable--list editor-surface-card rounded-3 p-2 d-grid gap-2"
    : "editor-reusable editor-surface-card rounded-3 p-3 d-grid gap-3";
  const root = element("aside", classes);
  const summary = element("div", "editor-reusable-summary d-flex align-items-start gap-2 min-w-0");
  const icon = element("span", "editor-reusable-icon place-items-center d-grid flex-shrink-0");
  icon.append(element("i", "fa-solid fa-link"));
  const copy = element("div", "editor-reusable-copy d-grid gap-1 min-w-0");
  copy.append(element("span", "editor-eyebrow", eyebrow));
  const controlRow = element("div", "editor-reusable-relation d-flex flex-wrap align-items-center gap-2 min-w-0");
  const controlId = control.id || nextControlId("editor-setting-control");
  control.id = controlId;
  const label = element("label", "editor-reusable-name fw-bold", `${relationLabel}:`);
  label.htmlFor = controlId;
  controlRow.append(label, control);
  copy.append(controlRow);
  copy.append(element("span", `editor-reusable-help${compact ? " text-truncate" : ""}`, help));
  summary.append(icon, copy);
  root.append(summary);
  if (actions?.childElementCount) {
    root.append(actions);
  }

  return root;
}

export function reusableRelationshipFlow(value, relationship) {
  const root = element("div", "editor-reusable-flow d-grid min-w-0");
  const valueWrapper = element("div", "editor-reusable-flow-value d-grid gap-2 min-w-0");
  valueWrapper.append(value);
  root.append(valueWrapper, reusableTreeConnector(), relationship);
  return root;
}

function reusableTreeConnector() {
  const connector = element("span", "editor-reusable-flow-connector");
  connector.setAttribute("aria-hidden", "true");
  return connector;
}

export function resolvedValueControl(source, { type = null, messageMacros = null, unionChoiceForEntry = null } = {}) {
  const resolved = String(parseSimpleLiteral(source).value ?? "");
  let resolvedType = unwrapNullable(type);

  if (resolvedType?.kind === "union" && unionChoiceForEntry) {
    resolvedType = unwrapNullable(unionChoiceForEntry(resolvedType.choices, { source }));
  }

  if (["Message", "MessageEntry"].includes(resolvedType?.typeName)) {
    const preview = messagePreviewElement(resolved, {
      macros: messageMacros,
      showHeading: false,
      showDetails: false,
      interactive: false
    });
    preview.classList.add("editor-reusable-flow-resolved-preview");
    preview.setAttribute("aria-disabled", "true");
    return preview;
  }

  if (["list", "set"].includes(resolvedType?.kind)) {
    const summary = resolvedSequenceSummary(source);

    if (summary) {
      const preview = element(
        "div",
        "form-control editor-input editor-input--code editor-reusable-flow-resolved editor-reusable-flow-resolved-list is-disabled"
      );

      if (!summary.items.length) {
        preview.textContent = "No values";
      }

      summary.items.forEach((item, index) => {
        if (index) {
          preview.append(document.createTextNode(", "));
        }

        preview.append(element("span", "editor-reusable-flow-resolved-list-item text-nowrap", item));
      });
      preview.title = `${summary.count} shared ${summary.count === 1 ? "value" : "values"}`;
      preview.setAttribute("aria-disabled", "true");
      preview.setAttribute(
        "aria-label",
        `Resolved shared list with ${summary.count} ${summary.count === 1 ? "value" : "values"}`
      );
      return preview;
    }
  }

  if (["mapping", "object"].includes(resolvedType?.kind)) {
    const summary = resolvedMappingSummary(source);

    if (summary) {
      const preview = element("div", "editor-reusable-flow-resolved-group is-disabled d-grid overflow-hidden");
      const conditionKeys =
        resolvedType.kind === "mapping" && unwrapNullable(resolvedType.keys)?.language === "condition";
      const mappingValueType = resolvedType.kind === "mapping" ? resolvedType.values : null;

      for (const item of summary.items) {
        const row = element("div", "editor-reusable-flow-resolved-group-row d-grid align-items-center gap-2");
        const key = element(
          "span",
          "editor-reusable-flow-resolved-group-key",
          conditionKeys ? `When ${readableCondition(item.key)}` : item.key
        );
        const itemType = unwrapNullable(
          resolvedType.kind === "object"
            ? (resolvedType.fields?.find((candidate) => candidate.key === item.key)?.type ??
                resolvedType.additionalProperties)
            : (resolvedType.fields?.find((candidate) => candidate.key === item.key)?.type ?? mappingValueType)
        );
        const value = ["Message", "MessageEntry"].includes(itemType?.typeName)
          ? messagePreviewElement(item.value, {
              macros: messageMacros,
              showHeading: false,
              showDetails: false,
              interactive: false
            })
          : element("span", "editor-reusable-flow-resolved-group-value", item.value);
        value.classList.add("editor-reusable-flow-resolved-group-message");
        row.append(key, value);
        preview.append(row);
      }

      if (!summary.items.length) {
        preview.append(element("span", "editor-reusable-flow-resolved-group-empty", "No settings"));
      }

      preview.title = `${summary.count} shared ${summary.count === 1 ? "setting" : "settings"}`;
      preview.setAttribute("aria-disabled", "true");
      preview.setAttribute(
        "aria-label",
        `Resolved shared group with ${summary.count} ${summary.count === 1 ? "setting" : "settings"}`
      );
      return preview;
    }
  }

  const multiline = /\r\n|\n|\r/.test(resolved) || resolved.length > 120;
  const control = element(
    multiline ? "textarea" : "input",
    `form-control editor-input editor-input--code editor-reusable-flow-resolved${multiline ? " editor-input--custom" : ""}`
  );

  if (multiline) {
    control.rows = Math.min(8, Math.max(2, resolved.split(/\r\n|\n|\r/).length));
  } else {
    control.type = "text";
  }

  control.value = resolved;
  control.disabled = true;
  control.spellcheck = false;
  control.placeholder = "Shared value could not be resolved";
  control.setAttribute("aria-label", "Resolved shared value");
  return control;
}

function resolvedSequenceSummary(source) {
  const index = indexYamlSource(`value: ${String(source)}${/(?:\r\n|\n|\r)$/.test(String(source)) ? "" : "\n"}`);
  const items = index.byPath.get("value")?.collectionItems;

  if (!items) {
    return null;
  }

  const values = items.map((item) => String(parseSimpleLiteral(item.source).value ?? item.source));

  return {
    count: items.length,
    items: values
  };
}

function resolvedMappingSummary(source) {
  const raw = String(source);
  const wrapped = /^(?:\r\n|\n|\r)/.test(raw)
    ? `value:${raw}`
    : `value:\n${raw
        .split(/\r\n|\n|\r/)
        .map((line) => `  ${line}`)
        .join("\n")}\n`;
  const index = indexYamlSource(wrapped);
  const owner = index.byPath.get("value");

  if (!owner?.container) {
    return null;
  }

  const items = index.entries
    .filter((entry) => entry.path.length === 2 && entry.path[0] === "value")
    .map((entry) => ({
      key: String(entry.key),
      value: entry.container ? "Nested settings" : String(parseSimpleLiteral(entry.source).value ?? entry.source)
    }));

  return { count: items.length, items };
}
