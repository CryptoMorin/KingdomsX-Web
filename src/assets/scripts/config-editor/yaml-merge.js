import { annotationsFromComments } from "./kingdoms-yaml.js";
import { indexYamlSource, pathKey, scanAnchorTokens } from "./yaml-source.js";

const MAX_EDIT_DISTANCE = 2_000;

// Returns null when the versions cannot be combined safely and one whole file has to win
export function mergeYamlSources(baseText, yoursText, serverText) {
  const base = sourceLines(baseText);
  const versions = {
    base: settingLines(base),
    yours: settingLines(sourceLines(yoursText)),
    server: settingLines(sourceLines(serverText))
  };
  const yours = lineEdits(base, sourceLines(yoursText), versions.base.owners, versions.yours.owners);
  const server = lineEdits(base, sourceLines(serverText), versions.base.owners, versions.server.owners);

  if (!yours || !server) {
    return null;
  }

  // Touching edits are normally independent settings
  // Joining them helps when one side removes a section the other side adds to
  for (const joinTouching of [false, true]) {
    const groups = groupEdits(yours, server, versions, joinTouching);
    const merge = combineGroups(base, groups, versions);

    if (["yours", "server"].every((side) => keepsEveryEdit(merge, side, versions)) && keepsAnchors(merge, yoursText, serverText)) {
      return merge;
    }
  }

  return null;
}

// Unapplied Code text can be invalid YAML and only merges by line
export function mergePendingCode(baseText, codeText, currentText) {
  const base = sourceLines(baseText);
  const code = lineEdits(base, sourceLines(codeText));
  const current = lineEdits(base, sourceLines(currentText));

  if (!code || !current) {
    return { source: codeText, overlapped: !sameSource(baseText, currentText) };
  }

  const kept = [];
  let overlapped = false;

  for (const edit of current) {
    const conflicts = code.filter((other) => editsOverlap(edit, other));

    if (!conflicts.length) {
      kept.push(edit);
      continue;
    }

    if (edit.from === edit.to && conflicts.every((other) => other.from === other.to)) {
      const text = edit.lines.join("\n");

      if (conflicts.some((other) => other.lines.join("\n") === text)) {
        continue;
      }

      const editKeys = insertionLineKeys(edit.lines);
      const duplicateKey = conflicts.some((other) => insertionLineKeys(other.lines).some((key) => editKeys.includes(key)));

      if (duplicateKey) {
        overlapped = true;
      } else {
        kept.push(edit);
      }

      continue;
    }

    const text = edit.lines.join("\n");

    if (!conflicts.some((other) => other.from === edit.from && other.to === edit.to && other.lines.join("\n") === text)) {
      overlapped = true;
    }
  }

  return { source: applyEdits(base, [...code, ...kept]).join("\n"), overlapped };
}

export function sameSource(left, right) {
  return left === right || normalizeNewlines(left) === normalizeNewlines(right);
}

function combineGroups(base, groups, versions) {
  const settled = [];
  const conflicts = [];

  for (const group of groups) {
    if (!group.yours.length || !group.server.length) {
      settled.push(...group.yours, ...group.server);
      continue;
    }

    const paths = [...group.paths.values()].filter(({ key }) =>
      versions.yours.values.get(key) !== versions.server.values.get(key)
      || versions.yours.annotations.get(key) !== versions.server.annotations.get(key)
    );

    if (!paths.length && (!group.overlaps || sameEdits(group.yours, group.server))) {
      settled.push(...group.server);
      continue;
    }

    const yoursLines = conflictLines(group.yours, paths, versions.yours);
    const serverLines = conflictLines(group.server, paths, versions.server);
    const onlyAnnotationsDiffer = yoursLines === serverLines;

    conflicts.push({
      edits: { yours: group.yours, server: group.server },
      touched: new Set(group.paths.keys()),
      paths: paths.map(({ path }) => path),
      yours: onlyAnnotationsDiffer ? group.yours.flatMap((edit) => edit.lines).join("\n").trim() : yoursLines,
      server: onlyAnnotationsDiffer ? group.server.flatMap((edit) => edit.lines).join("\n").trim() : serverLines
    });
  }

  return {
    conflicts,
    resolve(choices) {
      const chosen = conflicts.flatMap((conflict, index) => conflict.edits[choices[index]]);

      return applyEdits(base, [...settled, ...chosen]).join("\n");
    }
  };
}

function conflictLines(edits, paths, version) {
  if (paths.length) {
    return paths.map(({ key }) => version.values.get(key)).filter((value) => value !== undefined).join("\n");
  }

  return edits.flatMap((edit) => edit.lines).join("\n").trim();
}

// Lines can combine cleanly and still leave a duplicate key or a setting in the wrong section
function keepsEveryEdit(merge, side, versions) {
  const { base, yours, server } = versions;
  const merged = settingLines(sourceLines(merge.resolve(merge.conflicts.map(() => side))));
  const undecided = new Set(merge.conflicts.flatMap((conflict) => [...conflict.touched]));
  const keys = new Set([
    ...merged.values.keys(),
    ...base.values.keys(),
    ...yours.values.keys(),
    ...server.values.keys(),
    ...merged.annotations.keys(),
    ...base.annotations.keys(),
    ...yours.annotations.keys(),
    ...server.annotations.keys()
  ]);

  for (const key of keys) {
    const allowedConflict = undecided.has(key)
      && ((settingChanged(versions, "yours", key) && settingChanged(versions, "server", key))
        || hasChangedAncestor(key, versions, merged)
        || hasChangedDescendant(key, versions, merged));

    for (const field of ["values", "annotations"]) {
      const value = merged[field].get(key);
      const yoursValue = yours[field].get(key);
      const serverValue = server[field].get(key);
      const expected = yoursValue === base[field].get(key) ? serverValue : yoursValue;

      if (allowedConflict ? value !== yoursValue && value !== serverValue : value !== expected) {
        return false;
      }
    }
  }

  return true;
}

function settingChanged(versions, side, key) {
  return versions[side].values.get(key) !== versions.base.values.get(key)
    || versions[side].annotations.get(key) !== versions.base.annotations.get(key);
}

function hasChangedAncestor(key, versions, merged) {
  const path = pathForKey(key, versions, merged);

  if (!path) {
    return false;
  }

  for (let depth = 1; depth < path.length; depth += 1) {
    const ancestor = pathKey(path.slice(0, depth));

    if (settingChanged(versions, "yours", ancestor) || settingChanged(versions, "server", ancestor)) {
      return true;
    }
  }

  return false;
}

function hasChangedDescendant(key, versions, merged) {
  const path = pathForKey(key, versions, merged);

  if (!path) {
    return false;
  }

  const allPaths = new Map([
    ...versions.base.paths,
    ...versions.yours.paths,
    ...versions.server.paths,
    ...merged.paths
  ]);

  for (const [candidateKey, candidatePath] of allPaths) {
    if (candidatePath.length <= path.length || !path.every((segment, index) => candidatePath[index] === segment)) {
      continue;
    }

    if (settingChanged(versions, "yours", candidateKey) || settingChanged(versions, "server", candidateKey)) {
      return true;
    }
  }

  return false;
}

function pathForKey(key, versions, merged) {
  return versions.base.paths.get(key)
    ?? versions.yours.paths.get(key)
    ?? versions.server.paths.get(key)
    ?? merged.paths.get(key);
}

// One side can rename or remove an anchor that the other side starts to use
function keepsAnchors(merge, yoursText, serverText) {
  if (!scanAnchorTokens(yoursText).length && !scanAnchorTokens(serverText).length) {
    return true;
  }

  const known = new Set([...anchorProblems(yoursText), ...anchorProblems(serverText)]);
  const anchored = merge.conflicts.filter(({ edits }) =>
    [...edits.yours, ...edits.server].some((edit) => edit.lines.some((line) => /[&*]/.test(line)))
  );
  const sides = [["yours", "server"], ["server", "yours"]];
  const outcomes = sides.flatMap(([side, other]) => [
    merge.conflicts.map(() => side),
    ...anchored.map((changed) => merge.conflicts.map((conflict) => conflict === changed ? other : side))
  ]);

  return outcomes.every((choices) => anchorProblems(merge.resolve(choices)).every((problem) => known.has(problem)));
}

function anchorProblems(text) {
  const defined = new Set();
  const problems = [];

  for (const { kind, name } of scanAnchorTokens(text)) {
    if (kind === "alias" && !defined.has(name)) {
      problems.push(`missing ${name}`);
    } else if (kind === "anchor" && defined.has(name)) {
      problems.push(`repeated ${name}`);
    } else if (kind === "anchor") {
      defined.add(name);
    }
  }

  return problems;
}

function groupEdits(yours, server, versions, joinTouching) {
  const edits = [
    ...yours.map((edit) => ({ ...edit, side: "yours", paths: touchedPaths(edit, versions.base, versions.yours) })),
    ...server.map((edit) => ({ ...edit, side: "server", paths: touchedPaths(edit, versions.base, versions.server) }))
  ];
  const groupOf = new Map(edits.map((edit) => [edit, { edits: [edit], overlaps: false }]));

  function join(left, right, overlaps) {
    const target = groupOf.get(left);
    const source = groupOf.get(right);
    target.overlaps ||= overlaps || source.overlaps;

    if (target === source) {
      return;
    }

    for (const edit of source.edits) {
      target.edits.push(edit);
      groupOf.set(edit, target);
    }
  }

  const byPosition = [...edits].sort((left, right) => left.from - right.from || left.to - right.to);
  const active = { yours: null, server: null };

  for (const edit of byPosition) {
    const other = active[edit.side === "yours" ? "server" : "yours"];

    const separateInsertions = !joinTouching
      && other
      && other.from === other.to
      && edit.from === edit.to
      && other.from === edit.from
      && other.paths.size > 0
      && edit.paths.size > 0;

    if (other && ((editsOverlap(other, edit) && !separateInsertions) || (joinTouching && other.to >= edit.from))) {
      join(other, edit, true);
    }

    active[edit.side] = edit;
  }

  // Both sides can change the same setting on different lines
  const firstEdit = new Map();

  for (const edit of edits) {
    for (const key of edit.paths.keys()) {
      if (!settingChanged(versions, "yours", key) || !settingChanged(versions, "server", key)) {
        continue;
      }

      if (firstEdit.has(key)) {
        join(firstEdit.get(key), edit, false);
      } else {
        firstEdit.set(key, edit);
      }
    }
  }

  return [...new Set(groupOf.values())]
    .map((group) => ({
      overlaps: group.overlaps,
      paths: new Map(group.edits.flatMap((edit) => [...edit.paths])),
      yours: group.edits.filter((edit) => edit.side === "yours").sort(byStart),
      server: group.edits.filter((edit) => edit.side === "server").sort(byStart)
    }))
    .sort((left, right) => firstLine(left) - firstLine(right));
}

function byStart(left, right) {
  return left.from - right.from;
}

function firstLine(group) {
  return Math.min(...[...group.yours, ...group.server].map((edit) => edit.from));
}

function touchedPaths(edit, base, own) {
  const paths = new Map();

  for (const owner of [...base.owners.slice(edit.from, edit.to), ...own.owners.slice(edit.ownFrom, edit.ownTo)]) {
    if (owner) {
      paths.set(owner.key, owner);
    }
  }

  return paths;
}

function editsOverlap(left, right) {
  if (left.from === left.to && right.from === right.to) {
    return left.from === right.from;
  }

  return left.from < right.to && right.from < left.to;
}

function sameEdits(left, right) {
  return left.length === right.length && left.every((edit, index) =>
    edit.from === right[index].from
    && edit.to === right[index].to
    && edit.lines.join("\n") === right[index].lines.join("\n")
  );
}

function applyEdits(base, edits) {
  let lines = [];
  let position = 0;

  // An insertion starts on the same line as an edit of the line after it and has to come first
  // Deeper insertions stay ahead of shallower ones so child keys remain in their section
  const ordered = [...edits].sort((left, right) =>
    left.from - right.from
    || left.to - right.to
    || (left.from === left.to ? insertionIndent(right) - insertionIndent(left) : 0)
  );

  for (const edit of ordered) {
    lines = lines.concat(base.slice(position, edit.from), edit.lines);
    position = edit.to;
  }

  return lines.concat(base.slice(position));
}

function insertionIndent(edit) {
  const line = edit.lines.find((candidate) => candidate.trim() && !candidate.trimStart().startsWith("#")) ?? edit.lines[0] ?? "";

  return line.length - line.trimStart().length;
}

function insertionLineKeys(lines) {
  return lines.flatMap((line) => {
    const match = /^(\s*[^#:\s][^:]*)(?=:)/.exec(line);

    return match ? [match[1]] : [];
  });
}

// Comments and blank lines have no owner unless they annotate the next setting
function settingLines(lines) {
  const text = lines.join("\n");
  const entries = new Map(indexYamlSource(text).entries.map((entry) => [entry.line - 1, entry]));
  const owners = [];
  const lineStarts = [];
  const values = new Map();
  const annotations = new Map();
  const paths = new Map();
  const parents = [];
  let block = null;
  let offset = 0;

  for (const [index, line] of lines.entries()) {
    lineStarts.push(offset);
    const entry = entries.get(index);
    let owner = null;

    if (entry) {
      while (parents.length && parents.at(-1).indent >= entry.indent) {
        parents.pop();
      }

      owner = { key: pathKey(entry.path), path: entry.path, indent: entry.indent, valueTo: entry.valueTo };
      parents.push(owner);
      paths.set(owner.key, entry.path);
      block = entry.container ? null : owner;

      if (entry.annotations?.length) {
        annotations.set(owner.key, entry.annotations.map((item) => item.id).sort().join(","));

        for (let commentIndex = index - 1; commentIndex >= 0 && lineStarts[commentIndex] >= entry.commentFrom; commentIndex -= 1) {
          const commentLine = lines[commentIndex].trimStart();

          if (!owners[commentIndex]
            && commentLine.startsWith("#")
            && annotationsFromComments([commentLine.replace(/^#\s*/, "")]).length > 0) {
            owners[commentIndex] = owner;
          }
        }
      }
    } else if (block && offset < block.valueTo) {
      owner = block;
    } else if (line.trim() && !line.trimStart().startsWith("#")) {
      const indent = line.length - line.trimStart().length;
      const nested = line.trimStart().startsWith("-") ? indent + 1 : indent;
      owner = parents.findLast((parent) => parent.indent < nested) ?? null;
    }

    if (owner) {
      const value = line.slice(Math.min(owner.indent, line.length - line.trimStart().length)).trimEnd();
      values.set(owner.key, values.has(owner.key) ? `${values.get(owner.key)}\n${value}` : value);
    }

    owners.push(owner);
    offset += line.length + 1;
  }

  return { owners, values, annotations, paths };
}

// Myers line diff
function lineEdits(base, own, baseOwners = null, ownOwners = null) {
  let start = 0;
  let baseEnd = base.length;
  let ownEnd = own.length;

  while (start < baseEnd && start < ownEnd && base[start] === own[start]) {
    start += 1;
  }

  while (baseEnd > start && ownEnd > start && base[baseEnd - 1] === own[ownEnd - 1]) {
    baseEnd -= 1;
    ownEnd -= 1;
  }

  const matches = matchingLines(base.slice(start, baseEnd), own.slice(start, ownEnd));

  if (!matches) {
    return null;
  }

  const edits = [];
  let from = start;
  let ownFrom = start;

  for (const [baseLine, ownLine] of [...matches.map((pair) => pair.map((line) => line + start)), [baseEnd, ownEnd]]) {
    if (baseLine > from || ownLine > ownFrom) {
      const edit = { from, to: baseLine, ownFrom, ownTo: ownLine, lines: own.slice(ownFrom, ownLine) };
      edits.push(...splitEditByOwners(edit, baseOwners, ownOwners, own));
    }

    from = baseLine + 1;
    ownFrom = ownLine + 1;
  }

  return edits;
}

function splitEditByOwners(edit, baseOwners, ownOwners, ownLines) {
  if (!baseOwners || !ownOwners || edit.from >= edit.to || edit.ownFrom >= edit.ownTo) {
    return splitEdit(edit);
  }

  const baseRuns = ownerRuns(baseOwners, edit.from, edit.to);
  const ownRuns = ownerRuns(ownOwners, edit.ownFrom, edit.ownTo);

  if (!baseRuns || !ownRuns) {
    return splitEdit(edit);
  }

  const ownIndexByKey = new Map(ownRuns.map((run, index) => [run.key, index]));
  const matched = [];
  let lastOwnIndex = -1;

  for (const [baseIndex, run] of baseRuns.entries()) {
    if (!ownIndexByKey.has(run.key)) {
      continue;
    }

    const ownIndex = ownIndexByKey.get(run.key);

    if (ownIndex <= lastOwnIndex) {
      return splitEdit(edit);
    }

    matched.push([baseIndex, ownIndex]);
    lastOwnIndex = ownIndex;
  }

  if (!matched.length) {
    return splitEdit(edit);
  }

  const edits = [];
  let baseGapStart = 0;
  let ownGapStart = 0;

  for (const [baseIndex, ownIndex] of [...matched, [baseRuns.length, ownRuns.length]]) {
    if (baseGapStart < baseIndex || ownGapStart < ownIndex) {
      const from = baseGapStart < baseIndex
        ? baseRuns[baseGapStart].from
        : baseIndex < baseRuns.length ? baseRuns[baseIndex].from : edit.to;
      const to = baseGapStart < baseIndex ? baseRuns[baseIndex - 1].to : from;
      const ownFrom = ownGapStart < ownIndex
        ? ownRuns[ownGapStart].from
        : ownIndex < ownRuns.length ? ownRuns[ownIndex].from : edit.ownTo;
      const ownTo = ownGapStart < ownIndex ? ownRuns[ownIndex - 1].to : ownFrom;
      edits.push({ from, to, ownFrom, ownTo, lines: ownLines.slice(ownFrom, ownTo) });
    }

    if (baseIndex < baseRuns.length) {
      const baseRun = baseRuns[baseIndex];
      const ownRun = ownRuns[ownIndex];
      edits.push({
        from: baseRun.from,
        to: baseRun.to,
        ownFrom: ownRun.from,
        ownTo: ownRun.to,
        lines: ownLines.slice(ownRun.from, ownRun.to)
      });
    }

    baseGapStart = baseIndex + 1;
    ownGapStart = ownIndex + 1;
  }

  return edits;
}

function ownerRuns(owners, from, to) {
  const runs = [];
  const seen = new Set();

  for (let index = from; index < to; index += 1) {
    const owner = owners[index];

    if (!owner) {
      return null;
    }

    if (runs.at(-1)?.key === owner.key) {
      runs.at(-1).to = index + 1;
      continue;
    }

    if (seen.has(owner.key)) {
      return null;
    }

    seen.add(owner.key);
    runs.push({ key: owner.key, from: index, to: index + 1 });
  }

  return runs;
}

// Neighbouring settings stay separate decisions
function splitEdit(edit) {
  if (edit.lines.length < 2 || edit.lines.length !== edit.to - edit.from) {
    return [edit];
  }

  return edit.lines.map((line, index) => ({
    from: edit.from + index,
    to: edit.from + index + 1,
    ownFrom: edit.ownFrom + index,
    ownTo: edit.ownFrom + index + 1,
    lines: [line]
  }));
}

function matchingLines(left, right) {
  const limit = Math.min(left.length + right.length, MAX_EDIT_DISTANCE);
  const size = limit + 1;
  const furthest = new Int32Array(size * 2 + 1);
  const history = [];

  for (let distance = 0; distance <= limit; distance += 1) {
    history.push(furthest.slice(size - distance - 1, size + distance + 2));

    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      const down = diagonal === -distance
        || (diagonal !== distance && furthest[size + diagonal - 1] < furthest[size + diagonal + 1]);
      let x = down ? furthest[size + diagonal + 1] : furthest[size + diagonal - 1] + 1;

      while (x < left.length && x - diagonal < right.length && left[x] === right[x - diagonal]) {
        x += 1;
      }

      furthest[size + diagonal] = x;

      if (x >= left.length && x - diagonal >= right.length) {
        return backtrackMatches(history, left.length, right.length);
      }
    }
  }

  return null;
}

function backtrackMatches(history, leftLength, rightLength) {
  const matches = [];
  let x = leftLength;
  let y = rightLength;

  for (let distance = history.length - 1; distance >= 0; distance -= 1) {
    const reached = (diagonal) => history[distance][diagonal + distance + 1];
    const diagonal = x - y;
    const down = diagonal === -distance || (diagonal !== distance && reached(diagonal - 1) < reached(diagonal + 1));
    const previousDiagonal = down ? diagonal + 1 : diagonal - 1;
    const previousX = distance ? reached(previousDiagonal) : 0;
    const previousY = distance ? previousX - previousDiagonal : 0;

    while (x > previousX && y > previousY) {
      x -= 1;
      y -= 1;
      matches.push([x, y]);
    }

    x = previousX;
    y = previousY;
  }

  return matches.reverse();
}

function sourceLines(text) {
  return normalizeNewlines(text).split("\n");
}

function normalizeNewlines(text) {
  return String(text ?? "").replace(/\r\n|\r/g, "\n");
}
