import { element } from "./dom.js";
import { parseBlockScalar } from "./kingdoms-yaml.js";
import { hasMessageFormatting, messagePreviewElement } from "./message-preview.js";
import { parseSimpleLiteral } from "./yaml-source.js";

export function readSettingValue(source) {
  const block = parseBlockScalar(source);
  const trimmed = source.trim();

  if (!block && /[\r\n]/.test(source.trimEnd())) {
    return { text: source, message: "" };
  }

  const literal = parseSimpleLiteral(trimmed);
  const value = block?.content.trimEnd() ?? (literal.quote ? literal.value : trimmed);
  // These start an anchor, alias, tag, list or map instead of plain text
  const isText = block || literal.quote || !/^[&*![{]/.test(trimmed);

  return { text: value || "an empty value", message: isText && hasMessageFormatting(value) ? value : "" };
}

export function settingValueElements({ text, message }, macros) {
  const code = element("code", "editor-compared-value d-block overflow-auto text-break mt-2", text);

  if (!message) {
    return [code];
  }

  // Two messages can look the same and still differ in a hover text or command
  const preview = messagePreviewElement(message, { macros, showHeading: false, showDetails: false, interactive: false });
  preview.classList.add("mt-2");
  code.classList.add("small");
  return [preview, code];
}
