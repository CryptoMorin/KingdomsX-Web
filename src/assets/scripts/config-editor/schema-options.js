import { editorOverrides } from "./editor-overrides.js";
import { unwrapNullable } from "./schema-types.js";

const guidance = editorOverrides.settingGuidance.map((entry) => ({
  ...entry,
  pathPattern: compileGuidancePattern(entry.pathPattern),
  keyPattern: compileGuidancePattern(entry.keyPattern),
  typePattern: compileGuidancePattern(entry.typePattern),
  commentsPattern: compileGuidancePattern(entry.commentsPattern)
}));

export function labelForKey(key) {
  return key
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function labelForSection(schemaId, key, fallback = labelForKey(key)) {
  if (schemaId === "guis/schema") {
    if (key === "options") {
      return "Options (Buttons)";
    }

    if (key === "[permission]") {
      return "Permission Buttons";
    }

    if (key === "[type]") {
      return "Log Entry Buttons";
    }

    const dynamic = /^\[([^\]]+)]$/.exec(key);

    if (dynamic && !dynamic[1].startsWith("fn-")) {
      return `${labelForKey(dynamic[1])} Buttons`;
    }
  }

  return fallback;
}

export function optionHelp(entry, type) {
  const fromComments = entry?.comments?.length ? entry.comments.join(" ") : "";
  const fromType = type?.description ?? unwrapNullable(type)?.description ?? "";
  let help;

  if (fromComments && fromType && fromType !== fromComments && !fromComments.includes(fromType)) {
    help = `${fromComments} ${fromType}`;
  } else {
    help = fromComments || fromType || "";
  }

  return displayHelpText(help);
}

export function displayHelpText(text) {
  return String(text ?? "").replace(/"default"/gi, "default");
}

export function optionFamilyHelp(entry, type, path = [], schemaId = "") {
  return helpForSetting({
    schemaId,
    path,
    key: entry?.key,
    typeNames: guidanceTypeNames(type),
    syntax: entry?.syntax,
    comments: entry?.comments
  });
}

function helpForSetting(field = {}) {
  const context = {
    schemaId: field.schemaId ?? "",
    path: field.path ?? [],
    key: field.key ?? field.path?.at(-1) ?? "",
    typeNames: field.typeNames ?? [field.typeName ?? field.type?.typeName ?? ""],
    syntax: field.syntax?.kind ?? field.syntax ?? "",
    comments: Array.isArray(field.comments) ? field.comments.join(" ") : String(field.comments ?? "")
  };
  const match = guidance.find((entry) => matchesGuidance(entry, context));

  return match ? { id: match.id, title: match.title, body: match.body } : null;
}

function matchesGuidance(rule, context) {
  const constraints = [
    rule.schemaId && context.schemaId === rule.schemaId,
    rule.root && context.path[0] === rule.root,
    rule.syntax && context.syntax === rule.syntax,
    rule.pathPattern?.test([...context.path, context.key].filter(Boolean).join(".")),
    rule.keyPattern?.test(context.key),
    rule.typePattern && context.typeNames.some((typeName) => rule.typePattern.test(typeName)),
    rule.commentsPattern?.test(context.comments)
  ].filter((value) => value !== undefined);

  return constraints.length > 0 && constraints.every(Boolean);
}

function compileGuidancePattern(pattern) {
  return pattern ? new RegExp(pattern, "i") : undefined;
}

function guidanceTypeNames(type, seen = new Set()) {
  if (!type || seen.has(type)) {
    return [];
  }

  seen.add(type);

  if (type.kind === "nullable" || type.kind === "reference") {
    return guidanceTypeNames(type.kind === "nullable" ? type.value : type.target, seen);
  }

  if (type.kind === "union") {
    return [...new Set(type.choices.flatMap((choice) => guidanceTypeNames(choice, seen)))];
  }

  return [type.kind, type.typeName, type.language].filter(Boolean);
}
