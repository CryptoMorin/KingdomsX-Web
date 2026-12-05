import process from "node:process";

export function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

export function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
