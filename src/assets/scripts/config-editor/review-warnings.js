import { createFileSession, fileSessionHasChanges } from "./file-session.js";
import { messageMacroContext, undefinedMessageMacroWarnings } from "./message-macros.js";
import { relationshipWarnings } from "./workspace-dependencies.js";

const removedSessions = new WeakMap();

export function crossFileWarnings(workspace, session, { languageOptions, configOptions } = {}) {
  const macros = messageMacroContext(workspace, session, languageOptions, configOptions);

  return [
    ...undefinedMessageMacroWarnings(session.document.index, macros),
    ...relationshipWarnings(workspace, session)
  ];
}

export function warningsCausedInUnchangedFiles(workspace, defaults) {
  let original = null;

  return workspace.files.filter((session) => !fileSessionHasChanges(session)).flatMap((session) => {
    const warnings = crossFileWarnings(workspace, session, defaults);

    if (!warnings.length) {
      return [];
    }

    original ??= originalWorkspace(workspace);
    const originalSession = original.files.find((candidate) => candidate.fileName === session.fileName);
    const existing = new Set(crossFileWarnings(original, originalSession, defaults));

    return warnings
      .filter((message) => !existing.has(message))
      .map((message) => ({ fileName: session.fileName, message }));
  });
}

function originalWorkspace(workspace) {
  const files = workspace.files.filter((session) => !session.created).map((session) => ({
    fileName: session.originalFileName,
    document: { index: session.document.originalIndex ?? session.document.index }
  }));
  const kept = new Set(files.map((file) => file.fileName));

  // A new file can take the path of a deleted one
  for (const [path, bytes] of workspace.originalYamlEntries) {
    if (!kept.has(path) && !workspace.preservedEntries.has(path)) {
      files.push(removedSession(path, bytes));
    }
  }

  return { files };
}

function removedSession(path, bytes) {
  if (!removedSessions.has(bytes)) {
    removedSessions.set(bytes, createFileSession(path, bytes));
  }

  return removedSessions.get(bytes);
}
