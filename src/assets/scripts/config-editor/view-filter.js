import { unwrapNullable } from "./schema-types.js";
import { optionTier } from "./editor-capabilities.js";
import { parseAnchoredValue, parseBlockScalar } from "./kingdoms-yaml.js";
import { blockSequenceSources, parseSimpleLiteral } from "./yaml-source.js";

const VIEW_MODES = new Set(["all", "common", "advanced", "changed", "customized"]);

export function filterSections(sections, options = {}) {
  const query = normalizeSearch(options.query);
  const mode = VIEW_MODES.has(options.mode) ? options.mode : "all";
  const context = { ...options, query, mode };

  return sections
    .map((section) => projectSection(section, context))
    .filter(Boolean);
}

export function firstMatchingFieldPath(sections, options = {}) {
  const query = normalizeSearch(options.query);

  if (!query) {
    return null;
  }

  for (const section of filterSections(sections, options)) {
    const hit = firstFieldInOwner(section);

    if (hit) {
      return hit;
    }
  }

  return null;
}

function firstFieldInOwner(owner) {
  if (owner.fields.length) {
    return owner.fields[0].path;
  }

  for (const group of owner.groups) {
    const hit = firstFieldInOwner(group);

    if (hit) {
      return hit;
    }
  }

  return null;
}

export function ownerIsAdvanced(owner) {
  const type = unwrapNullable(owner.type ?? owner.valueType);

  return Boolean(
    optionTier(type) === "advanced"
      || owner.inferred
      || owner.entry?.advancedOnly
      || owner.syntax
      || owner.entry?.syntax
      || owner.annotations?.length
      || owner.entry?.annotations?.length
      || ["advanced", "expression", "mapping", "object", "unknown"].includes(type?.kind)
  );
}

export function ownerIsCommon(owner) {
  const type = unwrapNullable(owner.type ?? owner.valueType);

  return optionTier(type) === "common";
}

export function ownerSearchText(owner) {
  const type = unwrapNullable(owner.type ?? owner.valueType);

  return normalizeSearch([
    owner.label,
    owner.key,
    owner.path?.join(" "),
    owner.path?.join("."),
    owner.entry?.key,
    owner.entry && !owner.entry.container ? owner.entry.source : "",
    owner.entry?.comments?.join(" "),
    owner.comments?.join(" "),
    owner.syntax?.label,
    owner.annotations?.map((annotation) => annotation.label).join(" "),
    type?.typeName,
    type?.description,
    type?.kind
  ].filter(Boolean).join(" "));
}

function projectSection(section, context) {
  const queryMatched = matchesQuery(section, context.query);
  const modeMatched = inheritedModeMatch(section, context, false);
  const fields = section.fields.filter((field) => fieldMatches(field, context, queryMatched, modeMatched));
  const availableFields = projectAvailableFields(section, context, queryMatched);
  const groups = section.groups
    .map((group) => projectGroup(group, context, queryMatched, modeMatched))
    .filter(Boolean);
  const ownMatch = Boolean(section.entry) && ownerMatches(section, context, false);

  if (!ownMatch && !fields.length && !groups.length && !availableFields.length) {
    return null;
  }

  return {
    ...section,
    fields,
    groups,
    availableFields,
    visibleFieldCount: fields.length + groups.reduce((total, group) => total + group.visibleFieldCount, 0),
    visibleGroupCount: groups.reduce((total, group) => total + 1 + group.visibleGroupCount, 0),
    matchedDirectly: ownMatch
  };
}

function projectGroup(group, context, parentQueryMatched, parentModeMatched) {
  const queryMatched = parentQueryMatched || matchesQuery(group, context.query);
  const modeMatched = inheritedModeMatch(group, context, parentModeMatched);
  const fields = group.fields.filter((field) => fieldMatches(field, context, queryMatched, modeMatched));
  const availableFields = projectAvailableFields(group, context, queryMatched);
  const groups = group.groups
    .map((child) => projectGroup(child, context, queryMatched, modeMatched))
    .filter(Boolean);
  const ownMatch = Boolean(group.entry) && ownerMatches(group, context, parentQueryMatched);
  const ownsStructureControls = availableFields.length > 0
    || group.dynamicMapping && !context.query && context.mode === "all";

  if (!ownMatch && !fields.length && !groups.length && !ownsStructureControls) {
    return null;
  }

  return {
    ...group,
    fields,
    groups,
    availableFields,
    visibleFieldCount: fields.length + groups.reduce((total, child) => total + child.visibleFieldCount, 0),
    visibleGroupCount: groups.reduce((total, child) => total + 1 + child.visibleGroupCount, 0),
    matchedDirectly: ownMatch
  };
}

function fieldMatches(field, context, parentQueryMatched, parentModeMatched) {
  if (!parentQueryMatched && !matchesQuery(field, context.query)) {
    return false;
  }

  return parentModeMatched || matchesMode(field, context);
}

export function hasComparableDefaults(sections, defaultOptions) {
  return sections.some((owner) => expandedFromScalar(owner, defaultOptions)
    || owner.fields.some((field) => defaultOptions(field.path).length > 0)
    || hasComparableDefaults(owner.groups, defaultOptions));
}

// A scalar expanded into a group has no individual defaults for its new children
function expandedFromScalar(owner, defaultOptions) {
  if (!owner.entry?.container || !(owner.fields.length || owner.groups.length)) {
    return false;
  }

  const options = defaultOptions(owner.path);
  return options.length > 0 && options.every((option) => !option.container);
}

function differsFromDefault({ entry, type }, option) {
  if (option.container) {
    return !entry.container;
  }

  if (entry.source === option.source) {
    return false;
  }

  const kind = unwrapNullable(type)?.kind;
  if (entry.collectionItems || option.collectionItems) {
    const sources = entry.collectionItems?.map((item) => item.source)
      ?? (entry.container ? blockSequenceSources(entry.source) : null);

    if (!sources || !option.collectionItems) {
      return true;
    }

    const values = sources.map((source) => scalarValue(source));
    const defaults = option.collectionItems.map((source) => scalarValue(source));

    if (kind === "set") {
      const expected = new Set(defaults);
      return new Set(values).size !== expected.size || values.some((value) => !expected.has(value));
    }

    return values.length !== defaults.length || values.some((value, index) => value !== defaults[index]);
  }

  const text = kind === "expression" || kind === "string";
  return scalarValue(entry.source, text) !== scalarValue(option.source, text);
}

function scalarValue(source, text = false) {
  const value = parseAnchoredValue(source)?.value ?? source;

  if (/^(?:~|null)?$/i.test(value.trim())) {
    return null;
  }

  const block = parseBlockScalar(value);

  if (block) {
    let content = block.content.replaceAll(/\r\n?/g, "\n");

    if (block.header.startsWith(">")) {
      content = content.replace(/^(\S[^\n]*)\n(\n*)(?=\S)/gm, (_, line, blanks) => line + (blanks || " "));
    }

    if (block.header[1] === "+") {
      return content;
    }

    return content.replace(/\n+$/, block.header[1] === "-" ? "" : "\n");
  }

  const literal = parseSimpleLiteral(value).value;
  return text ? String(literal) : literal;
}

function ownerMatches(owner, context, parentQueryMatched) {
  return (parentQueryMatched || matchesQuery(owner, context.query)) && matchesMode(owner, context);
}

function matchesQuery(owner, query) {
  return !query || ownerSearchText(owner).includes(query);
}

function matchesMode(owner, { mode, changed, defaultOptions }) {
  if (mode === "all") {
    return true;
  }

  if (mode === "customized") {
    if (owner.fields) {
      return expandedFromScalar(owner, defaultOptions);
    }

    const options = defaultOptions(owner.path);
    return options.length > 0 && options.every((option) => differsFromDefault(owner, option));
  }

  if (mode === "changed") {
    return changed?.(owner.path ?? []) ?? false;
  }

  if (mode === "common") {
    return ownerIsCommon(owner);
  }

  return mode === "advanced" && ownerIsAdvanced(owner);
}

function inheritedModeMatch(owner, context, parentMatched) {
  if (parentMatched) {
    return true;
  }

  if (!owner.entry || context.mode === "common") {
    return false;
  }

  return matchesMode(owner, context);
}

function projectAvailableFields(owner, context, parentQueryMatched) {
  if (context.mode === "changed" || context.mode === "customized") {
    return [];
  }

  return (owner.availableFields ?? []).filter((option) => {
    const modeMatches = context.mode === "all"
      || context.mode === "common" && option.tier === "common"
      || context.mode === "advanced" && option.tier === "advanced";

    if (!modeMatches) {
      return false;
    }

    if (!context.query || parentQueryMatched) {
      return true;
    }

    return normalizeSearch([
      option.label,
      option.key,
      option.path?.join("."),
      option.description
    ].filter(Boolean).join(" ")).includes(context.query);
  });
}

function normalizeSearch(value) {
  return String(value ?? "").trim().toLocaleLowerCase("en-US");
}
