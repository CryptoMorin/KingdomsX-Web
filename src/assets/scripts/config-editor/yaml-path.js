export const PATH_SEPARATOR = "\u0000";

export function pathKey(path) {
  return path.join(PATH_SEPARATOR);
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function samePath(left = [], right = []) {
  return left.length === right.length && left.every((segment, index) => segment === right[index]);
}

export function hasPathPrefix(path, prefix) {
  return path.length >= prefix.length && prefix.every((segment, index) => path[index] === segment);
}

export function isDescendantPath(path, prefix) {
  return path.length > prefix.length && prefix.every((segment, index) => path[index] === segment);
}

export function directChildren(index, parentPath) {
  return index.entries.filter(
    (entry) => entry.path.length === parentPath.length + 1 && hasPathPrefix(entry.path, parentPath)
  );
}

export function indexFromEntries(entries) {
  return { entries, byPath: new Map(entries.map((entry) => [pathKey(entry.path), entry])) };
}

export function optionPathMarker(path) {
  return JSON.stringify(path);
}

export function findOptionTarget(container, optionPath) {
  const candidates = [...container.querySelectorAll("[data-option-path]")];

  for (let length = optionPath.length; length > 0; length -= 1) {
    const marker = optionPathMarker(optionPath.slice(0, length));
    const target = candidates.find((candidate) => candidate.dataset.optionPath === marker);

    if (target) {
      return target;
    }
  }

  return null;
}
