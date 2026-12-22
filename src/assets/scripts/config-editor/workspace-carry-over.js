import { createFileSession } from "./file-session.js";
import { isKingdomsManagedFile } from "./kingdoms-managed-files.js";
import {
  addWorkspaceSchematic,
  createWorkspaceFile,
  equalBytes,
  extractWorkspaceArchive,
  RECOVERY_MANIFEST,
  removeWorkspaceFile,
  removeWorkspaceSchematic,
  replaceWorkspaceSchematic,
  sameFilePath,
  schematicLevelForPath,
  workspaceDownloadArtifact,
  workspaceOutpostPageEditable,
  workspaceSchematicEditable,
  workspaceSchematicFiles
} from "./workspace-session.js";
import { mergePendingCode, mergeYamlSources, sameSource } from "./yaml-merge.js";
import { replaceDocumentSource } from "./yaml-source.js";

const UTF8 = new TextDecoder("utf-8");
const YAML_FILE = /\.ya?ml$/i;
const SCHEMATIC_PATH = /^((?:.+\/)?schematics\/(?:structures|turrets)\/[^/]+)\/([1-9]\d*)\.(?:schematic|schem)$/i;
const LINE_ENDINGS = { crlf: "\r\n", cr: "\r" };

// Reads the archive from workspaceRecoveryArtifact
export async function readUnsavedWork(bytes) {
  const work = { files: new Map(), baseline: new Map(), pendingCode: null };
  let manifest = null;

  for (const { path: entryPath, bytes: content } of await extractWorkspaceArchive(bytes, { recovery: true })) {
    if (entryPath === RECOVERY_MANIFEST) {
      manifest = JSON.parse(UTF8.decode(content));
      continue;
    }

    const [folder, ...rest] = entryPath.split("/");
    const path = rest.join("/");

    if (folder === "pending-code") {
      work.pendingCode = { fileName: path.replace(/\.txt$/, ""), source: UTF8.decode(content) };
    } else if (folder === "configs" || folder === "baseline") {
      const files = folder === "configs" ? work.files : work.baseline;
      files.set(fileKey(path), { path, bytes: content });
    }
  }

  if (manifest?.version !== 1 || !Array.isArray(manifest.added)) {
    throw new Error("This ZIP is not a backup from this editor version.");
  }

  // Backups only include a baseline copy of files that changed
  const added = new Set(manifest.added.map(fileKey));

  for (const [key, file] of work.files) {
    if (!work.baseline.has(key) && !added.has(key)) {
      work.baseline.set(key, file);
    }
  }

  return work;
}

// Every conflict needs its choice set to "yours" or "server" before the plan is applied
export function planCarryOver(workspace, work) {
  const plan = { changes: [], conflicts: [], skipped: [], pendingCode: null, unfamiliar: false };
  const keys = new Set([...work.files.keys(), ...work.baseline.keys()]);
  const sessions = new Map(workspace.files.map((session) => [fileKey(session.fileName), session]));
  const schematics = new Map(workspaceSchematicFiles(workspace).map((entry) => [fileKey(entry.path), entry]));
  let shared = 0;
  let matching = 0;

  for (const key of [...keys].sort((left, right) => left.localeCompare(right, "en-US", { numeric: true }))) {
    const yours = work.files.get(key);
    const base = work.baseline.get(key);
    const path = (yours ?? base).path;

    if (YAML_FILE.test(path) && !isKingdomsManagedFile(path)) {
      const session = sessions.get(key);

      if (base && session) {
        shared += 1;
        matching += Number(sameSource(UTF8.decode(base.bytes), session.document.currentText));
      }

      planConfig(plan, workspace, { path, yours, base, session });
    } else if (SCHEMATIC_PATH.test(path)) {
      planSchematic(plan, workspace, { path, yours, base, server: schematics.get(key) });
    }
  }

  keepLastPages(plan, workspace);
  keepValidSchematicLevels(plan, workspace);
  plan.unfamiliar = matching * 2 < shared;
  plan.pendingCode = planPendingCode(plan, work, sessions);
  return plan;
}

export function carryOverPlanIsEmpty(plan) {
  return !plan.changes.length && !plan.pendingCode;
}

export function carryOverFileNames(plan) {
  return [...new Set([...plan.changes.map((change) => change.path), ...(plan.pendingCode ? [plan.pendingCode.fileName] : [])])];
}

export function filesWithUnsavedWork(workspace, plan) {
  const sources = new Map(plan.changes.filter((change) => change.kind === "update").map((change) => [change.path, change.text]));

  return workspace.files.map((session) => sources.has(session.fileName)
    ? createFileSession(session.fileName, new TextEncoder().encode(sources.get(session.fileName)))
    : session);
}

// Works on a copy because a failure must not leave the open workspace half changed
export async function applyCarryOver(workspace, plan) {
  const next = {
    ...workspace,
    files: [...workspace.files],
    archiveEntries: workspace.archiveEntries.map((entry) => ({ ...entry })),
    changedSupportFiles: new Set(workspace.changedSupportFiles),
    removedSupportFiles: new Set(workspace.removedSupportFiles),
    removedFiles: new Map(workspace.removedFiles)
  };
  const chosen = plan.changes.filter((change) => !change.conflicts.some((conflict) => conflict.wholeFile && conflict.choice === "server"));

  // A page folder can never be empty in between
  for (const change of chosen.filter((candidate) => candidate.kind === "create")) {
    createWorkspaceFile(next, change.path, change.file.bytes);
  }

  for (const change of chosen.filter((candidate) => candidate.kind === "update")) {
    replaceSessionSource(next, change);
  }

  for (const change of chosen.filter((candidate) => candidate.kind === "remove")) {
    removeWorkspaceFile(next, change.path);
  }

  await applySchematics(next, chosen);

  if (next.files.some((session) => session.fileName === workspace.activePath)) {
    next.activePath = workspace.activePath;
  }

  // Fails now instead of at the next save
  await workspaceDownloadArtifact(next);
  return next;
}

export function rebasePendingCode(pendingCode, workspace) {
  const session = workspace.files.find((candidate) => fileKey(candidate.fileName) === fileKey(pendingCode.fileName));

  return session && {
    session,
    ...mergePendingCode(pendingCode.base, pendingCode.source, session.document.currentText)
  };
}

function planConfig(plan, workspace, { path, yours, base, session }) {
  const yoursText = yours && UTF8.decode(yours.bytes);
  const baseText = base && UTF8.decode(base.bytes);
  const serverText = session?.document.currentText;

  if (yours && base && sameSource(yoursText, baseText)) {
    return;
  }

  if (!yours && !session) {
    return;
  }

  if (yours && session) {
    if (sameSource(yoursText, serverText)) {
      return;
    }

    if (!session.document.editable) {
      plan.skipped.push(path);
      return;
    }

    const change = { kind: "update", path: session.fileName, text: yoursText, merge: null, conflicts: [] };

    if (!base || serverText !== baseText) {
      change.merge = base ? mergeYamlSources(baseText, yoursText, serverText) : null;

      // The current file already has every change
      if (change.merge && !change.merge.conflicts.length && sameSource(change.merge.resolve([]), serverText)) {
        return;
      }

      change.conflicts = change.merge
        ? change.merge.conflicts.map((conflict) => ({ ...conflict, path: change.path, choice: null }))
        : [wholeFileConflict(change.path, "The file with your changes", "The current file")];
    }

    addChange(plan, change);
    return;
  }

  if (!workspaceOutpostPageEditable(workspace, path)) {
    plan.skipped.push(path);
    return;
  }

  if (yours) {
    addChange(plan, {
      kind: "create",
      path,
      file: yours,
      conflicts: base ? [wholeFileConflict(path, "Keep the file with your changes", "Leave it removed")] : []
    });
    return;
  }

  addChange(plan, {
    kind: "remove",
    path: session.fileName,
    conflicts: sameSource(serverText, baseText)
      ? []
      : [wholeFileConflict(session.fileName, "Remove the file", "Keep the file with its changes")]
  });
}

// Both sides can remove different pages of one folder and leave none
function keepLastPages(plan, workspace) {
  const folderOf = (path) => path.slice(0, path.lastIndexOf("/") + 1).toLocaleLowerCase("en-US");

  for (const folder of new Set(plan.changes.filter((change) => change.kind === "remove").map((change) => folderOf(change.path)))) {
    const inFolder = (change) => folderOf(change.path) === folder;
    const removals = plan.changes.filter((change) => change.kind === "remove" && inFolder(change));
    const openPages = workspace.files.filter((session) => workspaceOutpostPageEditable(workspace, session.fileName) && folderOf(session.fileName) === folder).length;

    if (openPages > removals.length || plan.changes.some((change) => change.kind === "create" && !change.conflicts.length && inFolder(change))) {
      continue;
    }

    plan.changes = plan.changes.filter((change) => !removals.includes(change));
    plan.conflicts = plan.changes.flatMap((change) => change.conflicts);
    plan.skipped.push(...removals.map(({ path }) => path));
  }
}

// Level 1 cannot be removed while a higher level stays or gets added in the same folder
// Higher levels cannot be added when level 1 is missing or removed in the same folder
function keepValidSchematicLevels(plan, workspace) {
  const inFolder = (path, folder) => schematicFolder(path).toLocaleLowerCase("en-US") === folder;
  const levelOneRemovals = plan.changes.filter((change) =>
    change.kind === "remove-schematic" && schematicLevelForPath(change.path) === 1
  );

  for (const removal of levelOneRemovals) {
    const folder = schematicFolder(removal.path).toLocaleLowerCase("en-US");
    const removedHigher = new Set(
      plan.changes
        .filter((change) =>
          change.kind === "remove-schematic"
          && !change.conflicts.length
          && inFolder(change.path, folder)
          && schematicLevelForPath(change.path) > 1
        )
        .map((change) => fileKey(change.path))
    );
    const hasOpenHigher = workspaceSchematicFiles(workspace).some((entry) =>
      inFolder(entry.path, folder)
      && schematicLevelForPath(entry.path) > 1
      && !removedHigher.has(fileKey(entry.path))
    );
    const addsHigher = plan.changes.some((change) =>
      change.kind === "add-schematic"
      && inFolder(change.path, folder)
      && schematicLevelForPath(change.path) > 1
    );

    if (!hasOpenHigher && !addsHigher) {
      continue;
    }

    plan.changes = plan.changes.filter((change) => change !== removal);
    plan.conflicts = plan.changes.flatMap((entry) => entry.conflicts);
    plan.skipped.push(removal.path);
  }

  const higherAdditions = plan.changes.filter((change) =>
    change.kind === "add-schematic" && schematicLevelForPath(change.path) > 1
  );

  for (const addition of higherAdditions) {
    const folder = schematicFolder(addition.path).toLocaleLowerCase("en-US");
    const removedLevelOne = plan.changes.some((change) =>
      change.kind === "remove-schematic"
      && !change.conflicts.length
      && inFolder(change.path, folder)
      && schematicLevelForPath(change.path) === 1
    );
    const hasOpenLevelOne = !removedLevelOne && workspaceSchematicFiles(workspace).some((entry) =>
      inFolder(entry.path, folder) && schematicLevelForPath(entry.path) === 1
    );
    const addsLevelOne = plan.changes.some((change) =>
      change.kind === "add-schematic"
      && !change.conflicts.length
      && inFolder(change.path, folder)
      && schematicLevelForPath(change.path) === 1
    );

    if (hasOpenLevelOne || addsLevelOne) {
      continue;
    }

    plan.changes = plan.changes.filter((change) => change !== addition);
    plan.conflicts = plan.changes.flatMap((entry) => entry.conflicts);
    plan.skipped.push(addition.path);
  }
}

function planSchematic(plan, workspace, { path, yours, base, server }) {
  if (sameSchematic(yours, base) || sameSchematic(yours, server)) {
    return;
  }

  if (!workspaceSchematicEditable(workspace, path)) {
    plan.skipped.push(path);
    return;
  }

  const kind = !yours ? "remove-schematic" : server ? "replace-schematic" : "add-schematic";
  addChange(plan, {
    kind,
    path: server?.path ?? path,
    file: yours,
    conflicts: sameSchematic(server, base)
      ? []
      : [wholeFileConflict(path, yours ? "Use your schematic" : "Remove the schematic", server ? "Keep the current schematic" : "Leave it removed")]
  });
}

function planPendingCode(plan, work, sessions) {
  if (!work.pendingCode) {
    return null;
  }

  const { fileName, source } = work.pendingCode;
  const key = fileKey(fileName);

  if (!sessions.get(key)?.document.editable && !plan.changes.some((change) => change.kind === "create" && fileKey(change.path) === key)) {
    plan.skipped.push(fileName);
    return null;
  }

  return { fileName, source, base: UTF8.decode(work.files.get(key)?.bytes) };
}

function addChange(plan, change) {
  plan.changes.push(change);
  plan.conflicts.push(...change.conflicts);
}

function wholeFileConflict(path, yours, server) {
  return { path, paths: [], yours, server, wholeFile: true, choice: null };
}

function replaceSessionSource(workspace, change) {
  const index = workspace.files.findIndex((session) => session.fileName === change.path);
  const open = workspace.files[index];
  const lineEnding = LINE_ENDINGS[open.document.lineEndings];
  const merged = change.merge?.resolve(change.conflicts.map((conflict) => conflict.choice));
  const text = merged === undefined ? change.text : lineEnding ? merged.replaceAll("\n", lineEnding) : merged;

  const session = {
    ...open,
    exported: false,
    document: createFileSession(open.fileName, open.document.originalBytes).document
  };

  try {
    replaceDocumentSource(session.document, text);
  } catch (error) {
    throw new Error(`${change.path} could not be combined with the current file. ${error.message}`);
  }

  workspace.files[index] = session;
}

// Later levels are only valid while level 1 exists
async function applySchematics(workspace, changes) {
  const ofKind = (kind, direction) => changes
    .filter((change) => change.kind === kind)
    .sort((left, right) => direction * (schematicLevelForPath(left.path) - schematicLevelForPath(right.path)));

  for (const change of ofKind("remove-schematic", -1)) {
    removeWorkspaceSchematic(workspace, change.path);
  }

  for (const change of ofKind("replace-schematic", 1)) {
    await replaceWorkspaceSchematic(workspace, change.path, schematicFile(change), { updateExtension: true });
  }

  for (const change of ofKind("add-schematic", 1)) {
    await addWorkspaceSchematic(workspace, schematicFolder(change.path), schematicLevelForPath(change.path), schematicFile(change));
  }
}

function schematicFile(change) {
  return new File([change.file.bytes], change.file.path.split("/").at(-1));
}

function schematicFolder(path) {
  return SCHEMATIC_PATH.exec(path)[1];
}

function sameSchematic(left, right) {
  if (!left || !right) {
    return !left && !right;
  }

  return sameFilePath(left.path, right.path) && equalBytes(left.bytes, right.bytes);
}

// A level can switch between .schematic and .schem
function fileKey(path) {
  return path.replace(SCHEMATIC_PATH, "$1/$2").toLocaleLowerCase("en-US");
}
