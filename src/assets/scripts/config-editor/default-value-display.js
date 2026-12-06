import { copyText } from "../clipboard.js";
import { element } from "./dom.js";
import { parseBlockScalar } from "./kingdoms-yaml.js";
import { unwrapNullable } from "./schema-types.js";
import { parseSimpleLiteral } from "./yaml-source.js";

export function defaultValueNotice(option, type, optionLabel) {
  const presentation = defaultValuePresentation(option, type);

  if (!presentation) {
    return document.createDocumentFragment();
  }

  if (presentation.kind === "inline") {
    const content = element("p", "mb-0 min-w-0");
    content.append(document.createTextNode("Default: "), element("code", "", presentation.value));

    if (presentation.meaning) {
      content.append(document.createTextNode(` (${presentation.meaning})`));
    }

    return defaultValueWithCopy(content, option, optionLabel);
  }

  const details = element("details", "min-w-0");
  const summary = element("summary");
  summary.append(document.createTextNode("Default: "), element("span", "", presentation.summary));
  details.append(summary);

  if (presentation.kind === "collection") {
    const values = element(
      "ul",
      "editor-setting-default-values list-unstyled mb-0 mt-2 rounded-3 overflow-auto d-grid gap-1"
    );

    for (const item of presentation.items) {
      const value = element("li");
      value.append(element("code", "", item));
      values.append(value);
    }

    details.append(values);
  } else {
    const source = element("pre", "editor-setting-default-source mb-0 mt-2 rounded-3 overflow-auto");
    source.append(element("code", "", presentation.source));
    details.append(source);
  }

  return defaultValueWithCopy(details, option, optionLabel);
}

function defaultValuePresentation(option, type = null) {
  if (!option || option.container) {
    return null;
  }

  if (Array.isArray(option.collectionItems)) {
    const items = option.collectionItems.map(readableDefaultValue);

    if (!items.length) {
      return { kind: "inline", value: "[]", meaning: "No items" };
    }

    const inlineValue = items.join(", ");

    if (items.length <= 3 && inlineValue.length <= 72) {
      return { kind: "inline", value: inlineValue };
    }

    return {
      kind: "collection",
      summary: `${items.length} ${items.length === 1 ? "item" : "items"}`,
      items
    };
  }

  const source = normalizedDefaultSource(option.source);

  if (isNullDefaultSource(source)) {
    return { kind: "inline", value: source || "~", meaning: "No value" };
  }

  const literal = parseSimpleLiteral(source).value;

  if (typeof literal === "boolean") {
    return { kind: "inline", value: String(literal), meaning: literal ? "On" : "Off" };
  }

  const value = defaultScalarValue(source);

  if (!value) {
    return { kind: "inline", value: JSON.stringify(value), meaning: "Empty text" };
  }

  if (!value.trim()) {
    const spaces = [...value].filter((character) => character === " ").length;
    const tabs = [...value].filter((character) => character === "\t").length;
    const parts = [];

    if (spaces) {
      parts.push(`${spaces} ${spaces === 1 ? "space" : "spaces"}`);
    }

    if (tabs) {
      parts.push(`${tabs} ${tabs === 1 ? "tab" : "tabs"}`);
    }

    const amount = parts.join(" and ");

    return {
      kind: "inline",
      value: JSON.stringify(value),
      meaning: amount ? `Blank: ${amount}` : "Blank"
    };
  }

  const multiline = /\r|\n/.test(value);
  const formatted = isFormattedDefault(value, type);

  if (multiline || formatted || value.length > 96) {
    return {
      kind: "source",
      summary: defaultSourceSummary({ formatted, multiline, type }),
      source: value
    };
  }

  return { kind: "inline", value };
}

function defaultValueWithCopy(content, option, optionLabel) {
  const notice = element("div", "editor-setting-default d-flex align-items-center gap-1 mb-0 mt-2");
  notice.append(content, defaultValueCopyButton(defaultCopyValue(option), optionLabel));
  return notice;
}

function defaultValueCopyButton(value, optionLabel) {
  const copy = element("button", "editor-setting-default-copy border-0 p-0 d-inline-grid flex-shrink-0");
  const icon = element("i", "fa-solid fa-copy");
  const resetLabel = `Copy default value for ${optionLabel}`;
  let resetTimer = 0;
  copy.type = "button";
  copy.title = resetLabel;
  copy.setAttribute("aria-label", resetLabel);
  copy.append(icon);
  copy.addEventListener("click", async () => {
    window.clearTimeout(resetTimer);
    copy.disabled = true;
    const copied = await copyText(value).catch(() => false);
    copy.disabled = false;

    const resultLabel = copied
      ? `Copied default value for ${optionLabel}`
      : `Could not copy default value for ${optionLabel}`;
    copy.classList.toggle("is-copied", copied);
    copy.classList.toggle("is-copy-error", !copied);
    icon.className = copied ? "fa-solid fa-check" : "fa-solid fa-triangle-exclamation";
    copy.title = resultLabel;
    copy.setAttribute("aria-label", resultLabel);

    resetTimer = window.setTimeout(() => {
      copy.classList.remove("is-copied", "is-copy-error");
      icon.className = "fa-solid fa-copy";
      copy.title = resetLabel;
      copy.setAttribute("aria-label", resetLabel);
    }, 1800);
  });
  return copy;
}

function defaultCopyValue(option) {
  const source = normalizedDefaultSource(option.source);

  if (Array.isArray(option.collectionItems)) {
    return source;
  }

  if (isNullDefaultSource(source)) {
    return source || "~";
  }

  return defaultScalarValue(source);
}

function readableDefaultValue(source) {
  return defaultScalarValue(normalizedDefaultSource(source));
}

function defaultScalarValue(source) {
  const block = parseBlockScalar(source);

  if (block) {
    return block.content.replace(/(?:\r\n|\n|\r)+$/, "");
  }

  return String(parseSimpleLiteral(source).value);
}

function isNullDefaultSource(source) {
  return !source || /^(?:~|null)$/i.test(source.trim());
}

function isFormattedDefault(value, type) {
  if (/\{\$\$?[^{}\s]+}|%[A-Za-z_][^%\r\n]*%|(?:hover|click|show_text):\{/.test(value)) {
    return true;
  }

  return unwrapNullable(type)?.typeName === "Message" && /&(?:[0-9a-fk-or]|#[0-9a-f]{6})/i.test(value);
}

function defaultSourceSummary({ formatted, multiline, type }) {
  if (formatted) {
    return multiline ? "multiline formatted text" : "formatted text";
  }

  const current = unwrapNullable(type);

  if (current?.kind === "expression") {
    if (current.language === "condition") {
      return "condition";
    }

    if (current.language === "math") {
      return "formula";
    }

    return "expression";
  }

  return multiline ? "multiline text" : "long text";
}

function normalizedDefaultSource(source) {
  const lines = String(source ?? "")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n");

  while (lines.length && !lines[0].trim()) {
    lines.shift();
  }

  while (lines.length && !lines.at(-1).trim()) {
    lines.pop();
  }

  const indents = lines.filter((line) => line.trim()).map((line) => /^\s*/.exec(line)?.[0].length ?? 0);
  const indentation = indents.length ? Math.min(...indents) : 0;

  return lines.map((line) => line.slice(indentation)).join("\n");
}
