import { Dropdown } from "bootstrap";
import { buildFormStructure, findSectionOwner, orderedOwnerContent, sectionKeyForPath, GENERAL_SECTION } from "./settings-form.js";
import {
  acceptRemoteWorkspaceSave,
  addWorkspaceSchematic,
  createWorkspaceFile,
  downloadOriginalWorkspace,
  downloadWorkspace,
  downloadWorkspaceRecovery,
  exampleWorkspace,
  openWorkspaceArtifact,
  openWorkspaceSelection,
  removeWorkspaceSchematic,
  replaceWorkspaceSchematic,
  removeWorkspaceFile,
  renameWorkspaceFile,
  workspaceChangeSummary,
  workspaceDownloadArtifact,
  workspaceFileChanges,
  workspaceHasUnexportedChanges,
  workspaceOutpostPageEditable,
  workspaceSchematicEditable,
  workspaceRecoveryArtifact,
  workspaceSchematicFiles
} from "./workspace-session.js";
import { formatDate } from "../site-date.js";
import {
  forgetRemoteEditorLink,
  isRemoteEditorFragment,
  parseRemoteEditorFragment,
  takeRemoteEditorLink
} from "./remote-editor-link.js";
import {
  announceDraftTaken,
  createRemoteDraftRecovery,
  hasWaitingUnsavedWork,
  onDraftTaken,
  UNSAVED_WORK_RETENTION_HOURS
} from "./remote-draft-recovery.js";
import {
  applyCarryOver,
  carryOverFileNames,
  carryOverPlanIsEmpty,
  filesWithUnsavedWork,
  planCarryOver,
  readUnsavedWork,
  rebasePendingCode
} from "./workspace-carry-over.js";
import { chooseCarryOverSides } from "./carry-over-conflicts.js";
import { RemoteApplyTimeoutError, RemoteEditorSession } from "./remote-editor-session.js";
import { confirmEditorAction } from "./editor-confirmation.js";
import { initialValueForType, renderOptionField } from "./setting-controls.js";
import {
  availableGuiSlots,
  buildGuiPreview,
  guiPositionBounds
} from "./gui-preview.js";
import { observedMessageReferences } from "./message-preview.js";
import { lorePreviewText } from "./lore-value.js";
import { createSchematicPreview } from "./schematic-preview.js";
import {
  configuredBuildingMaxLevel,
  schematicFolderForBuilding,
  schematicSelectionForBuilding,
  schematicPreviewsEnabled
} from "./schematic-catalog.js";
import { createCommandPaletteController } from "./command-palette.js";
import {
  availableRankScopes,
  createRanksMatrixController,
  toggleRankPermission
} from "./ranks-matrix.js";
import {
  buildBuildingScalingModel,
  createBuildingScalingController
} from "./building-scaling.js";
import { createGuiStudioController } from "./gui-studio.js";
import { canMaterializeEffectiveEntry, effectiveIndexForSession } from "./inherited-settings.js";
import {
  defaultOptionsForResource,
  defaultOptionForFile,
  defaultOptionForDisplay,
  defaultOptionsForDisplay,
  GuidanceLoadError,
  schemaForFile,
  templateProfileForKey
} from "./schema-registry.js";
import {
  addonOwnershipForConfig,
  addonOwnershipForSchematic,
  sharedAddonOwnership
} from "./addon-ownership.js";
import { displayHelpText, labelForKey, labelForSection } from "./schema-options.js";
import {
  configureMappingKeyInput,
  createMappingKeyControl,
  mappingKeyHelp,
  mappingKeyLabel
} from "./mapping-key-control.js";
import { mappingCreationSpec } from "./mapping-creation.js";
import { directChildren, findOptionTarget, optionPathMarker, samePath } from "./yaml-path.js";
import { actionButton as button, element, nextControlId, selectOption } from "./dom.js";
import {
  createEditorContentNavigation,
  createEditorContentTransition
} from "./editor-content-transition.js";
import { afterFieldInput, hasUncommittedInput, keepFocus, trackFieldInput } from "./editor-focus.js";
import { createStickyGroupHeaders } from "./sticky-group-headers.js";
import { expressionProblem, parseAnchorName, parseAnchoredValue, parseImportedAnchor } from "./kingdoms-yaml.js";
import { reusableSettingsCompatible } from "./reusable-settings.js";
import { filterSections, firstMatchingFieldPath, hasComparableDefaults } from "./view-filter.js";
import { typeAtPath, unwrapNullable } from "./schema-types.js";
import { semanticWarnings } from "./semantic-validation.js";
import { changedSourceLineNumbers, describeChanges } from "./change-review.js";
import { settingValueElements } from "./setting-value.js";
import { createFileSession, fileSessionHasChanges } from "./file-session.js";
import { appendDescriptionText } from "./description-links.js";
import { miscUpgradeIds } from "./workspace-dependencies.js";
import { buildTemplatePresentation } from "./template-presentation.js";
import { messageMacroContext, undefinedMessageMacroWarnings } from "./message-macros.js";
import { crossFileWarnings, warningsCausedInUnchangedFiles } from "./review-warnings.js";
import { MESSAGE_TITLE_STARTER_FIELDS } from "./message-entry.js";
import {
  applyEditorSettings,
  DEFAULT_EDITOR_SETTINGS,
  editorPrefersReducedMotion,
  loadEditorSettings,
  normalizeEditorSettings,
  saveEditorSettings
} from "./editor-settings.js";
import { showSiteToast } from "../site-toast.js";
import {
  addonPill,
  announceEditorToast,
  appendSemanticBadges,
  createWorkspaceState,
  dangerButton,
  displaySettingPath,
  headerIconButton,
  inheritancePolicyText,
  pluralize,
  queryWorkspaceElements,
  sidebarChangeBadge,
  undoButton
} from "./workspace-dom.js";
import {
  createVisualHistory,
  ensureVisualHistory,
  moveVisualHistory,
  recordVisualHistory,
  restoreVisualHistory,
  visualHistoryDirection
} from "./visual-history.js";
import {
  addDocumentAnchor,
  addDocumentSequenceItemAnchor,
  applyDocumentTransaction,
  detachDocumentAlias,
  detachDocumentAliasSource,
  detachDocumentSequenceItemAlias,
  documentAnnotationChanged,
  documentAnchorChanged,
  expandDocumentMessageEntry,
  insertDocumentConditionalValue,
  insertDocumentMapping,
  insertDocumentMappingTree,
  insertDocumentValue,
  moveDocumentMappingEntry,
  moveDocumentMappingEntryToIndex,
  pathKey,
  parseSimpleLiteral,
  renameDocumentAnchor,
  removeDocumentAnchor,
  removeDocumentSequenceItemAnchor,
  removeDocumentEntry,
  renameDocumentKey,
  reuseDocumentAnchor,
  reuseDocumentSequenceItemAnchor,
  scanAnchorTokens,
  sequenceItemAnchorDefinitions,
  setDocumentAnnotation,
  replaceDocumentLiteral,
  replaceDocumentValue,
  reusableValueShape,
  undoDocumentAliasDetach,
  undoDocumentAnchorAddition,
  undoDocumentAnchorRemoval,
  undoDocumentAnchorReuse,
  undoDocumentAnchorRename,
  undoDocumentAnnotationChange,
  undoDocumentMessageExpansion
} from "./yaml-source.js";

import { KINGDOM_COMMANDS } from "./editor-values.js";

const REMOTE_DRAFT_SAVE_DELAY_MS = 500;
const SESSION_EXPIRY_WARNINGS = [10, 5, 1];
const REQUESTED_DRAFT_STORAGE_KEY = "kingdomsx.editor.requested-draft.v1";

const elements = queryWorkspaceElements();
const state = createWorkspaceState();

let editorSettings = applyEditorSettings(loadEditorSettings());

let sourceEditor;
let sourceEditorPromise;
let previewSourceEditor;
let previewSourceEditorPromise;
const visualHistories = new WeakMap();
const directMappingDrafts = new WeakMap();
const sessionSchemas = new WeakMap();
const semanticWarningsByIndex = new WeakMap();
const namedSettingsByIndex = new WeakMap();
let reviewWarningSequence = 0;
let reviewWarningCache = null;
let navigationOpener;
let remoteDraftSaveTimer = 0;
let remoteDraftWrite = Promise.resolve();
let remoteDraftErrorReported = false;
let leavingWithKeptWork = false;
let editorBusy = false;
let saveOpener = null;
let sessionExpiryTimer = 0;
let sessionExpiryWarning = 0;
let experimentalAcknowledgement;
const manualWorkspacesAllowed = Boolean(elements.fileInput);

const editorContentTransition = createEditorContentTransition({
  fileContent: elements.fileContent,
  sectionContent: elements.sectionContent,
  prefersReducedMotion: editorPrefersReducedMotion
});
trackFieldInput(elements.form, elements.guiSlotPane, elements.guiSoundHost);
const stickyGroupHeaders = createStickyGroupHeaders({
  shell: elements.shell,
  scroll: elements.scroll,
  header: elements.header,
  tools: elements.tools,
  content: elements.visualWorkspace,
  form: elements.form,
  desktop: elements.desktopGroupSticky,
  mobile: {
    root: elements.mobileGroupSticky,
    details: elements.mobileGroupDetails,
    context: elements.mobileGroupContext,
    title: elements.mobileGroupTitle,
    key: elements.mobileGroupKey,
    ancestors: elements.mobileGroupAncestors,
    pin: elements.mobileGroupPin
  },
  prefersReducedMotion: editorPrefersReducedMotion
});
const schematicPreview = createSchematicPreview({
  container: elements.schematicPreview,
  addon: elements.schematicPreview.querySelector("[data-schematic-preview-addon]"),
  title: elements.schematicPreviewTitle,
  help: elements.schematicPreviewHelp,
  source: elements.schematicPreviewSource,
  meta: elements.schematicPreviewMeta,
  levels: elements.schematicPreviewLevels,
  canvas: elements.schematicPreviewCanvas,
  status: elements.schematicPreviewStatus,
  notice: elements.schematicPreviewNotice,
  viewport: elements.schematicPreviewViewport,
  replace: elements.replaceSchematic
}, {
  onSelectLevel(level) {
    if (state.session) {
      state.buildingLevelByFile.set(state.session.fileName, level);
    }

    buildingScaling.setActiveLevel(level);
  }
});
const commandPalette = createCommandPaletteController(elements, {
  getWorkspace: () => state.workspace,
  getActiveSession: () => state.session,
  getActiveSections: () => state.sections,
  getActiveSchemaId: () => state.schema?.id ?? "",
  canOpen: () => {
    const hasBlockingDialog = [...document.querySelectorAll("dialog[open]")]
      .some((dialog) => dialog !== elements.paletteDialog);

    return Boolean(
      state.workspace
      && state.session
      && !editorBusy
      && !state.saving
      && !hasBlockingDialog
    );
  },
  onSelectItem: selectCommandPaletteItem
});
const ranksMatrix = createRanksMatrixController(elements, {
  onSelectScope(scope) {
    state.ranksMatrixScope = scope;
    renderWorkspace();
  },
  onMoveRankPriority(scope, rankKey, targetIndex) {
    if (!workspaceEditable()) {
      return false;
    }

    try {
      moveDocumentMappingEntryToIndex(state.session.document, [scope, rankKey], targetIndex);
      state.session.exported = false;
      refreshAfterMutation([scope, rankKey], { reveal: false });
      announce("Updated rank priority.", false, "Rank order updated");
      return true;
    } catch (error) {
      announce(error.message, true);
      return false;
    }
  },
  async onTogglePermission(rank, permission, checkbox, defaultMemberPermissions) {
    const session = state.session;

    if (!session || !workspaceEditable()) {
      checkbox.checked = !checkbox.checked;
      return false;
    }

    try {
      let allowAliasDetach = false;
      let allowMemberExpand = false;
      let result = toggleRankPermission(session.document, rank, permission, {
        defaultMemberPermissions
      });

      if (result.needsAliasDetach) {
        const confirmed = await confirmEditorAction({
          title: `Detach shared list &${result.aliasName}?`,
          message: `${rank.name} reuses *${result.aliasName} for permissions. Detach it into its own list so changes only affect ${rank.name}?`,
          confirmLabel: "Detach & update",
          confirmIcon: "fa-link-slash"
        });

        if (!confirmed || state.session !== session || !workspaceEditable()) {
          checkbox.checked = !checkbox.checked;
          return false;
        }

        allowAliasDetach = true;
        result = toggleRankPermission(session.document, rank, permission, {
          allowAliasDetach,
          allowMemberExpand,
          defaultMemberPermissions
        });
      }

      if (result.needsMemberExpand) {
        const confirmed = await confirmEditorAction({
          title: "Replace @MEMBER shortcut?",
          message: `${rank.name} inherits Member permissions via @MEMBER. Replace @MEMBER with individual permissions before changing this one?`,
          confirmLabel: "Expand & update",
          confirmIcon: "fa-list-check"
        });

        if (!confirmed || state.session !== session || !workspaceEditable()) {
          checkbox.checked = !checkbox.checked;
          return false;
        }

        allowMemberExpand = true;
        result = toggleRankPermission(session.document, rank, permission, {
          allowAliasDetach,
          allowMemberExpand,
          defaultMemberPermissions
        });
      }

      session.exported = false;
      refreshAfterMutation(result.path, { reveal: false });
      return true;
    } catch (error) {
      checkbox.checked = !checkbox.checked;
      announce(error.message, true);
      return false;
    }
  },
  onOpenRankSettings(rankPath) {
    navigateToOption(rankPath, { alignGroup: true });
  },
  onAddRank(scope) {
    const group = findSectionOwner(state.sections, [scope]);

    if (group) {
      openMappingDialog(group);
    }
  },
  onBackToSettings(scope) {
    state.activeWorkspaceView = "";

    if (scope && state.sections.some((section) => section.key === scope)) {
      state.activeSection = scope;
    }

    renderWorkspace();
    scrollEditorToSection();
    window.requestAnimationFrame(focusSectionHeading);
  }
});
const buildingScaling = createBuildingScalingController(elements, {
  onSelectLevel(level) {
    if (state.session) {
      state.buildingLevelByFile.set(state.session.fileName, level);
    }
  },
  onUpdateFormula(optionPath, formatted) {
    return updateOption(optionPath, formatted);
  },
  onOverrideFormula(optionPath, formatted) {
    if (!workspaceEditable()) {
      return false;
    }

    try {
      insertDocumentValue(state.session.document, optionPath, formatted);
      state.session.exported = false;
      refreshAfterMutation(optionPath, { reveal: false });
      announce(`Created a local formula override for ${labelForKey(String(optionPath.at(-1) ?? ""))}.`, false, "Override created");
      return true;
    } catch (error) {
      announce(error.message, true);
      return false;
    }
  },
  onOpenSetting(row) {
    if (row.isLocal) {
      navigateToOption(row.path);
      return;
    }

    const source = state.workspace.files.find((file) => file.fileName === row.origin);
    const generatedPath = row.entry.generatedCallPath;

    if (generatedPath && state.session.document.index.byPath.has(pathKey(generatedPath))) {
      navigateToOption(generatedPath);
    } else if (source?.document.index.byPath.has(pathKey(row.path))) {
      navigateTemplateTarget({ fileName: source.fileName, path: row.path });
    } else {
      announce(`Open ${row.origin || "the shared template"} with this file to see where ${row.label} is defined.`, true);
    }
  },
  onOpenSchematic(level) {
    if (state.session) {
      state.buildingLevelByFile.set(state.session.fileName, level);
    }

    activateWorkspaceView("schematic", { focusContent: true });
  },
  onBackToSettings() {
    state.activeWorkspaceView = "";
    renderWorkspace();
    scrollEditorToSection();
    window.requestAnimationFrame(focusSectionHeading);
  }
});
const guiStudio = createGuiStudioController(elements, {
  renderField,
  onLockControls: lockFormControls,
  onAddAvailableSetting(owner, key) {
    addAvailableSetting(owner, key, {
      reveal: state.activeWorkspaceView !== "gui-studio" && !state.guiPreviewExpanded
    });
  },
  onAddButtonAtSlot: addGuiButtonAtSlot,
  onRemoveOption: removeOption,
  onOpenOptionInSettings(option) {
    if (state.guiPreviewExpanded) {
      setGuiPreviewExpanded(false, { restoreFocus: false });
    }

    navigateToOption(option.path);
  },
  onOpenSoundSetting() {
    if (!state.session) {
      return;
    }

    const hasSound = state.session.document.index.byPath.has("sound");

    if (state.guiSoundOpen) {
      state.guiSoundOpen = false;
      renderGuiSoundHost();
      return;
    }

    if (!hasSound) {
      if (!workspaceEditable()) {
        return;
      }

      try {
        const starter = defaultOptionForFile(state.schema, ["sound"])?.source
          ?? "ENTITY_EXPERIENCE_ORB_PICKUP, 1, 1";
        insertDocumentValue(state.session.document, ["sound"], starter);
        state.guiSoundOpen = true;
        state.session.exported = false;
        refreshAfterMutation(["sound"], { reveal: false });
        announce("Added opening sound.", false, "Setting added");
      } catch (error) {
        announce(error.message, true);
      }
      return;
    }

    state.guiSoundOpen = true;
    renderGuiSoundHost();
  },
  onOpenMenuSettings() {
    if (state.guiPreviewExpanded) {
      setGuiPreviewExpanded(false, { restoreFocus: false });
    }

    state.activeWorkspaceView = "";
    state.activeSection = state.sections[0]?.key ?? "";
    renderWorkspace();
    scrollEditorToSection();
    window.requestAnimationFrame(focusSectionHeading);
  },
  onMaterializeOrOpen(option, { inStudio = false } = {}) {
    if (!inStudio && state.guiPreviewExpanded) {
      setGuiPreviewExpanded(false, { restoreFocus: false });
    }

    return materializeEffectiveEntry(option.path, option.label, {
      reveal: !inStudio
    });
  },
  onCommitTransaction(optionPath, { message, title } = {}) {
    if (!workspaceEditable()) {
      return;
    }

    state.session.exported = false;
    refreshAfterMutation(optionPath, { reveal: false });

    if (message) {
      announce(message, false, title);
    }
  },
  onConfirm: confirmEditorAction,
  onAnnounce: announce
});
const editorContentNavigation = createEditorContentNavigation({
  transition: editorContentTransition,
  currentFile: () => state.activeSchematicPath || state.session?.fileName,
  currentSection: () => (state.activeWorkspaceView ? "" : state.activeSection),
  canNavigate: () => !state.guiPreviewExpanded && !document.querySelector("dialog[open]"),
  prepareCurrentFile: async () => {
    if (state.editorMode !== "source" || editorLocked()) {
      return true;
    }

    const editor = await loadSourceEditor();

    return editor.applyDraft({ announceUnchanged: false });
  },
  prepareFile: async (path) => {
    setBusy(true, "Opening config…");

    try {
      return await prepareWorkspaceFileActivation(path);
    } catch (error) {
      setBusy(false);
      throw error;
    }
  },
  commitFile: (destination, detail) => {
    try {
      return commitWorkspaceFileActivation(destination, detail);
    } finally {
      setBusy(false);
    }
  },
  commitSection: commitSectionNavigation
});

async function loadSourceEditor() {
  if (!sourceEditorPromise) {
    sourceEditorPromise = import("./advanced-source-editor.js").then(({ createAdvancedSourceEditor }) =>
      createAdvancedSourceEditor({
        form: elements.sourceForm,
        fileName: elements.sourceFile,
        host: elements.sourceEditor,
        undoButton: elements.sourceUndo,
        redoButton: elements.sourceRedo,
        warningsPanel: elements.sourceWarnings,
        warningList: elements.sourceWarningList,
        status: elements.sourceStatus,
        announce,
        async onSave(session) {
          session.exported = false;
          await activateWorkspaceFile(session.fileName);
          announce("Applied YAML changes and updated the visual editor.", false, "YAML changes applied");
        },
        onDraftChange: scheduleRemoteDraftSave
      })
    ).then((editor) => {
      sourceEditor = editor;
      editor.setReadOnly(editorLocked());
      return editor;
    }).catch((error) => {
      sourceEditorPromise = undefined;
      throw error;
    });
  }

  return sourceEditorPromise;
}

async function loadPreviewSourceEditor() {
  if (!previewSourceEditorPromise) {
    previewSourceEditorPromise = import("./advanced-source-editor.js")
      .then(({ createReadonlySourceEditor }) => createReadonlySourceEditor({
        host: elements.previewSource,
        ariaLabel: "Exact config source"
      }))
      .then((editor) => {
        previewSourceEditor = editor;
        return editor;
      })
      .catch((error) => {
        previewSourceEditorPromise = undefined;
        throw error;
      });
  }

  return previewSourceEditorPromise;
}

const desktopSidebarQuery = window.matchMedia("(min-width: 997px)");
const navigationFocusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "[tabindex]:not([tabindex='-1'])"
].join(",");
const sidebarResizers = [
  {
    handle: elements.filesResizer,
    panel: elements.workspaceFilesPanel,
    property: "--editor-files-rail-width",
    minRem: 11,
    maxRem: 30
  },
  {
    handle: elements.sectionsResizer,
    panel: elements.sidebar,
    property: "--editor-sidebar-width",
    minRem: 12,
    maxRem: 24
  }
];

sidebarResizers.forEach(setupSidebarResizer);
elements.navigationToggle.addEventListener("click", () => {
  setEditorNavigationDrawerOpen(!state.navigationDrawerOpen);
});
elements.navigationClose.addEventListener("click", () => setEditorNavigationDrawerOpen(false));
elements.navigationBackdrop.addEventListener("click", () => setEditorNavigationDrawerOpen(false));
elements.navigationTabButtons.forEach((button) => {
  button.addEventListener("click", () => setEditorNavigationPanel(button.dataset.editorNavigationTab));
  button.addEventListener("keydown", handleEditorNavigationTabKeydown);
});
desktopSidebarQuery.addEventListener("change", () => {
  state.navigationDrawerOpen = false;
  renderEditorNavigation();
});

document.querySelectorAll("[data-open-file]").forEach((button) => {
  button.addEventListener("click", () => elements.fileInput?.click());
});

elements.fileInput?.addEventListener("change", async (event) => {
  await loadSelection(event.target.files);
  event.target.value = "";
});
elements.replaceSchematic.addEventListener("click", () => {
  if (!state.activeSchematicPath) {
    return;
  }

  state.replacingSchematicPath = state.activeSchematicPath;
  elements.schematicFileInput.click();
});
elements.schematicFileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  const path = state.replacingSchematicPath;
  event.target.value = "";
  state.replacingSchematicPath = "";

  if (!file || !path) {
    return;
  }

  try {
    setBusy(true, "Replacing schematic…");
    await replaceWorkspaceSchematic(state.workspace, path, file);
    renderWorkspaceFiles();
    await renderActiveSchematic();
    renderStatus();
    announce(`Replaced ${path}.`);
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
});
elements.removeSchematic.addEventListener("click", removeActiveSchematic);
elements.addSchematic.addEventListener("click", openAddSchematicDialog);
elements.addSchematicCloseButtons.forEach((button) => {
  button.addEventListener("click", () => elements.addSchematicDialog.close());
});
elements.addSchematicLevel.addEventListener("input", renderAddSchematicPath);
elements.addSchematicFile.addEventListener("change", renderAddSchematicPath);
elements.addSchematicForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const target = state.addingSchematicTarget;
  const [file] = elements.addSchematicFile.files;

  if (!target || !file) {
    return;
  }

  try {
    setBusy(true, "Adding schematic…");
    const entry = await addWorkspaceSchematic(
      state.workspace,
      target.folder,
      elements.addSchematicLevel.value,
      file,
      { maxLevel: target.maxLevel }
    );
    elements.addSchematicDialog.close();
    expandFolderPath(entry.path);
    schematicPreview.invalidate();

    if (state.activeSchematicPath) {
      state.activeSchematicPath = entry.path;
    } else {
      state.schematicAvailable = true;
    }

    renderWorkspace();
    announce(`Added schematic ${entry.path}.`, false, "Schematic added");
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
});
elements.addSchematicDialog.addEventListener("close", () => {
  state.addingSchematicTarget = null;
  elements.addSchematicForm.reset();
});

document.querySelector("[data-example]").addEventListener("click", loadDemoWorkspace);
elements.settingsOpen.addEventListener("click", openEditorSettings);
elements.settingsForm.addEventListener("submit", saveEditorSettingsForm);
elements.settingsCloseButtons.forEach((button) => {
  button.addEventListener("click", () => elements.settingsDialog.close());
});
elements.settingsReset.addEventListener("click", () => syncEditorSettingsForm(DEFAULT_EDITOR_SETTINGS));
elements.settingsDialog.addEventListener("close", () => {
  const focusTarget = elements.settingsOpen.closest("[inert]") ? elements.navigationToggle : elements.settingsOpen;
  focusTarget.focus({ preventScroll: true });
});
elements.saveButtons.forEach((button) => button.addEventListener("click", () => {
  const issue = remoteWorkspaceIssue();

  if (button === elements.primarySaveButton && issue?.locksEditor) {
    if (issue.terminal || state.workMoved) {
      openSessionEndedDialog();
    } else {
      void loadNewerSave();
    }

    return;
  }

  void saveCurrentWorkspace();
}));
elements.recoveryButtons.forEach((button) => button.addEventListener("click", downloadRecoveryBackup));
elements.restoreBackupButton.addEventListener("click", () => {
  Dropdown.getInstance(elements.saveMenuToggle)?.hide();
  elements.restoreBackupInput.click();
});
elements.restoreBackupInput.addEventListener("change", () => {
  const [file] = elements.restoreBackupInput.files;
  elements.restoreBackupInput.value = "";

  if (file) {
    void restoreBackup(file);
  }
});
document.querySelectorAll("[data-close-session-ended]").forEach((button) => {
  button.addEventListener("click", () => elements.sessionEndedDialog.close());
});
elements.sessionEndedLinkForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void openPastedLink();
});
// Obfuscated text keeps animating while its preview is in the page
elements.previewDialog.addEventListener("close", () => elements.previewChanges.replaceChildren());
elements.sessionEndedDialog.addEventListener("close", () => {
  if (editorLocked()) {
    elements.primarySaveButton.focus({ preventScroll: true });
  }
});
document.querySelectorAll("[data-download-original]").forEach((button) => button.addEventListener("click", downloadOriginalFile));
elements.reviewButton.addEventListener("click", openPreview);
document.querySelectorAll("[data-close-preview]").forEach((button) => button.addEventListener("click", () => elements.previewDialog.close()));
document.querySelector("[data-open-source-editor]").addEventListener("click", async () => {
  const path = elements.previewFile.value || state.session?.fileName;
  const session = state.workspace?.files.find((candidate) => candidate.fileName === path);

  if (!session) {
    return;
  }

  elements.previewDialog.close();

  try {
    if (session !== state.session && !await openWorkspaceFile(session.fileName)) {
      return;
    }

    await setEditorMode("source", { focus: true });
  } catch (error) {
    announce(error.message, true);
  }
});
elements.editorModeButtons.forEach((button) => {
  button.addEventListener("click", () => setEditorMode(button.dataset.editorMode, { focus: true }));
});
document.querySelectorAll("[data-close-mapping]").forEach((button) => button.addEventListener("click", () => elements.mappingDialog.close()));
elements.mappingDialog.addEventListener("close", () => {
  state.mappingGuiSlot = null;
});
elements.anchorCloseButtons.forEach((button) => button.addEventListener("click", closeAnchorDialog));
elements.mappingForm.addEventListener("submit", addMappingEntry);
elements.anchorForm.addEventListener("submit", createReusableSettings);
elements.useSavedForm.addEventListener("submit", useSavedSettings);
elements.useSavedCloseButtons.forEach((button) => button.addEventListener("click", closeUseSavedDialog));
elements.annotationForm.addEventListener("submit", saveAnnotationPolicies);
elements.annotationCloseButtons.forEach((button) => button.addEventListener("click", closeAnnotationDialog));
elements.guiPreviewLauncher.addEventListener("click", () => setGuiPreviewExpanded(true));
elements.guiPreviewClose.addEventListener("click", () => setGuiPreviewExpanded(false));
elements.guiPreviewBackdrop.addEventListener("click", () => setGuiPreviewExpanded(false));
elements.addOutpostPage.addEventListener("click", addOutpostPage);
elements.deleteOutpostPage.addEventListener("click", deleteOutpostPage);
elements.openBuildingScaling?.addEventListener("click", () => {
  activateWorkspaceView("building-scaling", { focusContent: true });
});
elements.workspaceFileSearch.addEventListener("input", () => {
  state.fileQuery = elements.workspaceFileSearch.value;
  renderWorkspaceFiles();
});
elements.previewFile.addEventListener("change", () => {
  renderPreviewSource().catch((error) => announce(error.message, true));
});
elements.previewSourceDetails.addEventListener("toggle", () => {
  if (elements.previewSourceDetails.open) {
    window.requestAnimationFrame(() => previewSourceEditor?.requestMeasure());
  }
});
elements.search.addEventListener("input", () => updateView({ query: elements.search.value }));
elements.clearSearch.addEventListener("click", () => updateView({ query: "", focusSearch: true }));
for (const [button, direction] of [[elements.visualUndo, -1], [elements.visualRedo, 1]]) {
  button.addEventListener("keydown", (event) => {
    // Holding Enter must not reverse the edit when focus moves to the other button
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
    }
  });
  button.addEventListener("click", () => {
    const field = document.activeElement;

    if (hasUncommittedInput(field)) {
      field.blur();
      if (document.querySelector("dialog[open]")) {
        return;
      }
    }

    applyVisualHistory(direction);
  });
}

elements.viewModes.forEach((button) => button.addEventListener("click", () => {
  updateView({ mode: button.dataset.viewMode, query: "" });
}));
elements.collapseGroups.addEventListener("click", collapseVisibleGroups);
elements.expandGroups.addEventListener("click", () => {
  state.collapsedGroups.clear();
  renderActiveSection();
});
elements.scroll.addEventListener("scroll", scheduleGuiPreviewLauncherUpdate, { passive: true });
window.addEventListener("scroll", scheduleGuiPreviewLauncherUpdate, { passive: true });
window.addEventListener("resize", scheduleGuiPreviewLauncherUpdate, { passive: true });
window.addEventListener("resize", updateSidebarResizerValues, { passive: true });
document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]")) {
    return;
  }

  if (!desktopSidebarQuery.matches && state.navigationDrawerOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      setEditorNavigationDrawerOpen(false);
      return;
    }

    if (event.key === "Tab") {
      const focusable = [...elements.navigation.querySelectorAll(navigationFocusableSelector)]
        .filter((element) => !element.closest("[hidden]") && !element.closest("[inert]"));
      const first = focusable[0];
      const last = focusable.at(-1);

      if (first && last && event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (first && last && !event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }

      return;
    }
  }

  if (event.key === "Escape" && state.guiPreviewExpanded && !elements.mappingDialog.open) {
    event.preventDefault();
    setGuiPreviewExpanded(false);
  }
});

function openEditorSettings() {
  syncEditorSettingsForm(editorSettings);
  elements.settingsDialog.showModal();
  window.requestAnimationFrame(() => {
    elements.settingsDialog.querySelector("input:checked")?.focus();
  });
}

function syncEditorSettingsForm(settings) {
  const normalized = normalizeEditorSettings(settings);
  elements.settingsFontOptions.forEach((option) => {
    option.checked = option.value === normalized.inputFont;
  });
  elements.settingsTextSizeOptions.forEach((option) => {
    option.checked = option.value === normalized.textSize;
  });
  elements.settingsReduceMotion.checked = normalized.reduceMotion;
}

function saveEditorSettingsForm(event) {
  event.preventDefault();
  const values = new FormData(elements.settingsForm);
  editorSettings = applyEditorSettings(saveEditorSettings({
    inputFont: values.get("editor-input-font"),
    textSize: values.get("editor-text-size"),
    reduceMotion: values.has("editor-reduce-motion")
  }));
  elements.settingsDialog.close();
  window.requestAnimationFrame(() => {
    stickyGroupHeaders.invalidate();
    updateSidebarResizerValues();
  });
  announce("Saved editor display settings.");
}

const dropZone = document.querySelector("[data-drop-zone]");

for (const eventName of ["dragenter", "dragover"]) {
  dropZone?.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropZone?.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
}

dropZone?.addEventListener("drop", (event) => loadSelection(event.dataTransfer.files));

window.addEventListener("beforeunload", (event) => {
  if (!leavingWithKeptWork && hasUnsavedWork()) {
    event.preventDefault();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    renderSessionExpiry();
  }

  // Saving again on return keeps work in a used tab from reaching its retention limit
  if (document.visibilityState === "hidden" || remoteWorkspaceIssue()?.terminal) {
    flushRemoteDraftSave();
  }
});
window.addEventListener("hashchange", () => {
  if (isRemoteEditorFragment(window.location.hash)) {
    void openLinkInThisTab(window.location.hash);
  }
});
onDraftTaken(handleDraftTaken);
window.addEventListener("pagehide", flushRemoteDraftSave);
window.addEventListener("pagehide", editorContentTransition.cleanup);
window.addEventListener("pagehide", schematicPreview.cleanup);

window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLocaleLowerCase("en-US") === "k") {
    if (commandPalette.toggle(document.activeElement)) {
      event.preventDefault();
    }

    return;
  }

  const historyDirection = visualHistoryDirection(event);

  if (historyDirection && state.session && state.editorMode === "visual" && !usesNativeUndo(event.target)) {
    event.preventDefault();
    applyVisualHistory(historyDirection);
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase("en-US") === "f"
    && state.session && state.editorMode === "visual") {
    event.preventDefault();
    elements.search.focus();
    elements.search.select();
    return;
  }

  if (event.key === "Escape" && document.activeElement === elements.search && state.query) {
    updateView({ query: "", focusSearch: true });
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase("en-US") === "s" && state.session) {
    event.preventDefault();

    if (state.editorMode === "source") {
      return;
    }

    saveCurrentWorkspace();
  }
});

function usesNativeUndo(target) {
  if (!(target instanceof Element)) {
    return false;
  }

  if (target.closest("dialog[open]")) {
    return true;
  }

  if (target.isContentEditable || target.closest("[contenteditable='true']")) {
    return true;
  }

  const field = target.closest("textarea, input");

  if (!field || field.readOnly || field.disabled) {
    return false;
  }

  // Untouched settings have no typing to undo so the last edit is undone instead
  if (field.closest("[data-option-path]") && !hasUncommittedInput(field)) {
    return false;
  }

  if (field.matches("textarea")) {
    return true;
  }

  return !["button", "checkbox", "color", "file", "radio", "range", "reset", "submit"].includes(field.type);
}

async function loadSelection(files) {
  if (!manualWorkspacesAllowed) {
    announce("Open configs from the private link created by /k admin editor.", true, "Server session required");
    return;
  }

  if (sourceEditor?.hasDraftChanges() && !await sourceEditor.confirmDiscard()) {
    return;
  }

  if (workspaceHasUnexportedChanges(state.workspace)
    && !await confirmEditorAction({
      title: "Replace the open files?",
      message: `Changes that have not been ${state.remoteSession ? "saved to the server" : "downloaded"} will be lost.`,
      confirmLabel: "Replace files"
    })) {
    return;
  }

  sourceEditor?.discardDraft();

  try {
    setBusy(true, "Opening configs…");
    const workspace = await openWorkspaceSelection(files);
    const previousRemote = state.remoteSession;
    const previousDraftRecovery = state.draftRecovery;
    await loadWorkspace(workspace, { remoteSession: null, draftRecovery: null });
    previousRemote?.close();
    clearRemoteDraft(previousDraftRecovery);
    forgetRemoteEditorLink();
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function loadDemoWorkspace(event) {
  const button = event.currentTarget;

  try {
    button.disabled = true;
    setBusy(true, "Opening demo…");
    await loadWorkspace(await exampleWorkspace());
  } catch (error) {
    announce(error.message, true);
  } finally {
    button.disabled = false;
    setBusy(false);
  }
}

function acknowledgeExperimentalEditor() {
  if (!experimentalAcknowledgement) {
    const dialog = document.querySelector("[data-editor-experimental-dialog]");
    const preventDismiss = (event) => event.preventDefault();

    experimentalAcknowledgement = new Promise((resolve) => {
      dialog.addEventListener("cancel", preventDismiss);
      dialog.addEventListener("close", () => {
        dialog.removeEventListener("cancel", preventDismiss);
        resolve();
      }, { once: true });
      dialog.showModal();
    });
  }

  return experimentalAcknowledgement;
}

async function loadWorkspace(workspace, {
  remoteSession = null,
  draftRecovery = null,
  announceOpen = true
} = {}) {
  await acknowledgeExperimentalEditor();

  elements.sessionEndedDialog.close();
  Dropdown.getInstance(elements.saveMenuToggle)?.hide();
  state.editorMode = "visual";
  state.navigationDrawerOpen = false;
  state.navigationPanel = "sections";
  state.workspace = workspace;
  state.remoteSession = remoteSession;
  state.draftRecovery = draftRecovery;
  state.remoteIssueKey = "";
  state.remoteExpired = false;
  state.recoveryCodeDraft = null;
  state.workMoved = false;
  window.clearInterval(sessionExpiryTimer);
  sessionExpiryTimer = 0;
  sessionExpiryWarning = 0;
  sourceEditor?.setReadOnly(false);
  state.fileQuery = "";
  state.activeSection = "";
  state.activeWorkspaceView = "";
  state.ranksMatrixScope = "";
  state.guiSoundOpen = false;
  state.buildingLevelByFile.clear();
  reviewWarningSequence += 1;
  reviewWarningCache = null;
  commandPalette.invalidate(remoteSession?.link?.id ?? (workspace.sourceKind === "example" ? "example" : null));
  ranksMatrix.clear();
  elements.scalingTable.replaceChildren();
  guiStudio.resetForFile();
  state.activeSchematicPath = "";
  state.replacingSchematicPath = "";
  state.addingSchematicTarget = null;
  elements.workspaceFileSearch.value = "";
  await activateWorkspaceFile(workspace.activePath, { render: false });
  expandFolderPath(workspace.activePath);

  elements.empty.hidden = true;
  elements.shell.hidden = false;
  elements.workspace.hidden = false;
  elements.loadedActions.forEach((element) => element.hidden = false);
  renderWorkspace();
  if (remoteSession) {
    sessionExpiryTimer = window.setInterval(renderSessionExpiry, 1_000);
  }
  renderSessionExpiry({ warn: false });
  scrollEditorToTop();

  if (announceOpen) {
    const message = workspace.sourceKind === "example"
      ? `Loaded a KingdomsX demo with ${pluralize(workspace.files.length, "config file")}.`
      : workspace.files.length === 1
        ? `Opened ${state.session.fileName}.`
        : `Opened ${pluralize(workspace.files.length, "config file")}.`;
    announce(message, false, workspace.sourceKind === "example"
      ? "Demo configs loaded"
      : workspace.files.length === 1 ? "Config opened" : "Configs opened");
  }
}

async function prepareWorkspaceFileActivation(path) {
  const session = state.workspace.files.find((candidate) => candidate.fileName === path);

  if (!session) {
    throw new Error("That config file is no longer open.");
  }

  const [
    schema,
    effectiveIndex,
    defaultLanguageOptions,
    defaultConfigOptions,
    defaultMiscUpgradeOptions
  ] = await Promise.all([
    schemaForFile(session.fileName, session.document.index),
    effectiveIndexForSession(state.workspace, session, { templateProfileForKey }),
    defaultOptionsForResource("languages/en.yml"),
    defaultOptionsForResource("config.yml"),
    defaultOptionsForResource("misc-upgrades.yml")
  ]).catch((error) => {
    throw error instanceof GuidanceLoadError ? new GuidanceLoadError(error.cause, session.fileName) : error;
  });

  const templatePresentation = buildTemplatePresentation({
    index: session.document.index,
    effectiveIndex,
    workspace: state.workspace,
    session
  });
  const messageMacros = messageMacroContext(state.workspace, session, defaultLanguageOptions, defaultConfigOptions);
  const messageTokens = collectMessageTokens(state.workspace, schema);
  const schematicViewAvailable = Boolean(schematicFolderForBuilding(session.fileName, schema?.id));
  const schematicAvailable = schematicViewAvailable &&
    (await schematicSelectionForBuilding(state.workspace, session.fileName, schema.id)).resources.length > 0;

  return {
    session,
    schema,
    schematicAvailable,
    schematicViewAvailable,
    effectiveIndex,
    defaultLanguageOptions,
    defaultConfigOptions,
    defaultMiscUpgradeOptions,
    templatePresentation,
    messageMacros,
    messageTokens
  };
}

function commitWorkspaceFileActivation(destination, {
  render = true,
  targetPath = [],
  focusFile = false,
  focusContent = false
} = {}) {
  const fileChanged = state.session !== destination.session;
  Object.assign(state, destination);
  sessionSchemas.set(state.session, {
    fileName: state.session.fileName,
    index: state.session.document.index,
    schema: state.schema
  });

  state.activeSchematicPath = "";

  if (fileChanged) {
    state.ranksMatrixScope = "";
    state.guiSoundOpen = false;
    guiStudio.resetForFile(state.session.fileName);
  }

  state.workspace.activePath = state.session.fileName;

  if (render) {
    expandFolderPath(state.session.fileName);
  }

  state.query = "";
  state.viewMode = "all";
  state.collapsedGroups.clear();
  rebuildStructure();
  synchronizeVisualHistory(state.session);
  state.activeSection = targetPath.length
    ? sectionKeyForPath(targetPath, state.sections) || state.sections[0]?.key || ""
    : state.sections[0]?.key ?? "";
  state.activeWorkspaceView = "";

  if (!targetPath.length) {
    if (destination.schema?.id === "guis/schema") {
      state.activeWorkspaceView = "gui-studio";
    } else if (destination.schematicViewAvailable) {
      state.activeWorkspaceView = "schematic";
    }
  }

  if (!render) {
    return;
  }

  commandPalette.remember(state.session.fileName, { path: targetPath });
  renderWorkspace();

  if (targetPath.length) {
    expandOptionPath(targetPath);
    revealOption(targetPath, { highlight: true });
  } else {
    scrollEditorToTop();
  }

  if (!focusFile && !focusContent) {
    return;
  }

  return () => {
    if (focusFile) {
      focusWorkspaceFile(state.session.fileName);
    }

    if (focusContent) {
      focusSectionHeading();
    }
  };
}

async function activateWorkspaceFile(path, options = {}) {
  const destination = await prepareWorkspaceFileActivation(path);
  commitWorkspaceFileActivation(destination, options);
}

function rebuildStructure() {
  state.sections = buildFormStructure(state.session.document.index, state.schema?.schema);
  state.sectionsIndex = state.session.document.index;

  for (const section of state.sections) {
    section.label = labelForSection(state.schema?.id, section.key, section.label);
  }

  if (!state.sections.some((section) => section.key === state.activeSection)) {
    state.activeSection = state.sections[0]?.key ?? "";
  }
}

let effectivePreviewSequence = 0;
let mutationRefreshSequence = 0;

function workspaceViewsForCurrentFile() {
  if (!state.session || state.activeSchematicPath) {
    return [];
  }

  const views = [];

  if (state.schematicViewAvailable) {
    views.push({ id: "schematic", label: state.schematicAvailable ? "Schematic preview" : "3D preview", icon: "fa-solid fa-cube" });
  }

  if (state.schema?.id === "guis/schema") {
    views.push({ id: "gui-studio", label: "GUI Studio", icon: "fa-solid fa-table-cells-large" });
  }

  if (availableRankScopes(state.session.document.index).length) {
    views.push({ id: "ranks-matrix", label: "Permissions Matrix", icon: "fa-solid fa-shield-halved" });
  }

  const scaling = buildBuildingScalingModel(
    state.effectiveIndex ?? state.session.document.index,
    state.session.document.index,
    { schemaId: state.schema?.id }
  );

  if (scaling) {
    views.push({ id: "building-scaling", label: "Level Scaling", icon: "fa-solid fa-table", model: scaling });
  }

  return views;
}

function activateWorkspaceView(viewId, { focusContent = false, scope = "" } = {}) {
  const supported = workspaceViewsForCurrentFile().some((view) => view.id === viewId);
  const nextView = supported ? viewId : "";

  if (nextView === "ranks-matrix" && scope) {
    state.ranksMatrixScope = scope;
  }

  state.activeWorkspaceView = nextView;

  if (nextView) {
    state.guiPreviewExpanded = false;
  }

  renderWorkspace();
  scrollEditorToTop();

  if (!desktopSidebarQuery.matches) {
    setEditorNavigationDrawerOpen(false, { restoreFocus: false });
  }

  if (focusContent) {
    window.requestAnimationFrame(focusSectionHeading);
  }
}

function renderWorkspaceViews(views = workspaceViewsForCurrentFile()) {
  elements.viewsPanel.hidden = views.length === 0;
  elements.viewsList.replaceChildren();

  for (const view of views) {
    const active = state.activeWorkspaceView === view.id;
    const node = element(
      "button",
      `editor-section editor-interactive-surface w-100 mw-100 min-w-0 overflow-hidden text-start d-flex align-items-center gap-2 align-self-stretch${active ? " is-active" : ""}`
    );
    node.type = "button";
    node.dataset.editorView = view.id;
    node.setAttribute("aria-current", active ? "true" : "false");
    const icon = element("i", `${view.icon} flex-shrink-0`);
    icon.setAttribute("aria-hidden", "true");
    node.append(icon, element("span", "editor-section-label flex-grow-1 min-w-0 text-truncate", view.label));
    node.addEventListener("click", () => {
      activateWorkspaceView(view.id, { focusContent: true });
    });
    elements.viewsList.append(node);
  }
}

function renderGuiSoundHost() {
  const shouldShow = (state.activeWorkspaceView === "gui-studio" || state.guiPreviewExpanded) && state.guiSoundOpen;
  const generalSection = state.sections[0];
  const soundField = generalSection?.fields?.find((field) => samePath(field.path, ["sound"]));

  if (!shouldShow || !soundField) {
    if (!soundField) {
      state.guiSoundOpen = false;
    }

    elements.guiSoundHost.hidden = true;
    elements.guiSoundHost.replaceChildren();
    return;
  }

  elements.guiSoundHost.hidden = false;
  keepFocus(elements.guiSoundHost, () => {
    elements.guiSoundHost.replaceChildren(
      renderField(soundField, generalSection.fields.indexOf(soundField), generalSection.fields, generalSection)
    );
  });
}

async function selectCommandPaletteItem(item) {
  if (state.navigationDrawerOpen && !desktopSidebarQuery.matches) {
    setEditorNavigationDrawerOpen(false, { restoreFocus: false });
  }

  if (state.guiPreviewExpanded) {
    setGuiPreviewExpanded(false, { restoreFocus: false });
  }

  if (item.kind === "schematic") {
    await openWorkspaceSchematic(item.fileName);
    return;
  }

  if (state.editorMode === "source") {
    await setEditorMode("visual", { focus: false });

    if (state.editorMode === "source") {
      return;
    }
  }

  const targetPath = item.path ?? [];
  const switchedFile = Boolean(state.activeSchematicPath || item.fileName !== state.session?.fileName);

  if (switchedFile) {
    const opened = await editorContentNavigation.openFile(item.fileName, {
      targetPath,
      focusContent: !targetPath.length
    });

    if (!opened) {
      return;
    }

    if (!targetPath.length && item.sectionKey) {
      await selectEditorSection(item.sectionKey, { resetView: true, focusContent: true });
    }

    return;
  }

  if (targetPath.length) {
    await navigateToOption(targetPath);
    return;
  }

  if (item.sectionKey && !state.activeWorkspaceView && state.activeSection === item.sectionKey) {
    commandPalette.remember(item.fileName, { sectionKey: item.sectionKey });
    window.requestAnimationFrame(focusSectionHeading);
    return;
  }

  if (item.sectionKey) {
    await selectEditorSection(item.sectionKey, { resetView: true, focusContent: true });
    return;
  }

  commandPalette.remember(item.fileName);
  if (state.activeWorkspaceView) {
    activateWorkspaceView(state.activeWorkspaceView, { focusContent: true });
  } else {
    window.requestAnimationFrame(focusSectionHeading);
  }
}

function renderActiveWorkspaceView(editable, views = workspaceViewsForCurrentFile()) {
  const effective = state.effectiveIndex ?? state.session.document.index;
  const view = state.activeWorkspaceView;
  const isGui = state.schema?.id === "guis/schema";
  const showGuiStudio = view === "gui-studio" && isGui;
  const showGuiExpanded = !view && state.guiPreviewExpanded && isGui;
  elements.guiPreview.hidden = !showGuiStudio && !showGuiExpanded;
  elements.ranksMatrix.hidden = view !== "ranks-matrix";
  elements.buildingScaling.hidden = view !== "building-scaling";
  elements.sectionContent.hidden = Boolean(view);

  const scaling = views.find((item) => item.id === "building-scaling");
  elements.openBuildingScaling.hidden = view !== "schematic" || !scaling;

  if (view === "schematic") {
    schematicPreview.render({
      workspace: state.workspace,
      session: state.session,
      schemaId: state.schema?.id,
      configIndex: effective,
      messageMacros: state.messageMacros,
      desiredLevel: state.buildingLevelByFile.get(state.session.fileName)
    });
  } else {
    elements.schematicPreview.hidden = true;
    schematicPreview.suspend();
  }

  if (showGuiStudio || showGuiExpanded) {
    const outpostPage = outpostPageDetails(state.session.fileName);
    const outpostPages = outpostPage ? matchingOutpostPages(outpostPage) : [];
    state.guiPreview = guiStudio.render({
      fileName: state.session.fileName,
      document: state.session.document,
      effectiveIndex: effective,
      sections: state.sections,
      messageMacros: state.messageMacros,
      messageTokens: state.messageTokens,
      outpostPage,
      outpostPages,
      editableOutpost: Boolean(outpostPage && workspaceOutpostPageEditable(state.workspace, state.session.fileName)),
      editable,
      modalMode: showGuiExpanded
    });
    renderGuiSoundHost();
  } else {
    elements.outpostPageActions.hidden = true;
    elements.guiSoundHost.hidden = true;
    state.guiPreview = isGui
      ? buildGuiPreview(effective, { macros: state.messageMacros })
      : null;
  }

  if (view === "ranks-matrix") {
    ranksMatrix.render({
      index: state.session.document.index,
      scope: state.ranksMatrixScope,
      editable
    });
  } else if (view === "building-scaling") {
    const desiredLevel = state.buildingLevelByFile.get(state.session.fileName) || 1;
    buildingScaling.render({
      model: scaling?.model,
      activeLevel: desiredLevel,
      hasPreview: state.schematicViewAvailable,
      hasSchematic: state.schematicAvailable,
      editable
    });
  }
}

function renderWorkspace() {
  renderFileDetails();
  renderWorkspaceFiles();
  renderSchematicAddAction();

  if (state.activeSchematicPath) {
    elements.warnings.hidden = true;
    elements.viewsPanel.hidden = true;
    elements.guiPreview.hidden = true;
    elements.ranksMatrix.hidden = true;
    elements.buildingScaling.hidden = true;
    elements.outpostPageActions.hidden = true;
    elements.openBuildingScaling.hidden = true;
    state.guiPreview = null;

    if (state.guiPreviewExpanded) {
      setGuiPreviewExpanded(false, { restoreFocus: false });
    }

    scheduleGuiPreviewLauncherUpdate();
    renderActiveSchematic();
    renderStatus();
    renderEditorMode();
    window.requestAnimationFrame(updateSidebarResizerValues);
    return;
  }

  const supportedViews = workspaceViewsForCurrentFile();

  if (state.activeWorkspaceView && !supportedViews.some((view) => view.id === state.activeWorkspaceView)) {
    state.activeWorkspaceView = "";
  }

  const editable = workspaceEditable();
  renderWarnings();
  ensureVisibleSection();
  renderViewControls();
  renderWorkspaceViews(supportedViews);
  renderSections();

  renderActiveWorkspaceView(editable, supportedViews);
  if (!state.activeWorkspaceView) {
    renderActiveSection();
  } else {
    elements.form.replaceChildren();
    stickyGroupHeaders.refresh();
    renderLockedWorkspace();
  }

  scheduleGuiPreviewLauncherUpdate();
  renderStatus();
  renderEditorMode();
  window.requestAnimationFrame(updateSidebarResizerValues);
}

function renderFileDetails() {
  elements.fileName.textContent = state.session.fileName;
  elements.fileMeta.textContent = pluralize(state.session.document.index.entries.length, "setting");
  elements.workspaceName.textContent = state.workspace.name;
  elements.workspaceMeta.textContent = pluralize(
    state.workspace.files.length + workspaceSchematicFiles(state.workspace).length,
    "file"
  );

  const archiveDownload = state.workspace.sourceKind === "zip" || state.workspace.files.length > 1;
  renderSaveAction(archiveDownload);
  elements.originalDownloadLabels.forEach((label) => {
    label.textContent = archiveDownload ? "Download original ZIP" : "Download original backup";
  });
  elements.originalDownloadButtons.forEach((button) => {
    button.hidden = Boolean(state.remoteSession) || state.workspace.sourceKind === "example";
  });
  const serverSave = state.remoteSession || state.workspace.sourceKind === "example";
  elements.reviewEyebrow.textContent = serverSave ? "Review before saving" : "Review before download";
  elements.reviewWarningHeading.textContent = serverSave ? "Check before saving" : "Check before downloading";
}

function renderSaveAction(archiveDownload = state.workspace?.sourceKind === "zip" || state.workspace?.files.length > 1) {
  if (!state.workspace) {
    return;
  }

  const remoteIssue = remoteWorkspaceIssue();
  const lockedAction = remoteIssue?.locksEditor && !state.saving
    ? remoteIssue.terminal || state.workMoved ? "Continue editing" : "Load newer save"
    : "";
  const demo = state.workspace.sourceKind === "example";
  const serverSave = Boolean(state.remoteSession) || demo;
  const saveLabel = state.saving
    ? "Saving…"
    : serverSave ? "Save to server" : archiveDownload ? "Download ZIP" : "Download file";
  const disabled = demo || editorBusy || state.downloadingRecovery || Boolean(state.remoteSession
    && (!workspaceHasUnexportedChanges(state.workspace) || remoteIssue));

  const showBackupMenu = Boolean(state.remoteSession);
  elements.saveActions.classList.toggle("btn-group", showBackupMenu);
  elements.saveMenuToggle.hidden = !showBackupMenu;
  elements.saveMenuToggle.disabled = editorBusy || state.downloadingRecovery;
  elements.restoreBackupButton.hidden = Boolean(remoteIssue?.locksEditor);

  elements.saveButtons.forEach((button) => {
    const action = button === elements.primarySaveButton ? lockedAction : "";
    const label = action || saveLabel;
    const [firstWord, ...otherWords] = label.split(" ");
    // Narrow toolbars only fit the first word
    button.querySelector("[data-download-label]").replaceChildren(...(action
      ? [firstWord, element("span", "d-none d-sm-inline", ` ${otherWords.join(" ")}`)]
      : [label]));
    button.disabled = action ? editorBusy || state.downloadingRecovery : disabled;
    button.setAttribute("aria-label", state.saving ? "Saving changes to server" : label);
    const icon = button.querySelector("i");
    icon?.classList.toggle("fa-arrow-right", Boolean(action));
    icon?.classList.toggle("fa-download", !action && !state.saving && !serverSave);
    icon?.classList.toggle("fa-cloud-arrow-up", !action && !state.saving && serverSave);
    icon?.classList.toggle("fa-circle-notch", state.saving);
    icon?.classList.toggle("fa-spin", state.saving);
  });
}

function renderWorkspaceFiles() {
  const schematicFiles = schematicPreviewsEnabled(state.workspace)
    ? workspaceSchematicFiles(state.workspace)
    : [];
  const files = [
    ...state.workspace.files.map((session) => ({
      kind: "config",
      path: session.fileName,
      session,
      addon: addonOwnershipForConfig(session.fileName)
    })),
    ...schematicFiles.map((entry) => ({
      kind: "schematic",
      path: entry.path,
      entry,
      addon: addonOwnershipForSchematic(entry.path)
    }))
  ];
  const multiFile = files.length >= 2;
  elements.workspaceFilesPanel.hidden = !multiFile;
  elements.filesResizer.hidden = !multiFile;
  elements.workspace.classList.toggle("has-file-rail", multiFile);

  if (elements.changeFileSingle) {
    elements.changeFileSingle.hidden = multiFile;
  }

  const query = state.fileQuery.trim().toLocaleLowerCase("en-US");
  const visible = files.filter((file) => !query || file.path.toLocaleLowerCase("en-US").includes(query));
  elements.workspaceFilesCount.textContent = query ? `${visible.length}/${files.length}` : String(files.length);
  elements.workspaceFiles.replaceChildren();

  if (!visible.length) {
    elements.workspaceFiles.append(element("p", "editor-sections-empty px-2 py-3 mb-0", "No files match this search."));
    return;
  }

  if (query) {
    for (const file of visible) {
      expandFolderPath(file.path);
    }
  }

  elements.workspaceFiles.append(renderFileTree(buildWorkspaceFileTree(visible), [], null, files));
}

function buildWorkspaceFileTree(files) {
  const root = { folders: new Map(), files: [] };

  for (const file of files) {
    insertWorkspaceFile(root, file.path.split("/").filter(Boolean), file);
  }

  return root;
}

function insertWorkspaceFile(node, parts, file) {
  if (parts.length === 1) {
    node.files.push({ name: parts[0], file });
    return;
  }

  const [head, ...rest] = parts;

  if (!node.folders.has(head)) {
    node.folders.set(head, { name: head, folders: new Map(), files: [] });
  }

  insertWorkspaceFile(node.folders.get(head), rest, file);
}

function expandFolderPath(fileName) {
  if (!fileName) {
    return;
  }

  const parts = fileName.split("/").filter(Boolean);
  let path = "";

  for (let index = 0; index < parts.length - 1; index += 1) {
    path = path ? `${path}/${parts[index]}` : parts[index];
    state.expandedFolders.add(path);
  }
}

function renderFileTree(node, folderPath = [], inheritedAddon = null, allFiles = []) {
  const list = element("ul", "editor-tree editor-file-tree list-unstyled p-0");
  const folders = [...node.folders.values()].sort((left, right) =>
    left.name.localeCompare(right.name, "en-US", { numeric: true, sensitivity: "base" })
  );
  const files = [...node.files].sort((left, right) =>
    left.name.localeCompare(right.name, "en-US", { numeric: true, sensitivity: "base" })
  );
  const items = [
    ...folders.map((folder) => ({ kind: "folder", folder })),
    ...files.map((file) => ({ kind: "file", file }))
  ];

  items.forEach((item, index) => {
    const li = element("li", `editor-tree-item editor-file-tree-item min-w-0${index === items.length - 1 ? " is-last" : ""}`);
    li.dataset.depth = String(folderPath.length);
    if (folderPath.length) {
      li.dataset.depthTone = String(((folderPath.length - 1) % 8) + 1);
    }

    if (item.kind === "folder") {
      const path = [...folderPath, item.folder.name].join("/");
      const open = state.expandedFolders.has(path);
      const folderFiles = allFiles.filter((file) => file.path === path || file.path.startsWith(`${path}/`));
      const sharedAddon = sharedAddonOwnership(folderFiles.map((file) => file.addon));
      const folderAddon = sharedAddon && folderFiles.some((file) => file.addon?.rootFolder === path)
        ? sharedAddon
        : null;
      const toggle = element("button", "editor-file-folder editor-interactive-surface w-100 min-w-0 text-start d-flex align-items-center gap-2");
      toggle.type = "button";
      toggle.dataset.workspaceFolder = path;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      const label = element("span", "d-flex align-items-center justify-content-between gap-2 min-w-0 flex-grow-1");
      label.append(element("span", "min-w-0 text-truncate", item.folder.name));
      if (folderAddon && folderAddon.id !== inheritedAddon?.id) {
        label.append(addonPill(folderAddon));
      }

      toggle.append(
        element("i", open ? "fa-solid fa-chevron-down" : "fa-solid fa-chevron-right"),
        label
      );
      toggle.addEventListener("click", () => {
        if (state.expandedFolders.has(path)) {
          state.expandedFolders.delete(path);
        } else {
          state.expandedFolders.add(path);
        }

        renderWorkspaceFiles();
      });
      li.append(toggle);
      if (open) {
        li.append(renderFileTree(
          item.folder,
          [...folderPath, item.folder.name],
          folderAddon ?? inheritedAddon,
          allFiles
        ));
      }
    } else {
      li.append(item.file.file.kind === "schematic"
        ? workspaceSchematicButton(item.file.file.entry, item.file.name, item.file.file.addon, inheritedAddon)
        : workspaceFileButton(item.file.file.session, item.file.name, item.file.file.addon, inheritedAddon));
    }

    list.append(li);
  });

  return list;
}

function setupSidebarResizer(config) {
  let drag = null;

  config.handle.addEventListener("pointerdown", (event) => {
    if (!desktopSidebarQuery.matches || event.button !== 0) {
      return;
    }

    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: config.panel.getBoundingClientRect().width
    };
    config.handle.setPointerCapture(event.pointerId);
    config.handle.classList.add("is-active");
    document.body.classList.add("is-resizing-sidebar");
    event.preventDefault();
  });

  config.handle.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    setSidebarWidth(config, drag.startWidth + event.clientX - drag.startX);
  });

  const stopDragging = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    drag = null;
    config.handle.classList.remove("is-active");
    document.body.classList.remove("is-resizing-sidebar");
  };
  config.handle.addEventListener("pointerup", stopDragging);
  config.handle.addEventListener("pointercancel", stopDragging);
  config.handle.addEventListener("lostpointercapture", stopDragging);

  config.handle.addEventListener("keydown", (event) => {
    if (!desktopSidebarQuery.matches) {
      return;
    }

    const currentWidth = config.panel.getBoundingClientRect().width;

    if (event.key === "ArrowLeft") {
      setSidebarWidth(config, currentWidth - 16);
    } else if (event.key === "ArrowRight") {
      setSidebarWidth(config, currentWidth + 16);
    } else if (event.key === "Home") {
      resetSidebarWidth(config);
    } else if (event.key === "End") {
      setSidebarWidth(config, sidebarWidthLimits(config).max);
    } else {
      return;
    }

    event.preventDefault();
  });

  config.handle.addEventListener("dblclick", () => resetSidebarWidth(config));
}

function setSidebarWidth(config, width) {
  const { min, max } = sidebarWidthLimits(config);
  const nextWidth = Math.min(Math.max(width, min), max);
  elements.workspace.style.setProperty(config.property, `${nextWidth}px`);
  updateSidebarResizerValue(config, nextWidth, min, max);
}

function resetSidebarWidth(config) {
  elements.workspace.style.removeProperty(config.property);
  window.requestAnimationFrame(() => updateSidebarResizerValue(config));
}

function sidebarWidthLimits(config) {
  const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const minimum = config.minRem * rootSize;
  const otherPanelsWidth = sidebarResizers
    .filter((candidate) => candidate !== config && !candidate.panel.hidden)
    .reduce((total, candidate) => total + candidate.panel.getBoundingClientRect().width, 0);
  const handlesWidth = sidebarResizers
    .filter((candidate) => !candidate.handle.hidden && getComputedStyle(candidate.handle).display !== "none")
    .reduce((total, candidate) => total + candidate.handle.getBoundingClientRect().width, 0);
  const roomBesideEditor = elements.workspace.getBoundingClientRect().width
    - otherPanelsWidth
    - handlesWidth
    - (20 * rootSize);
  const maximum = Math.max(minimum, Math.min(config.maxRem * rootSize, roomBesideEditor));

  return { min: minimum, max: maximum };
}

function updateSidebarResizerValues() {
  sidebarResizers.forEach((config) => updateSidebarResizerValue(config));
}

function updateSidebarResizerValue(config, width, min, max) {
  const limits = min === undefined || max === undefined ? sidebarWidthLimits(config) : { min, max };
  const currentWidth = width ?? config.panel.getBoundingClientRect().width;
  const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  config.handle.setAttribute("aria-valuemin", String(Math.round(limits.min)));
  config.handle.setAttribute("aria-valuemax", String(Math.round(limits.max)));
  config.handle.setAttribute("aria-valuenow", String(Math.round(currentWidth)));
  config.handle.setAttribute("aria-valuetext", `${(currentWidth / rootSize).toFixed(1)} rem`);
}

function setEditorNavigationDrawerOpen(expanded, { restoreFocus = true } = {}) {
  if (desktopSidebarQuery.matches) {
    return;
  }

  if (expanded === state.navigationDrawerOpen) {
    return;
  }

  if (expanded) {
    navigationOpener = document.activeElement;
  }

  if (expanded) {
    state.navigationPanel = defaultEditorNavigationPanel();
  }

  state.navigationDrawerOpen = expanded;
  renderEditorNavigation();
  updateGuiPreviewLauncher();

  if (expanded) {
    elements.navigationClose.focus({ preventScroll: true });
  } else if (restoreFocus) {
    navigationOpener?.focus?.({ preventScroll: true });
  }
}

function setEditorNavigationPanel(panel) {
  if (!["files", "sections"].includes(panel) || desktopSidebarQuery.matches) {
    return;
  }

  state.navigationPanel = panel;
  renderEditorNavigation();
}

function handleEditorNavigationTabKeydown(event) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
    return;
  }

  const tabs = [...elements.navigationTabButtons].filter((button) => !button.hidden);
  const currentIndex = tabs.indexOf(event.currentTarget);

  if (currentIndex < 0) {
    return;
  }

  const nextIndex = event.key === "Home"
    ? 0
    : event.key === "End"
      ? tabs.length - 1
      : (currentIndex + (event.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length;
  const next = tabs[nextIndex];
  event.preventDefault();
  setEditorNavigationPanel(next.dataset.editorNavigationTab);
  next.focus();
}

function defaultEditorNavigationPanel() {
  return state.editorMode === "source" || state.activeSchematicPath ? "files" : "sections";
}

function renderEditorNavigation() {
  const mobileNavigation = !desktopSidebarQuery.matches;
  const focusedControl = elements.controls.contains(document.activeElement) ? document.activeElement : null;
  const available = mobileNavigation || state.editorMode !== "source" || state.workspace?.files.length > 1;

  if (!available) {
    state.navigationDrawerOpen = false;
  }

  const expanded = available && (mobileNavigation ? state.navigationDrawerOpen : true);
  elements.headerNavigation.hidden = !mobileNavigation;
  elements.navigationToggle.hidden = !mobileNavigation;
  elements.navigationToggle.setAttribute("aria-expanded", String(expanded));
  elements.navigationToggle.setAttribute(
    "aria-label",
    `${expanded ? "Hide" : "Show"} editor navigation`
  );
  elements.navigationToggle.title = `${expanded ? "Hide" : "Show"} editor navigation`;

  elements.workspace.classList.toggle("is-navigation-open", mobileNavigation && expanded);
  elements.navigation.toggleAttribute("inert", !expanded);
  elements.navigation.setAttribute("aria-hidden", String(!expanded));
  elements.navigation.setAttribute("role", mobileNavigation ? "dialog" : "navigation");

  if (mobileNavigation && expanded) {
    elements.navigation.setAttribute("aria-modal", "true");
  } else {
    elements.navigation.removeAttribute("aria-modal");
  }

  elements.navigationBackdrop.hidden = !mobileNavigation || !expanded;
  document.body.classList.toggle("editor-navigation-open", mobileNavigation && expanded);

  const filesAvailable = elements.workspace.classList.contains("has-file-rail")
    || (mobileNavigation && state.editorMode === "source");
  const sectionsAvailable = state.editorMode !== "source" && !state.activeSchematicPath;
  const tabsAvailable = mobileNavigation && filesAvailable && sectionsAvailable;
  const activePanel = tabsAvailable
    ? state.navigationPanel
    : filesAvailable ? "files" : "sections";
  elements.navigationTabs.hidden = !tabsAvailable;

  elements.navigationTabButtons.forEach((button) => {
    const active = button.dataset.editorNavigationTab === activePanel;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  elements.navigationTabs.dataset.editorNavigationPanel = activePanel;

  elements.workspaceFilesPanel.hidden = !filesAvailable || (mobileNavigation && activePanel !== "files");
  elements.sidebar.hidden = !sectionsAvailable || (mobileNavigation && activePanel !== "sections");

  for (const [panel, tabId] of [
    [elements.workspaceFilesPanel, "editor-navigation-files-tab"],
    [elements.sidebar, "editor-navigation-sections-tab"]
  ]) {
    if (tabsAvailable) {
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tabId);
    } else {
      panel.removeAttribute("role");
      panel.removeAttribute("aria-labelledby");
    }
  }

  const controlsHost = mobileNavigation ? elements.sidebarControls : elements.headerControls;
  elements.headerControls.hidden = mobileNavigation;
  elements.sidebarControls.hidden = !mobileNavigation;
  elements.headerActions.classList.toggle("me-auto", mobileNavigation);
  elements.controls.classList.toggle("gap-2", mobileNavigation);
  elements.controls.classList.toggle("gap-3", !mobileNavigation);
  elements.settingsOpen.querySelector("span").classList.toggle("d-none", !mobileNavigation);

  if (elements.controls.parentElement !== controlsHost) {
    controlsHost.append(elements.controls);

    if (focusedControl) {
      const focusTarget = mobileNavigation && !expanded ? elements.navigationToggle : focusedControl;
      focusTarget.focus({ preventScroll: true });
    }
  }
}

function workspaceFileButton(session, name, addon, inheritedAddon) {
  const changeCount = session.document.changes.size;
  const button = element("button", "editor-workspace-file editor-interactive-surface w-100 min-w-0 text-start");
  button.type = "button";
  button.dataset.workspaceFile = session.fileName;
  button.classList.toggle("is-active", session === state.session && !state.activeSchematicPath);

  const heading = element("span", "d-flex align-items-center justify-content-between gap-2");
  heading.append(element("strong", "text-truncate", name));
  const badges = element("span", "d-inline-flex align-items-center flex-shrink-0 gap-1");

  if (addon && addon.id !== inheritedAddon?.id) {
    badges.append(addonPill(addon));
  }

  if (changeCount) {
    badges.append(sidebarChangeBadge(changeCount, pluralize(changeCount, "change")));
  }

  if (badges.childNodes.length) {
    heading.append(badges);
  }

  button.append(heading);
  button.setAttribute("aria-current", session === state.session && !state.activeSchematicPath ? "page" : "false");
  button.addEventListener("click", async () => {
    const focusNavigation = document.activeElement === button;
    const mobileNavigation = !desktopSidebarQuery.matches;
    const opened = await openWorkspaceFile(session.fileName, {
      focusFile: focusNavigation && !mobileNavigation
    });

    if (mobileNavigation && (opened || state.session === session)) {
      setEditorNavigationDrawerOpen(false, { restoreFocus: false });
      renderEditorMode({ focus: true });
    }
  });
  return button;
}

function workspaceSchematicButton(entry, name, addon, inheritedAddon) {
  const changed = state.workspace.changedSupportFiles.has(entry.path);
  const changeLabel = state.workspace.originalSupportEntries.has(entry.path) ? "replaced" : "added";
  const button = element("button", "editor-workspace-file editor-workspace-file--schematic editor-interactive-surface w-100 min-w-0 text-start");
  button.type = "button";
  button.dataset.workspaceSchematic = entry.path;
  button.classList.toggle("is-active", entry.path === state.activeSchematicPath);

  const heading = element("span", "d-flex align-items-center justify-content-between gap-2");
  const label = element("span", "d-flex align-items-center gap-2 min-w-0");
  label.append(
    element("i", "fa-solid fa-cubes flex-shrink-0"),
    element("strong", "text-truncate", name)
  );
  heading.append(label);
  const badges = element("span", "d-inline-flex align-items-center flex-shrink-0 gap-1");

  if (addon && addon.id !== inheritedAddon?.id) {
    badges.append(addonPill(addon));
  }

  if (changed) {
    badges.append(sidebarChangeBadge(1, changeLabel));
  }

  if (badges.childNodes.length) {
    heading.append(badges);
  }

  button.append(heading);
  button.setAttribute("aria-current", entry.path === state.activeSchematicPath ? "page" : "false");
  button.addEventListener("click", async () => {
    await openWorkspaceSchematic(entry.path);
  });
  return button;
}

function renderSchematicAddAction() {
  const target = schematicAddTarget();
  const existingLevels = target ? schematicLevelsInFolder(target.folder) : [];
  const allLevelsDefined = Number.isSafeInteger(target?.maxLevel)
    && existingLevels.filter((level) => level <= target.maxLevel).length >= target.maxLevel;
  elements.addSchematic.hidden = !target
    || !workspaceSchematicEditable(state.workspace, target.folder)
    || allLevelsDefined;
  elements.removeSchematic.hidden = !state.activeSchematicPath
    || !workspaceSchematicEditable(state.workspace, state.activeSchematicPath)
    || !schematicContextForPath(state.activeSchematicPath);
}

function openAddSchematicDialog() {
  const target = schematicAddTarget();

  if (!target) {
    announce("Couldn't find a schematic folder for this building.", true);
    return;
  }

  const existingLevels = schematicLevelsInFolder(target.folder);
  const suggestedLevel = suggestedSchematicLevel(existingLevels, target.maxLevel);
  state.addingSchematicTarget = target;
  elements.addSchematicForm.reset();
  elements.addSchematicLevel.max = target.maxLevel ?? "";
  elements.addSchematicLevel.value = String(suggestedLevel);
  elements.addSchematicDescription.textContent = target.maxLevel
    ? `This building has ${target.maxLevel} levels. The new schematic is used from its starting level until the next numbered schematic.`
    : "The new schematic is used from its starting level until the next numbered schematic.";
  elements.addSchematicHint.textContent = existingLevels.length
    ? `Current starting levels: ${formatLevelList(existingLevels)}. Levels without their own file use the most recent earlier schematic.`
    : "Start with level 1 so every building level has a design.";
  renderAddSchematicPath();
  elements.addSchematicDialog.showModal();
  elements.addSchematicLevel.focus();
}

function schematicAddTarget() {
  if (!state.workspace || !schematicPreviewsEnabled(state.workspace)) {
    return null;
  }

  if (state.activeSchematicPath) {
    return schematicContextForPath(state.activeSchematicPath);
  }

  const folder = schematicFolderForBuilding(state.session?.fileName, state.schema?.id);

  if (!folder) {
    return null;
  }

  return {
    folder,
    maxLevel: configuredBuildingMaxLevel(state.effectiveIndex ?? state.session.document.index)
  };
}

function schematicContextForPath(path) {
  const normalized = String(path ?? "").replaceAll("\\", "/");
  const match = /^((?:.*\/)?schematics\/(structures|turrets)\/([^/]+))\/([1-9]\d*)\.(?:schematic|schem)$/i.exec(normalized);

  if (!match) {
    return null;
  }

  const markerIndex = match[1].toLocaleLowerCase("en-US").lastIndexOf("/schematics/");
  const root = markerIndex < 0 ? "" : match[1].slice(0, markerIndex);
  const familyFolder = match[2].toLocaleLowerCase("en-US") === "turrets" ? "Turrets" : "Structures";
  const configPath = [root, familyFolder, `${match[3]}.yml`].filter(Boolean).join("/");
  const config = state.workspace.files.find((session) =>
    session.fileName.toLocaleLowerCase("en-US") === configPath.toLocaleLowerCase("en-US")
  );

  return {
    folder: match[1],
    level: Number.parseInt(match[4], 10),
    config,
    maxLevel: config ? configuredBuildingMaxLevel(config.document.index) : null
  };
}

function schematicLevelsInFolder(folder) {
  const prefix = `${folder.toLocaleLowerCase("en-US")}/`;

  return workspaceSchematicFiles(state.workspace).flatMap((entry) => {
    const normalized = entry.path.replaceAll("\\", "/");

    if (!normalized.toLocaleLowerCase("en-US").startsWith(prefix)) {
      return [];
    }

    const relative = normalized.slice(folder.length + 1);
    const match = /^([1-9]\d*)\.(?:schematic|schem)$/i.exec(relative);

    return match ? [Number.parseInt(match[1], 10)] : [];
  }).sort((left, right) => left - right);
}

function suggestedSchematicLevel(existingLevels, maxLevel) {
  if (!existingLevels.length) {
    return 1;
  }

  if (Number.isSafeInteger(maxLevel)) {
    for (let level = 1; level <= maxLevel; level += 1) {
      if (!existingLevels.includes(level)) {
        return level;
      }
    }

    return maxLevel;
  }

  return existingLevels.at(-1) + 1;
}

function renderAddSchematicPath() {
  const target = state.addingSchematicTarget;

  if (!target) {
    return;
  }

  const level = elements.addSchematicLevel.value || "level";
  const extension = /\.(schematic|schem)$/i.exec(elements.addSchematicFile.files[0]?.name ?? "")?.[1]
    ?.toLocaleLowerCase("en-US") ?? "schematic";
  elements.addSchematicPath.textContent = `${target.folder}/${level}.${extension}`;
}

function formatLevelList(levels) {
  if (levels.length === 1) {
    return String(levels[0]);
  }

  if (levels.length === 2) {
    return `${levels[0]} and ${levels[1]}`;
  }

  return `${levels.slice(0, -1).join(", ")}, and ${levels.at(-1)}`;
}

async function removeActiveSchematic() {
  const path = state.activeSchematicPath;
  const context = schematicContextForPath(path);

  if (!path || !context) {
    return;
  }

  if (!await confirmEditorAction({
    title: "Remove schematic?",
    message: `Remove ${path} from the edited ZIP? The original backup will remain unchanged.`,
    confirmLabel: "Remove schematic"
  })) {
    return;
  }

  try {
    setBusy(true, "Removing schematic…");
    removeWorkspaceSchematic(state.workspace, path);
    schematicPreview.invalidate();

    const remaining = workspaceSchematicFiles(state.workspace)
      .filter((entry) => schematicContextForPath(entry.path)?.folder.toLocaleLowerCase("en-US")
        === context.folder.toLocaleLowerCase("en-US"))
      .sort((left, right) =>
        schematicContextForPath(left.path).level - schematicContextForPath(right.path).level
      );
    const previous = remaining.filter((entry) => schematicContextForPath(entry.path).level < context.level).at(-1);
    const nextPath = previous?.path ?? remaining[0]?.path ?? "";

    if (nextPath) {
      state.activeSchematicPath = nextPath;
      renderWorkspace();
    } else {
      state.activeSchematicPath = "";
      await activateWorkspaceFile(context.config?.fileName ?? state.session.fileName);
    }

    announce(`Removed schematic ${path}.`, false, "Schematic removed");
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function openWorkspaceSchematic(path) {
  if (!schematicPreviewsEnabled(state.workspace)) {
    return;
  }

  const entry = workspaceSchematicFiles(state.workspace).find((candidate) => candidate.path === path);

  if (!entry) {
    announce("That schematic is no longer open.", true);
    return;
  }

  if (state.editorMode === "source") {
    const editor = await loadSourceEditor();

    if (!editorLocked() && !await editor.applyDraft({ announceUnchanged: false })) {
      return;
    }

    state.editorMode = "visual";
  }

  state.activeSchematicPath = path;
  commandPalette.remember(path, { schematic: true });
  renderWorkspace();
  scrollEditorToTop();
  if (!desktopSidebarQuery.matches) {
    setEditorNavigationDrawerOpen(false, { restoreFocus: false });
  }

  announce(`Opened ${path}.`, false, "Schematic opened");
}

async function renderActiveSchematic() {
  const entry = workspaceSchematicFiles(state.workspace)
    .find((candidate) => candidate.path === state.activeSchematicPath);

  if (!entry) {
    state.activeSchematicPath = "";
    return;
  }

  const context = schematicContextForPath(entry.path);
  const config = context?.config;
  const configIndex = config
    ? await effectiveIndexForSession(state.workspace, config, { templateProfileForKey })
      .catch(() => config.document.index)
    : null;

  if (state.activeSchematicPath !== entry.path) {
    return;
  }

  const messageMacros = config
    ? messageMacroContext(
      state.workspace,
      config,
      state.defaultLanguageOptions,
      state.defaultConfigOptions
    )
    : null;

  return schematicPreview.renderFile(entry, {
    workspace: state.workspace,
    configIndex,
    messageMacros
  });
}

async function openWorkspaceFile(path, detail = {}) {
  try {
    const opened = await editorContentNavigation.openFile(path, detail);

    if (opened) {
      announce(`Opened ${state.session.fileName}.`, false, "Config opened");
    }

    return opened;
  } catch (error) {
    announce(error.message, true);
    return false;
  }
}

async function setEditorMode(mode, { focus = false } = {}) {
  if (!["visual", "source"].includes(mode) || mode === state.editorMode || !state.session) {
    return;
  }

  let editor;

  try {
    setBusy(true, "Loading code editor…");
    editor = await loadSourceEditor();
  } catch {
    announce("Couldn't load the code editor. Check your connection and try again.", true, "Code editor unavailable");
    return;
  } finally {
    setBusy(false);
  }

  if (mode === "visual" && !editorLocked()
    && !await editor.applyDraft({ announceUnchanged: false })) {
    return;
  }

  state.editorMode = mode;
  setEditorNavigationDrawerOpen(false, { restoreFocus: false });
  renderEditorMode({ focus });
  scrollEditorToTop();
  window.requestAnimationFrame(scrollEditorToTop);
}

function renderEditorMode({ focus = false } = {}) {
  const sourceMode = state.editorMode === "source";
  const schematicMode = Boolean(state.activeSchematicPath);
  const locked = editorLocked();

  sourceEditor?.setReadOnly(locked);

  if (sourceMode && !sourceEditor.open(state.session, { focus })) {
    state.editorMode = "visual";
    return renderEditorMode();
  }

  if (!sourceMode) {
    if (!locked) {
      sourceEditor?.sync(state.session);
    }
  } else if (locked && state.recoveryCodeDraft?.fileName === state.session.fileName) {
    sourceEditor.restoreDraft(state.session, state.recoveryCodeDraft.source);
  }

  elements.workspace.classList.toggle("is-source-mode", sourceMode);
  elements.workspace.classList.toggle("is-schematic-mode", schematicMode);
  elements.sidebar.hidden = sourceMode || schematicMode;
  elements.sectionsResizer.hidden = sourceMode || schematicMode;
  elements.visualWorkspace.hidden = sourceMode;
  elements.sourceWorkspace.hidden = !sourceMode;
  elements.tools.hidden = schematicMode;
  elements.sectionContent.hidden = schematicMode || Boolean(state.activeWorkspaceView);
  elements.editorModeSwitch.hidden = schematicMode;
  elements.scroll.classList.toggle("overflow-auto", !sourceMode);
  elements.scroll.classList.toggle("overflow-hidden", sourceMode);
  elements.editorModeSwitch.dataset.editorModeCurrent = state.editorMode;
  elements.editorModeButtons.forEach((button) => {
    const active = button.dataset.editorMode === state.editorMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  if (!sourceMode && focus) {
    window.requestAnimationFrame(focusSectionHeading);
  }

  if (sourceMode && state.guiPreviewExpanded) {
    setGuiPreviewExpanded(false, { restoreFocus: false });
  }

  scheduleGuiPreviewLauncherUpdate();
  renderEditorNavigation();
}

function addGuiButtonAtSlot(slot) {
  const group = guiOptionsGroup();

  if (!group) {
    announce("This GUI doesn't have an options section for adding buttons.", true);
    return;
  }

  openMappingDialog(group, { guiSlot: slot });
}

function guiOptionsGroup() {
  const visit = (groups) => {
    for (const group of groups ?? []) {
      if (samePath(group.path, ["options"])) {
        return group;
      }

      const nested = visit(group.groups);

      if (nested) {
        return nested;
      }
    }

    return null;
  };
  const existing = visit(state.sections);

  if (existing) {
    return existing;
  }

  const type = unwrapNullable(typeAtPath(state.schema?.schema, ["options"]));

  if (type?.kind !== "mapping") {
    return null;
  }

  return {
    key: "options",
    label: "Options",
    path: ["options"],
    valueType: type.values,
    keyType: type.keys,
    requiredKeys: type.required ?? []
  };
}

let guiPreviewLauncherFrame = 0;

function scheduleGuiPreviewLauncherUpdate() {
  if (elements.guiPreview.hidden && !guiPreviewLauncherAvailable() && elements.guiPreviewLauncher.hidden) {
    return;
  }

  if (guiPreviewLauncherFrame) {
    return;
  }

  guiPreviewLauncherFrame = window.requestAnimationFrame(() => {
    guiPreviewLauncherFrame = 0;
    updateGuiPreviewLauncher();
  });
}

function updateGuiPreviewLauncher() {
  const headerBottom = state.guiPreviewExpanded || elements.guiPreview.hidden
    ? Number.NEGATIVE_INFINITY
    : elements.header.getBoundingClientRect().bottom;
  const slotStates = elements.guiPreview.hidden
    ? []
    : [...elements.guiPreviewGrid.querySelectorAll(".editor-inventory-slot")]
      .map((slot) => ({
        slot,
        behindHeader: slot.getBoundingClientRect().bottom <= headerBottom
      }));

  for (const { slot, behindHeader } of slotStates) {
    if (slot.classList.contains("is-behind-editor-header") !== behindHeader) {
      slot.classList.toggle("is-behind-editor-header", behindHeader);
    }
  }

  const showLauncher = guiPreviewLauncherAvailable()
    && !state.guiPreviewExpanded
    && (desktopSidebarQuery.matches || !state.navigationDrawerOpen);
  elements.guiPreviewLauncher.hidden = !showLauncher;
  elements.guiPreviewLauncher.setAttribute("aria-expanded", state.guiPreviewExpanded ? "true" : "false");
}

function guiPreviewLauncherAvailable() {
  return state.schema?.id === "guis/schema"
    && state.editorMode === "visual"
    && !state.activeSchematicPath
    && !state.activeWorkspaceView;
}

function setGuiPreviewExpanded(expanded, { restoreFocus = true } = {}) {
  if (expanded && (state.schema?.id !== "guis/schema" || state.editorMode !== "visual")) {
    return;
  }

  state.guiPreviewExpanded = expanded;

  if (!expanded) {
    state.guiSoundOpen = false;
  }

  elements.guiPreview.classList.toggle("is-expanded", expanded);
  elements.guiPreviewBackdrop.hidden = !expanded;
  elements.guiPreviewLauncher.setAttribute("aria-expanded", expanded ? "true" : "false");

  if (expanded) {
    elements.guiPreview.setAttribute("role", "dialog");
    elements.guiPreview.setAttribute("aria-modal", "true");
    elements.guiPreview.setAttribute("aria-label", "Expanded inventory preview");
  } else {
    elements.guiPreview.removeAttribute("role");
    elements.guiPreview.removeAttribute("aria-modal");
    elements.guiPreview.removeAttribute("aria-label");
  }

  const editable = workspaceEditable();

  if (state.session && state.schema?.id === "guis/schema" && !state.activeSchematicPath) {
    renderActiveWorkspaceView(editable);
    renderLockedWorkspace();
  }

  if (expanded) {
    elements.guiPreviewLauncher.hidden = true;
    elements.guiPreviewClose.focus();
  } else {
    updateGuiPreviewLauncher();

    if (restoreFocus && !elements.guiPreviewLauncher.hidden) {
      elements.guiPreviewLauncher.focus();
    }
  }
}

async function addOutpostPage() {
  const current = outpostPageDetails(state.session?.fileName);

  if (!current) {
    return;
  }

  try {
    const pages = matchingOutpostPages(current);
    const nextPage = Math.max(0, ...pages.map(({ details }) => details.page)) + 1;
    const extension = state.session.fileName.match(/\.yaml$/i) ? ".yaml" : ".yml";
    const path = `${current.directory}/${nextPage}${extension}`;
    const newline = state.session.document.lineEndings === "crlf"
      ? "\r\n"
      : state.session.document.lineEndings === "cr" ? "\r" : "\n";
    const source = [
      "(import):",
      "  outpost-page:",
      "    anchors: [ &base base ]",
      "",
      "options: { }",
      ""
    ].join(newline);

    createWorkspaceFile(state.workspace, path, source);
    await activateWorkspaceFile(path);
    announce(`Created outpost page ${nextPage}. Add stock buttons from its Options section.`, false, "Outpost page created");
  } catch (error) {
    announce(error.message, true);
  }
}

async function deleteOutpostPage() {
  const current = outpostPageDetails(state.session?.fileName);

  if (!current) {
    return;
  }

  const pages = matchingOutpostPages(current);

  if (pages.length <= 1) {
    announce("An outpost needs at least one page.", true);
    return;
  }

  if (!await confirmEditorAction({
    title: "Delete outpost page?",
    message: `Delete outpost page ${current.page}? Stock buttons on this page will be removed from the downloaded config.`,
    confirmLabel: "Delete page"
  })) {
    return;
  }

  try {
    removeWorkspaceFile(state.workspace, state.session.fileName);
    const remaining = matchingOutpostPages(current);
    let renumbered = false;
    remaining.forEach(({ session, details }, index) => {
      const page = index + 1;

      if (details.page === page) {
        return;
      }

      const extension = session.fileName.match(/\.yaml$/i) ? ".yaml" : ".yml";
      renameWorkspaceFile(state.workspace, session.fileName, `${current.directory}/${page}${extension}`);
      renumbered = true;
    });

    const nextPage = Math.min(current.page, remaining.length);
    const next = matchingOutpostPages(current).find(({ details }) => details.page === nextPage)?.session;
    await activateWorkspaceFile(next?.fileName ?? state.workspace.activePath);
    announce(`Deleted outpost page ${current.page}.${renumbered ? " Later pages were renumbered to keep the sequence continuous." : ""}`, false, "Outpost page deleted");
  } catch (error) {
    announce(error.message, true);
  }
}

function matchingOutpostPages(page) {
  return state.workspace.files
    .map((session) => ({ session, details: outpostPageDetails(session.fileName) }))
    .filter(({ details }) => details?.directory.toLocaleLowerCase("en-US") === page.directory.toLocaleLowerCase("en-US"))
    .sort((left, right) => left.details.page - right.details.page);
}

function outpostPageDetails(fileName) {
  const normalized = String(fileName ?? "").replaceAll("\\", "/");
  const match = /^(.*\/guis\/[^/]+\/structures\/outpost)\/([1-9]\d*)\.ya?ml$/i.exec(`/${normalized}`);

  if (!match) {
    return null;
  }

  return {
    directory: match[1].replace(/^\//, ""),
    page: Number(match[2])
  };
}

async function materializeEffectiveEntry(optionPath, label, { reveal = true } = {}) {
  const session = state.session;
  const entry = state.effectiveIndex?.byPath.get(pathKey(optionPath));
  const locked = !workspaceEditable();
  const isFinal = Boolean(entry?.annotations?.some((annotation) => annotation.id === "final"));

  if (locked || isFinal || !canMaterializeEffectiveEntry(entry)) {
    const generatedCall = entry?.generatedCallPath
      && state.session.document.index.byPath.get(pathKey(entry.generatedCallPath));

    if (generatedCall) {
      await navigateToOption(generatedCall.path);
      announce(`${label} uses shared values from "${entry.generatedBy}". Edit its input values here, or make the reused values independent first.`, true, "Shared value unavailable");
      return;
    }

    const parent = state.workspace.files.find((file) => file.fileName === entry?.origin);

    if (parent) {
      openWorkspaceFile(parent.fileName);
      announce(`Opened the shared template that defines ${label}.`, false, "Config opened");
    } else if (locked) {
      announce("Reconnect or start a new editing session before customizing inherited settings here.", true, "Session read-only");
    } else if (isFinal) {
      announce(`${label} is marked [final] by ${entry?.origin || "its parent template"} and cannot be overridden here.`, true, "Override disabled");
    } else {
      announce(`Open ${entry?.origin || "the shared template"} with this file to customize these shared settings safely.`, true);
    }

    return;
  }

  const source = entry.generated ? `the generated "${entry.generatedBy}" settings` : "a shared template";

  if (!await confirmEditorAction({
    title: "Customize inherited settings?",
    message: `Customize ${label} here? Its effective settings from ${source} will be copied into this file as an override.`,
    confirmLabel: "Customize here",
    confirmIcon: "fa-copy"
  })) {
    return;
  }

  if (state.session !== session || !workspaceEditable()) {
    return;
  }

  try {
    insertDocumentValue(session.document, optionPath, entry.source);
    session.exported = false;

    if (!reveal && state.activeWorkspaceView === "gui-studio") {
      guiStudio.focusOption(optionPath);
    }

    refreshAfterMutation(optionPath, { reveal });
    announce(`Created a local override for ${label}. You can now edit it without changing ${source}.`, false, "Local override created");
  } catch (error) {
    announce(error.message, true);
  }
}

function updateView({ query = state.query, mode = state.viewMode, focusSearch = false }) {
  const wasSpecialView = Boolean(state.activeWorkspaceView);
  state.query = query;
  state.viewMode = String(query).trim() ? "all" : mode;

  if (wasSpecialView && (String(query).trim() || state.viewMode !== "all")) {
    state.activeWorkspaceView = "";
  }

  const firstMatch = state.query ? firstMatchingFieldPath(state.sections, viewOptions()) : null;

  if (firstMatch) {
    state.activeWorkspaceView = "";
    expandOptionPath(firstMatch);
    const sectionKey = sectionKeyForPath(firstMatch, state.sections);

    if (sectionKey) {
      state.activeSection = sectionKey;
    }
  }

  const editable = workspaceEditable();

  if (wasSpecialView && !state.activeWorkspaceView) {
    renderWorkspaceViews();
    renderActiveWorkspaceView(editable);
  }

  ensureVisibleSection();
  renderViewControls();
  renderSections();
  renderActiveSection();
  scheduleGuiPreviewLauncherUpdate();

  if (state.query) {
    if (firstMatch) {
      revealOption(firstMatch, { highlight: true });
    } else {
      scrollEditorToSection();
    }
  } else {
    scrollEditorToSection();
  }

  if (focusSearch) {
    elements.search.focus();
  }
}

function renderViewControls() {
  elements.search.value = state.query;
  elements.clearSearch.hidden = !state.query;
  elements.viewModes.forEach((button) => {
    const active = button.dataset.viewMode === state.viewMode;

    if (button.dataset.viewMode === "customized") {
      button.hidden = !active && !hasComparableDefaults(state.sections, displayDefaults);
    }

    button.setAttribute("aria-pressed", String(active));
  });

  const visible = visibleSections();
  const count = visible.reduce((total, section) => total + section.visibleFieldCount, 0);
  const total = state.sections.reduce((sum, section) => sum + section.fieldCount, 0);
  elements.viewResults.textContent = state.query || state.viewMode !== "all"
    ? `${count.toLocaleString()} of ${total.toLocaleString()} settings`
    : `${total.toLocaleString()} settings`;
}

function displayDefaults(path) {
  return defaultOptionsForDisplay(state.schema, path);
}

function viewOptions() {
  return {
    query: state.query,
    mode: state.viewMode,
    changed: optionChanged,
    defaultOptions: displayDefaults
  };
}

function visibleSections() {
  return filterSections(state.sections, viewOptions());
}

function ensureVisibleSection() {
  const sections = visibleSections();

  if (!sections.some((section) => section.key === state.activeSection)) {
    state.activeSection = sections[0]?.key ?? "";
  }
}

function optionChanged(optionPath) {
  return state.session.document.changes.has(pathKey(optionPath))
    || documentAnchorChanged(state.session.document, optionPath)
    || documentAnnotationChanged(state.session.document, optionPath);
}

function collapseVisibleGroups() {
  const section = visibleSections().find((candidate) => candidate.key === state.activeSection);

  if (!section) {
    return;
  }

  for (const group of section.groups) {
    collectGroupPaths(group, state.collapsedGroups);
  }

  renderActiveSection();
}

function collectGroupPaths(group, target) {
  target.add(pathKey(group.path));
  group.groups.forEach((child) => collectGroupPaths(child, target));
}

function renderWarnings() {
  const relationshipWarnings = state.templatePresentation.relationships.warnings;
  const warnings = [
    ...state.session.document.warnings,
    ...relationshipWarnings,
    ...semanticSessionWarnings(state.session, state.schema),
    ...undefinedMessageMacroWarnings(state.session.document.index, state.messageMacros)
  ];
  elements.warnings.replaceChildren();
  elements.warnings.hidden = warnings.length === 0;

  for (const warning of warnings) {
    const item = element("div", "editor-warning d-flex align-items-start gap-2");
    const icon = element("i", "fa-solid fa-exclamation site-feedback-icon d-inline-flex align-items-center justify-content-center flex-shrink-0");
    icon.setAttribute("aria-hidden", "true");
    item.append(icon, document.createTextNode(warning));
    elements.warnings.append(item);
  }
}

function renderSections() {
  elements.sectionList.replaceChildren();
  const sections = visibleSections();

  if (!sections.length) {
    elements.sectionList.append(element("p", "editor-sections-empty px-2 py-3 mb-0", "No sections match this view."));
    return;
  }

  for (const section of sections) {
    const button = element("button", "editor-section editor-interactive-surface w-100 mw-100 min-w-0 overflow-hidden text-start d-flex align-items-center justify-content-between gap-2 align-self-stretch");
    button.type = "button";
    button.dataset.editorSectionKey = section.key;
    const active = !state.activeWorkspaceView && section.key === state.activeSection;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "true" : "false");
    button.append(element("span", "editor-section-label flex-grow-1 min-w-0 text-truncate", section.label));

    const badges = element("span", "d-inline-flex align-items-center flex-shrink-0 gap-1");
    const settingCount = element(
      "span",
      "editor-pill fw-bold text-nowrap editor-sidebar-badge editor-section-count d-inline-flex align-items-center justify-content-center overflow-hidden text-center",
      String(section.visibleFieldCount)
    );
    settingCount.title = pluralize(section.visibleFieldCount, "setting");
    const changeCount = sectionChangeCount(section);

    if (changeCount) {
      badges.append(sidebarChangeBadge(changeCount, `${pluralize(changeCount, "change")} in ${section.label}`));
    }

    badges.append(settingCount);
    button.append(badges);

    button.addEventListener("click", async () => {
      const focusNavigation = document.activeElement === button;
      const mobileNavigation = !desktopSidebarQuery.matches;
      const selected = await selectEditorSection(section.key, {
        focusSidebar: focusNavigation && !mobileNavigation,
        focusContent: focusNavigation && mobileNavigation
      });

      if (mobileNavigation && (selected || state.activeSection === section.key)) {
        setEditorNavigationDrawerOpen(false, { restoreFocus: false });
      }
    });
    elements.sectionList.append(button);
  }
}

function selectEditorSection(sectionKey, detail = {}) {
  return editorContentNavigation.selectSection(sectionKey, detail).catch((error) => {
    announce(error.message, true);
    return false;
  });
}

function commitSectionNavigation(sectionKey, {
  optionPath = [],
  alignGroup = false,
  resetView = false,
  focusSidebar = false,
  focusContent = false
} = {}) {
  const leavingSpecialView = Boolean(state.activeWorkspaceView);
  state.activeWorkspaceView = "";

  if (resetView) {
    state.query = "";
    state.viewMode = "all";
    expandOptionPath(optionPath);
    renderViewControls();
  }

  commandPalette.remember(state.session.fileName, { sectionKey, path: optionPath });
  state.activeSection = sectionKey;

  if (leavingSpecialView) {
    const editable = workspaceEditable();
    renderWorkspaceViews();
    renderActiveWorkspaceView(editable);
  }

  renderSections();
  renderActiveSection();
  scheduleGuiPreviewLauncherUpdate();

  if (optionPath.length) {
    revealOption(optionPath, { highlight: true, alignGroup });
  } else {
    scrollEditorToSection();
  }

  if (!focusSidebar && !focusContent) {
    return;
  }

  return () => {
    if (focusSidebar) {
      focusSectionButton(sectionKey);
    }

    if (focusContent) {
      focusSectionHeading();
    }
  };
}

function sectionChangeCount(section) {
  return [...state.session.document.changes.values()].filter((change) =>
    Array.isArray(change.path)
      && sectionKeyForPath(change.path, state.sections) === section.key
  ).length;
}

function renderActiveSection() {
  keepFocus(elements.form, renderSectionContent);
}

function renderSectionContent() {
  const section = visibleSections().find((candidate) => candidate.key === state.activeSection);
  elements.form.replaceChildren();
  elements.sectionActions.replaceChildren();

  if (!section) {
    const customized = state.viewMode === "customized";
    elements.sectionTitle.textContent = customized ? "No customized settings" : "No matching settings";
    elements.sectionKey.hidden = true;
    elements.sectionKey.textContent = "";
    elements.sectionSummary.textContent = customized
      ? "No values differ from known defaults. Choose All settings to see the full file."
      : "Try another search or settings view.";
    elements.sectionDescription.hidden = true;
    elements.formEmpty.hidden = customized;
    stickyGroupHeaders.refresh();
    return;
  }

  const sectionDeclaration = state.templatePresentation?.declarations.get(pathKey(section.path ?? []));
  elements.sectionTitle.textContent = sectionDeclaration
    ? `Entry template: ${sectionDeclaration.name}`
    : samePath(section.path ?? [], ["(module)"])
      ? "Parent template contract"
      : samePath(section.path ?? [], ["(import)"])
        ? "Parent templates"
        : section.label;
  const showKey = state.viewMode === "advanced"
    && section.key !== GENERAL_SECTION
    && Boolean(section.key);
  elements.sectionKey.hidden = !showKey;
  elements.sectionKey.textContent = showKey ? displaySettingPath(section.path?.length ? section.path : [section.key]) : "";
  appendSemanticBadges(elements.sectionTitle, section);
  elements.sectionSummary.textContent = section.visibleGroupCount
    ? `${pluralize(section.visibleFieldCount, "setting")} in ${pluralize(section.visibleGroupCount, "group")}`
    : pluralize(section.visibleFieldCount, "setting");
  const sectionDescription = displayHelpText([
    section.comments.join(" "),
    section.typeDescription,
    inheritancePolicyText(section.annotations)
  ]
    .filter(Boolean)
    .filter((part, index, all) => all.indexOf(part) === index)
    .join(" "));
  elements.sectionDescription.replaceChildren();
  appendDescriptionText(elements.sectionDescription, sectionDescription);
  elements.sectionDescription.hidden = !sectionDescription;

  if (section.entry && section.removal?.allowed) {
    elements.sectionActions.append(dangerButton(`Remove ${section.label}`, () => removeOption(section.path)));
  }

  if (section.entry && optionChanged(section.path)) {
    elements.sectionActions.prepend(undoButton("Undo this change", () => undoOption(section.path)));
  }

  if (section.entry && state.session.document.index.byPath.has(pathKey(section.path))) {
    elements.sectionActions.append(headerIconButton(
      `Edit inheritance rules for ${section.label}`,
      "fa-solid fa-shield-halved",
      () => openAnnotationDialog(section.path, section.label)
    ));
  }

  if (availableRankScopes(state.session.document.index).some((scope) => scope.id === section.key)) {
    const matrixBtn = button(
      "Permissions matrix",
      "fa-solid fa-shield-halved",
      "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2"
    );
    matrixBtn.addEventListener("click", () => {
      activateWorkspaceView("ranks-matrix", { focusContent: true, scope: section.key });
    });
    elements.sectionActions.append(matrixBtn);
  }

  for (const view of workspaceViewsForCurrentFile()) {
    if (view.id !== "schematic" && view.id !== "building-scaling") {
      continue;
    }

    const shortcut = button(
      view.label,
      view.icon,
      "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2"
    );
    shortcut.dataset.viewShortcut = view.id;
    shortcut.addEventListener("click", () => activateWorkspaceView(view.id, { focusContent: true }));
    elements.sectionActions.append(shortcut);
  }

  const sectionOverview = templateOwnerOverview(section.path);

  if (sectionOverview) {
    elements.form.append(sectionOverview);
  }

  if (showStructureControls(section)) {
    const addPanel = structureAddPanel(section);

    if (addPanel) {
      elements.form.append(addPanel);
    }
  }

  const directDraft = renderDirectMappingDraft(section);

  if (directDraft) {
    elements.form.append(directDraft);
  }

  renderOwnerContent(section, elements.form, 1);
  const reusableSettings = reusableSettingsNotice(section);

  if (reusableSettings) {
    elements.form.append(reusableSettings);
  }

  elements.formEmpty.hidden = section.visibleFieldCount > 0
    || showStructureControls(section);
  stickyGroupHeaders.refresh();
  renderLockedWorkspace();
}

function renderGroup(group, depth) {
  const wrapper = element("section", "editor-group position-relative");
  wrapper.style.setProperty("--editor-group-depth", String(depth));
  wrapper.dataset.optionPath = optionPathMarker(group.path);
  const groupKey = pathKey(group.path);
  const namedCall = state.templatePresentation?.namedCalls.get(groupKey);
  const declaration = state.templatePresentation?.declarations.get(groupKey);
  const importedTemplate = state.templatePresentation?.imports.get(groupKey);
  const groupLabel = group.label || labelForKey(String(group.path.at(-1) ?? ""));
  const groupHelp = [group.comments?.join(" "), group.typeDescription, inheritancePolicyText(group.annotations)]
    .filter(Boolean)
    .filter((part, index, all) => all.indexOf(part) === index);
  const collapsed = !state.query && state.collapsedGroups.has(groupKey);
  wrapper.classList.toggle("is-collapsed", collapsed);

  const header = element("div", "editor-group-header px-3");
  const headerRow = element("div", "editor-group-header-row d-flex align-items-center gap-2");
  const heading = element("div", "editor-group-heading min-w-0 flex-grow-1");
  const titleRow = element("div", "d-flex flex-wrap align-items-center gap-2 min-w-0");
  const title = element("h2", "editor-group-title editor-item-title mb-0 overflow-hidden fw-bold text-nowrap", namedCall
    ? `Generated settings from ${namedCall.name || "unresolved template"}`
    : declaration
      ? `Entry template: ${declaration.name}`
      : importedTemplate
        ? `Parent template: ${importedTemplate.name}`
        : groupLabel);
  titleRow.append(title);
  if (group.path.length && !namedCall) {
    titleRow.append(element("code", "editor-group-key d-block text-truncate", String(group.path.at(-1) ?? "")));
  }

  appendSemanticBadges(titleRow, group);
  heading.append(titleRow);
  headerRow.append(heading);
  wrapper.dataset.groupLabel = groupLabel;

  const actions = element("div", "editor-group-actions d-flex align-items-center gap-1 flex-shrink-0");

  if (optionChanged(group.path)) {
    actions.append(undoButton("Undo this change", () => undoOption(group.path)));
  }

  if (state.session.document.index.byPath.has(groupKey)) {
    actions.append(headerIconButton(
      `Edit inheritance rules for ${groupLabel}`,
      "fa-solid fa-shield-halved",
      () => openAnnotationDialog(group.path, groupLabel)
    ));
  }

  if (state.schema?.id === "guis/schema" && group.path.length === 2 && group.path[0] === "options") {
    actions.append(headerIconButton(
      `Open ${groupLabel} in GUI Studio`,
      "fa-solid fa-table-cells-large",
      () => {
        guiStudio.focusOption(group.path);
        activateWorkspaceView("gui-studio", { focusContent: true });
      }
    ));
  }

  if (group.removal?.allowed) {
    actions.append(dangerButton(`Remove ${group.label}`, () => removeOption(group.path), true));
  }

  const toggle = headerIconButton(
    collapsed ? `Expand ${group.label}` : `Collapse ${group.label}`,
    "fa-solid fa-chevron-down",
    () => {
      if (state.collapsedGroups.has(groupKey)) {
        state.collapsedGroups.delete(groupKey);
      } else {
        state.collapsedGroups.add(groupKey);
      }

      renderActiveSection();
    }
  );
  toggle.classList.add("editor-group-toggle");
  actions.append(toggle);
  headerRow.append(actions);
  header.append(headerRow);

  const help = groupHelp.length ? element("p", "editor-group-help mb-0 mt-1") : null;

  if (help) {
    appendDescriptionText(help, displayHelpText(groupHelp.join(" ")));
  }

  if (help) {
    header.append(help);
  }

  const meta = element("div", "editor-group-meta");
  const metaCopy = element("div", "min-w-0");

  if (group.keyEditable) {
    metaCopy.append(createMappingKeyControl({
      path: group.path,
      keyType: group.renameKeyType,
      value: group.path.at(-1),
      onRename: renameOption
    }));
  }

  if (metaCopy.childElementCount) {
    meta.append(metaCopy);
  } else {
    meta.hidden = true;
  }

  const content = element("div", "editor-group-content d-grid gap-3");
  content.hidden = collapsed;

  // Expanding a group renders the section again
  if (!collapsed) {
    renderGroupContent(group, content, depth);
  }

  wrapper.append(header, meta, content);
  return reusableSettingsNotice(group, wrapper) ?? wrapper;
}

function renderGroupContent(group, content, depth) {
  const overview = templateOwnerOverview(group.path);

  if (overview) {
    content.append(overview);
  }

  if (showStructureControls(group)) {
    const addPanel = structureAddPanel(group);

    if (addPanel) {
      content.append(addPanel);
    }
  }

  const directDraft = renderDirectMappingDraft(group);

  if (directDraft) {
    content.append(directDraft);
  }

  renderOwnerContent(group, content, depth + 1);
}

function renderOwnerContent(owner, container, groupDepth) {
  const fields = fieldsForOwner(owner);
  const projected = { ...owner, fields };

  for (const item of orderedOwnerContent(projected)) {
    if (item.kind === "group") {
      container.append(renderGroup(item.value, groupDepth));
      continue;
    }

    const index = fields.indexOf(item.value);
    container.append(renderField(item.value, index, fields, owner));
  }
}

function renderField(field, index, fields, owner) {
  const conditionalOutputs = isConditionalOutputGroup(owner);
  const changed = optionChanged(field.path);
  const previous = fields[index - 1];
  const next = fields[index + 1];
  const fallback = field.entry.key === "else";
  const profileDefault = defaultOptionForFile(state.schema, field.path);
  const defaultOption = defaultOptionForDisplay(state.schema, field.path);

  return renderOptionField({
    field: fieldForRendering(field),
    schemaId: state.schema?.id ?? "",
    changed,
    editable: workspaceEditable(),
    actions: {
      onChange: updateOption,
      onUndo: undoOption,
      onResetDefault: resetOptionToDefault,
      onRemove: removeOption,
      onRename: renameOption,
      onMoveUp: conditionalOutputs && previous && !fallback
        ? () => moveOption(field.path, -1)
        : null,
      onMoveDown: conditionalOutputs && next && (fallback || next.entry.key !== "else")
        ? () => moveOption(field.path, 1)
        : null,
      onAddMessageEffect: addMessageEffect,
      onEditAnnotations: openAnnotationDialog,
      onNavigateTemplate: navigateTemplateTarget
    },
    anchorActions: {
      reveal: revealAnchorDefinition,
      resolve: resolveAnchorSource,
      rename: renameAnchorDefinition,
      remove: removeAnchorDefinition,
      detach: detachAnchorReference,
      detachList: detachListAnchorReference,
      removeList: removeListAnchorDefinition,
      revealList: revealListAnchorDefinition,
      resolveList: resolveListAnchorSource,
      listNames: compatibleSequenceNames,
      create: openAnchorDialog,
      use: openUseSavedDialog
    },
    context: {
      templateContext: state.templatePresentation?.contextForEntry(field.entry) ?? null,
      templateDefinitions: state.templatePresentation?.definitions ?? [],
      anchorNames: reusableSettingsNamesBefore(field.entry),
      defaultOption,
      defaultSource: profileDefault?.source ?? "",
      originalSource: state.session.document.originalIndex?.byPath.get(pathKey(field.path))?.source ?? "",
      availableGuiSlots: field.entry.key === "slot" ? availableGuiSlots(state.guiPreview) : [],
      messageTokens: state.messageTokens,
      messageMacros: state.messageMacros
    }
  });
}

function fieldForRendering(field) {
  let rendered = fieldWithGuiPositionBounds(field);

  if (field.entry.key === "lore") {
    rendered = {
      ...rendered,
      entry: {
        ...rendered.entry,
        lorePreview: lorePreviewText(
          rendered.entry,
          state.effectiveIndex ?? state.session.document.index
        )
      }
    };
  }

  if (rendered.path.join("\0") === ["masswar", "disable-misc-upgrades"].join("\0")) {
    rendered = {
      ...rendered,
      type: {
        ...rendered.type,
        kind: "set",
        elements: {
          kind: "enum",
          typeName: "MiscUpgrade",
          values: miscUpgradeIds(state.workspace, state.defaultMiscUpgradeOptions),
          description: "Misc upgrade defined in misc-upgrades.yml."
        }
      }
    };
  }

  return rendered;
}

function fieldWithGuiPositionBounds(field) {
  if (state.schema?.id !== "guis/schema") {
    return field;
  }

  const bounds = guiPositionBounds(state.guiPreview?.type, field.entry.key);

  if (!bounds) {
    return field;
  }

  return {
    ...field,
    type: numberTypeWithBounds(field.type, bounds)
  };
}

function numberTypeWithBounds(type, bounds) {
  if (type?.kind === "nullable") {
    return { ...type, value: numberTypeWithBounds(type.value, bounds) };
  }

  if (type?.kind === "reference") {
    return { ...type, target: numberTypeWithBounds(type.target, bounds) };
  }

  if (type?.kind === "list" || type?.kind === "set") {
    return { ...type, elements: numberTypeWithBounds(type.elements, bounds) };
  }

  if (type?.kind === "union") {
    return {
      ...type,
      choices: type.choices.map((choice) => numberTypeWithBounds(choice, bounds))
    };
  }

  return type?.kind === "integer" ? { ...type, ...bounds } : type;
}

function fieldsForOwner(owner) {
  const namedCall = state.templatePresentation?.namedCalls.get(pathKey(owner.path ?? []));

  return (owner.fields ?? [])
    .filter((field) => !namedCall || field.entry.key !== "[fn]")
    .map((field) => {
      if (!namedCall) {
        return field;
      }

      const parameter = namedCall.definition?.parameters.includes(field.entry.key);

      return parameter
        ? {
          ...field,
          presentationLabel: field.entry.key
            .replace(/^<|>$/g, "")
            .replaceAll(/[-_]+/g, " ")
            .replace(/\b\w/g, (letter) => letter.toUpperCase())
        }
        : field;
    });
}

function templateOwnerOverview(ownerPath = []) {
  const presentation = state.templatePresentation;

  if (!presentation) {
    return null;
  }

  const cards = element("div", "d-grid gap-3");
  const named = presentation.namedCalls.get(pathKey(ownerPath));
  const declaration = presentation.declarations.get(pathKey(ownerPath));
  const imported = presentation.imports.get(pathKey(ownerPath));

  if (named) {
    cards.append(namedFunctionOverview(named));
  }

  if (declaration) {
    cards.append(entryTemplateOverview(declaration));
  }

  if (imported) {
    cards.append(importOverview(imported));
  }

  if (presentation.module && samePath(ownerPath, ["(module)"])) {
    cards.append(moduleOverview(presentation.module));
  }

  return cards.childElementCount ? cards : null;
}

function namedFunctionOverview(call) {
  const card = element("article", "editor-template-card rounded-3 p-3 d-grid gap-3");
  const header = element("div", "d-flex flex-wrap align-items-start justify-content-between gap-2");
  const copy = element("div", "min-w-0");
  copy.append(
    element("span", "editor-eyebrow", "Generated settings"),
    element("strong", "d-block mt-1", call.definition ? `Uses entry template ${call.name}` : `Unresolved entry template ${call.name || "unknown"}`),
    element("p", "editor-control-hint mb-0 mt-1", "These inputs are passed to the selected entry template.")
  );
  header.append(copy);
  if (call.definition) {
    const reveal = button("Show entry template", "fa-solid fa-arrow-up-right-from-square", "btn btn-sm btn-site-secondary");
    reveal.addEventListener("click", () => navigateTemplateTarget({ path: call.definition.entry.path }));
    header.append(reveal);
  }

  const names = [...new Set([...call.definitions.map((definition) => definition.name), call.name].filter(Boolean))];
  const select = element("select", "form-select editor-input editor-input--code");
  names.forEach((name) => select.append(selectOption(name, name)));
  select.value = call.name;
  select.addEventListener("change", () => updateOption(call.entry.path, `*${select.value}`, { literal: true }));
  card.append(header, labeledControl("Entry template", select));
  if (call.missing.length) {
    card.append(validationNotice(`Missing ${pluralize(call.missing.length, "input")}: ${call.missing.join(", ")}.`));
  }

  if (call.unknown.length) {
    card.append(validationNotice(`Unknown ${pluralize(call.unknown.length, "input")}: ${call.unknown.map((entry) => entry.key).join(", ")}.`));
  }

  if (call.generated.length) {
    card.append(generatedSettingsOverview(call.generated));
  }

  const syntax = element("details", "editor-advanced-syntax");
  syntax.append(element("summary", "", "Inspect KingdomsX function syntax"), element("code", "d-block mt-2", `${call.entry.key}: ${call.entry.source}`));
  card.append(syntax);
  return card;
}

function entryTemplateOverview(definition) {
  const card = element("article", "editor-template-card rounded-3 p-3 d-grid gap-3");
  const heading = element("div");
  heading.append(
    element("span", "editor-eyebrow", "Entry template"),
    element("p", "editor-control-hint mb-0 mt-1", "Entries using this template fill in these values in the order shown below.")
  );
  card.append(heading);
  const name = element("input", "form-control editor-input editor-input--code");
  name.value = definition.name;
  name.pattern = "[A-Za-z0-9_\\-]+";
  name.addEventListener("change", () => {
    if (!name.reportValidity() || name.value.trim() === definition.name) {
      return;
    }

    renameAnchorDefinition(definition.entry.path, name.value, definition.name);
  });
  card.append(labeledControl("Entry template name", name));
  const inputs = element("div", "d-flex flex-wrap gap-2");

  if (definition.parameters.length) {
    definition.parameters.forEach((name, index) => inputs.append(element(
      "span",
      "editor-pill fw-bold text-nowrap editor-template-chip d-inline-flex align-items-center",
      `${index + 1}. ${name.replace(/^<|>$/g, "")}`
    )));
  } else {
    inputs.append(element("span", "editor-control-hint", "No inputs"));
  }

  card.append(labeledControl("Inputs", inputs));
  const calls = element("div", "d-flex flex-wrap gap-2");
  definition.calls.forEach((call, index) => {
    const target = call.ownerPath ?? call.entry.path;
    const jump = button(`Use ${index + 1}`, "fa-solid fa-arrow-down", "btn btn-sm btn-site-secondary");
    jump.addEventListener("click", () => navigateTemplateTarget({ path: target }));
    calls.append(jump);
  });
  if (calls.childElementCount) {
    card.append(labeledControl(`${pluralize(definition.calls.length, "call site")}`, calls));
  } else {
    card.append(element("small", "editor-validation--warning", "Nothing in this file uses this template."));
  }

  return card;
}

function moduleOverview(module) {
  const card = element("article", "editor-template-card rounded-3 p-3 d-grid gap-3");
  card.append(
    element("span", "editor-eyebrow", "Parent template contract"),
    element("strong", "", `${pluralize(module.parameters.length, "input")} exposed to child configs`)
  );
  const list = element("div", "d-grid gap-2");

  for (const parameter of module.parameters) {
    const row = element("div", "editor-ghost-card rounded-2 p-2 d-flex flex-wrap align-items-center justify-content-between gap-2");
    const copy = element("span");
    copy.append(element("strong", "d-block", parameter.label), element("small", "editor-control-hint", `${parameter.type} · ${parameter.required ? "Required" : `Default: ${parameter.defaultValue}`}`));
    row.append(copy, element("span", "editor-pill fw-bold text-nowrap editor-template-chip d-inline-flex align-items-center", `${pluralize(parameter.usages.length, "use")}`));
    list.append(row);
  }

  card.append(list);
  if (module.consumers.length) {
    const consumers = element("div", "d-flex flex-wrap gap-2");
    module.consumers.forEach((consumer) => {
      const open = button(consumer.path, "fa-solid fa-arrow-up-right-from-square", "btn btn-sm btn-site-secondary");
      open.addEventListener("click", () => navigateTemplateTarget({ fileName: consumer.path }));
      consumers.append(open);
    });
    card.append(labeledControl("Child configs", consumers));
  }

  return card;
}

function importOverview(imported) {
  const card = element("article", "editor-template-card rounded-3 p-3 d-grid gap-3");
  const header = element("div", "d-flex flex-wrap align-items-start justify-content-between gap-2");
  const copy = element("div");
  copy.append(
    element("span", "editor-eyebrow", "Parent template"),
    element("strong", "d-block mt-1", imported.resolved ? imported.parentFileName : `${imported.name} could not be resolved`),
    element("p", "editor-control-hint mb-0 mt-1", imported.extend
      ? "Parent settings are inherited, then local settings extend or override them."
      : "Only explicitly imported values are used. The full parent settings are not extended.")
  );
  header.append(copy);
  if (imported.resolved) {
    const open = button("Open parent contract", "fa-solid fa-arrow-up-right-from-square", "btn btn-sm btn-site-secondary");
    open.addEventListener("click", () => navigateTemplateTarget({ fileName: imported.parentFileName, path: ["(module)"] }));
    header.append(open);
  }

  card.append(header);
  if (imported.parameters.length) {
    const status = element("div", "d-flex flex-wrap gap-2");

    for (const parameter of imported.parameters) {
      const supplied = imported.suppliedByName.has(parameter.name);
      const text = supplied ? `${parameter.label}: local value`
        : parameter.required ? `${parameter.label}: missing`
          : `${parameter.label}: parent default`;
      status.append(element("span", `editor-pill fw-bold text-nowrap editor-template-chip d-inline-flex align-items-center${!supplied && parameter.required ? " is-warning" : ""}`, text));
    }

    card.append(labeledControl("Template inputs", status));
  }

  if (imported.unknown.length) {
    card.append(validationNotice(`Unknown ${pluralize(imported.unknown.length, "input")}: ${imported.unknown.map((entry) => entry.key).join(", ")}.`));
  }

  if (imported.anchors.length) {
    card.append(element("small", "editor-control-hint", `${pluralize(imported.anchors.length, "named parent value")} available to import.`));
  }

  const effective = state.templatePresentation?.effectiveEntries ?? [];
  const inherited = effective.filter((entry) => entry.inherited);
  const local = effective.filter((entry) => !entry.inherited);

  if (effective.length) {
    const details = element("details", "editor-template-result");
    details.append(element("summary", "", `Effective config · ${pluralize(local.length, "local setting")} + ${pluralize(inherited.length, "inherited setting")}`));
    const list = element("div", "d-grid gap-1 mt-2");

    for (const entry of inherited.slice(0, 24)) {
      const row = element("div", "editor-ghost-card rounded-2 p-2 d-flex flex-wrap align-items-center justify-content-between gap-2");
      row.append(
        element("span", "", displaySettingPath(entry.path)),
        element("span", "editor-pill fw-bold text-nowrap editor-template-chip d-inline-flex align-items-center", `Inherited from ${entry.origin || imported.parentFileName}`)
      );
      list.append(row);
    }

    if (inherited.length > 24) {
      list.append(element("small", "editor-control-hint", `${inherited.length - 24} more inherited settings.`));
    }

    details.append(list);
    card.append(details);
  }

  return card;
}

function generatedSettingsOverview(entries) {
  const details = element("details", "editor-template-result");
  details.append(element("summary", "", `Generated result · ${pluralize(entries.length, "setting")}`));
  const list = element("dl", "editor-template-result-list d-grid gap-2 mt-2 mb-0");

  for (const entry of entries.slice(0, 12)) {
    list.append(
      element("dt", "", displaySettingPath(entry.path)),
      element("dd", "mb-0", String(parseSimpleLiteral(entry.source).value ?? entry.source))
    );
  }

  details.append(list);
  return details;
}

function validationNotice(message) {
  return element("small", "editor-validation--warning", message);
}

function labeledControl(label, control) {
  if (!control.matches("input.form-control, textarea.form-control, select.form-select")) {
    const root = element("div", "d-grid gap-1");
    root.append(element("span", "editor-subfield-label fw-bold", label), control);
    return root;
  }

  const root = element("div", "form-floating editor-floating");
  const id = control.id || nextControlId("editor-workspace-control");
  control.id = id;
  if (control.matches("input, textarea") && !control.placeholder) {
    control.placeholder = label;
  }

  const fieldLabel = element("label", "", label);
  fieldLabel.htmlFor = id;
  root.append(control, fieldLabel);
  return root;
}

function collectMessageTokens(workspace, loadedSchema) {
  const sources = [
    ...(workspace?.files ?? []).map((session) => session.document.currentText),
    ...(loadedSchema?.defaults ?? []).map((option) => option.source ?? "")
  ];
  const tokens = new Set(observedMessageReferences(sources));

  for (const session of workspace?.files ?? []) {
    for (const entry of session.document.index.entries) {
      if (entry.path.length >= 2 && entry.path.at(-2) === "variables") {
        tokens.add(`{$${entry.path.at(-1)}}`);
      }
    }
  }

  return [...tokens];
}

function showStructureControls(owner) {
  if (owner?.availableFields?.length) {
    return true;
  }

  return state.viewMode === "all" && !state.query && owner?.dynamicMapping;
}

function reusableSettingsNamesBefore(currentEntry) {
  return reusableSettingsDefinitionsBefore(currentEntry).map((entry) => parseAnchorName(entry.source));
}

function reusableSettingsNotice(owner, sharedGroup = null) {
  if (!owner.entry) {
    return null;
  }

  const name = parseAnchorName(owner.entry.source);

  if (!name) {
    return null;
  }

  const isFunction = owner.syntax?.kind === "function-declaration";

  if (isFunction) {
    return null;
  }

  const flow = element("div", "editor-reusable-flow d-grid min-w-0");
  const connector = element("span", "editor-reusable-flow-connector");
  connector.setAttribute("aria-hidden", "true");
  const notice = element("aside", "editor-reusable editor-surface-card rounded-3 p-3 d-grid gap-3");
  const summary = element("div", "d-flex align-items-start gap-3");
  const icon = element("span", "editor-reusable-icon place-items-center d-grid flex-shrink-0");
  icon.append(element("i", "fa-solid fa-link"));
  const copy = element("div", "editor-reusable-copy d-grid gap-1 min-w-0");
  const input = anchorNameControl(owner.entry, name);
  const controlId = input.id || nextControlId("editor-workspace-control");
  input.id = controlId;
  const relation = element("div", "editor-reusable-relation d-flex flex-wrap align-items-center gap-2 min-w-0");
  const label = element("label", "editor-reusable-name fw-bold", "Shared as:");
  label.htmlFor = controlId;
  relation.append(label, input);
  copy.append(
    element("span", "editor-eyebrow", "Shared group"),
    relation,
    element("p", "editor-reusable-help mb-0", `Compatible groups later in this file can link to this ${owner.label} group and stay in sync.`)
  );
  summary.append(icon, copy);
  const controls = element("div", "d-flex flex-wrap gap-2");
  const stop = element("button", "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2");
  stop.type = "button";
  stop.append(element("i", "fa-solid fa-link-slash"), document.createTextNode("Stop sharing"));
  stop.addEventListener("click", () => removeAnchorDefinition(owner.entry.path, name));
  controls.append(stop);
  notice.append(summary, controls);
  if (sharedGroup) {
    const valueWrapper = element("div", "editor-reusable-flow-value d-grid gap-2 min-w-0");
    valueWrapper.append(sharedGroup);
    flow.append(valueWrapper);
  }

  flow.append(connector, notice);
  return flow;
}

function anchorNameControl(entry, name) {
  const input = element("input", "form-control editor-input editor-input--code");
  input.value = name;
  input.pattern = "[A-Za-z0-9_\-]+";
  input.addEventListener("change", () => {
    if (!input.reportValidity() || input.value.trim() === name) {
      return;
    }

    renameAnchorDefinition(entry.path, input.value);
  });
  return input;
}

async function revealAnchorDefinition(aliasEntry, name) {
  const definition = findAnchorDefinition(aliasEntry, name);

  if (!definition) {
    const shared = state.effectiveIndex?.byPath.get(pathKey(aliasEntry.path));
    const parent = state.workspace.files.find((session) => session.fileName === shared?.sharedOrigin);

    if (parent && shared?.sharedDefinitionPath) {
      const opened = await openWorkspaceFile(parent.fileName, {
        targetPath: shared.sharedDefinitionPath,
        focusContent: contentTriggerOwnsFocus()
      });

      if (opened) {
        announce(`Showing shared value "${name}" in ${parent.fileName}.`, false, "Shared value located");
      }

      return;
    }

    const declaration = findImportedAnchorDeclaration(name);

    if (declaration) {
      navigateToOption(declaration.path);
      announce(`"${name}" is imported from ${shared?.sharedOrigin || "a shared template"}. Open that template with these files to view its original values.`);
      return;
    }

    announce(`Shared value "${name}" was not found earlier in this file.`, true);
    return;
  }

  refreshAfterMutation(definition.path, { reveal: true });
  announce(`Showing shared value "${name}".`, false, "Shared value located");
}

function renameAnchorDefinition(path, nextName, currentName = "") {
  try {
    renameDocumentAnchor(state.session.document, path, nextName, currentName);
    const name = nextName.trim();
    state.session.exported = false;
    refreshAfterMutation(path, { reveal: true });
    announce(`Renamed the shared value to "${name}" and updated every linked setting.`, false, "Shared value renamed");
  } catch (error) {
    announce(error.message, true);
  }
}

async function removeAnchorDefinition(path, name) {
  const warning = `Stop sharing "${name}"? Every linked setting will keep the same values as an independent copy.`;

  if (!await confirmEditorAction({
    title: "Stop sharing this value?",
    message: warning,
    confirmLabel: "Stop sharing"
  })) {
    return;
  }

  try {
    removeDocumentAnchor(state.session.document, path);
    state.session.exported = false;
    refreshAfterMutation(path, { reveal: true });
    announce(`Stopped sharing "${name}". Linked settings kept their current values as independent copies.`, false, "Sharing stopped");
  } catch (error) {
    announce(error.message, true);
  }
}

function detachAnchorReference(aliasEntry, name) {
  const definition = findAnchorDefinition(aliasEntry, name);

  try {
    if (definition) {
      detachDocumentAlias(state.session.document, aliasEntry.path, definition.path);
    } else {
      const shared = state.effectiveIndex?.byPath.get(pathKey(aliasEntry.path));

      if (shared?.sharedBy !== name || !shared.sharedDefinitionSource) {
        throw new Error(`Shared value "${name}" could not be loaded from its original definition.`);
      }

      detachDocumentAliasSource(
        state.session.document,
        aliasEntry.path,
        shared.sharedDefinitionSource,
        shared.sharedDefinitionIndent
      );
    }

    state.session.exported = false;
    refreshAfterMutation(aliasEntry.path, { reveal: true });
    announce(`Unlinked "${name}". This setting now has its own independent copy.`, false, "Value unlinked");
  } catch (error) {
    announce(error.message, true);
  }
}

function detachListAnchorReference(target, name) {
  try {
    detachDocumentSequenceItemAlias(
      state.session.document,
      target.path,
      target.itemIndex
    );
    state.session.exported = false;
    refreshAfterMutation(target.path, { reveal: true });
    announce(`Unlinked "${name}". This list item now has its own independent value.`, false, "Value unlinked");
  } catch (error) {
    announce(error.message, true);
  }
}

async function removeListAnchorDefinition(target, name) {
  if (!await confirmEditorAction({
    title: "Stop sharing this list item?",
    message: `Stop sharing "${name}"? Every linked list item will keep the same independent value.`,
    confirmLabel: "Stop sharing"
  })) {
    return;
  }

  try {
    removeDocumentSequenceItemAnchor(
      state.session.document,
      target.path,
      target.itemIndex
    );
    state.session.exported = false;
    refreshAfterMutation(target.path, { reveal: true });
    announce(`Stopped sharing "${name}". Linked list items kept independent copies.`, false, "Sharing stopped");
  } catch (error) {
    announce(error.message, true);
  }
}

function revealListAnchorDefinition(target, name) {
  const definition = sequenceItemAnchorDefinitions(
    state.session.document,
    target.path,
    target.itemIndex
  ).find((candidate) => candidate.name === name);

  if (!definition) {
    announce(`Shared value "${name}" was not found earlier in this file.`, true);
    return;
  }

  navigateToOption(definition.path);
  announce(`Showing the list that defines "${name}"${Number.isInteger(definition.itemIndex) ? ` at item ${definition.itemIndex + 1}` : ""}.`, false, "Shared value located");
}

function resolveListAnchorSource(target, name) {
  return sequenceItemAnchorDefinitions(
    state.session.document,
    target.path,
    target.itemIndex
  ).find((candidate) => candidate.name === name)?.source ?? "";
}

function compatibleSequenceNames(target) {
  return compatibleSequenceDefinitions(target.path, target.itemIndex)
    .map((definition) => definition.name);
}

function resolveAnchorSource(aliasEntry, name) {
  const definition = findAnchorDefinition(aliasEntry, name);

  if (definition) {
    return parseAnchoredValue(definition.source)?.value ?? "";
  }

  const shared = state.effectiveIndex?.byPath.get(pathKey(aliasEntry.path));

  if (shared?.sharedBy !== name || !shared.sharedDefinitionSource) {
    return "";
  }

  return parseAnchoredValue(shared.sharedDefinitionSource)?.value ?? "";
}

function openAnchorDialog(target, label) {
  state.anchorPath = target;
  elements.anchorEyebrow.textContent = "Create shared value";
  elements.anchorHeadingPrefix.textContent = "Share: ";
  elements.anchorHeadingSuffix.textContent = "";
  elements.anchorTarget.textContent = label;
  elements.anchorDescription.textContent = "Give this value a file-local name. Compatible settings later in the file can link to it and stay in sync.";
  elements.anchorNameLabel.textContent = "Shared value name";
  elements.anchorNameHint.textContent = "Use letters, numbers, underscores, or hyphens. The name is available later in this file.";
  elements.anchorCloseLabels.forEach((copy) => {
    copy.textContent = "Cancel";
  });
  elements.anchorCloseButtons.forEach((button) => {
    if (button.hasAttribute("aria-label")) {
      button.setAttribute("aria-label", "Close");
    }
  });
  elements.anchorSubmitLabel.textContent = "Create shared value";
  const path = Array.isArray(target) ? target : target.path;
  elements.anchorName.value = suggestedAnchorName(path);
  elements.anchorDialog.showModal();
  window.requestAnimationFrame(() => elements.anchorName.select());
}

function closeAnchorDialog() {
  elements.anchorDialog.close();
  state.anchorPath = null;
}

function openAnnotationDialog(path, label = labelForKey(path.at(-1))) {
  const entry = state.session.document.index.byPath.get(pathKey(path));

  if (!entry) {
    return;
  }

  const active = new Set((entry.annotations ?? []).map((annotation) => annotation.id));
  state.annotationPath = path;
  elements.annotationTarget.textContent = label;
  elements.annotationPolicies.forEach((input) => {
    input.checked = active.has(input.value);
  });
  elements.annotationDialog.showModal();
  window.requestAnimationFrame(() => elements.annotationPolicies[0]?.focus());
}

function closeAnnotationDialog() {
  elements.annotationDialog.close();
  state.annotationPath = null;
}

function saveAnnotationPolicies(event) {
  event.preventDefault();

  if (!state.annotationPath) {
    return;
  }

  const path = state.annotationPath;

  try {
    for (const input of elements.annotationPolicies) {
      setDocumentAnnotation(state.session.document, path, input.value, input.checked);
    }

    state.session.exported = false;
    closeAnnotationDialog();
    refreshAfterMutation(path, { reveal: true });
    announce("Saved the inheritance rules.", false, "Inheritance rules saved");
  } catch (error) {
    announce(error.message, true);
  }
}

function reusableSettingsDefinitionsBefore(currentEntry) {
  if (!currentEntry) {
    return [];
  }

  const definitions = new Map();
  const index = state.session.document.index;
  const targetShape = reusableValueShape(currentEntry, index);

  for (const { entry, name } of namedSettings(index)) {
    if (entry.line >= currentEntry.line) {
      break;
    }

    if (reusableValueShape(entry, index) !== targetShape) {
      continue;
    }

    if (state.schema?.schema
      && !reusableSettingsCompatible(state.schema.schema, entry.path, currentEntry.path)) {
      continue;
    }

    definitions.set(name, entry);
  }

  return [...definitions.values()];
}

function namedSettings(index) {
  if (!namedSettingsByIndex.has(index)) {
    namedSettingsByIndex.set(index, index.entries
      .filter((entry) => entry.syntax?.kind !== "function-declaration")
      .map((entry) => ({ entry, name: parseAnchorName(entry.source) }))
      .filter(({ name }) => name));
  }

  return namedSettingsByIndex.get(index);
}

function valueShapeLabel(entry) {
  const shape = reusableValueShape(entry, state.session.document.index);

  if (shape === "list") {
    return "list";
  }

  if (shape === "section") {
    return "section";
  }

  return "value";
}

function openUseSavedDialog(target, label) {
  const listTarget = !Array.isArray(target) && Number.isInteger(target?.itemIndex);
  const path = listTarget ? target.path : target;
  const entry = state.session.document.index.byPath.get(pathKey(path));
  const definitions = listTarget
    ? compatibleSequenceDefinitions(path, target.itemIndex)
    : reusableSettingsDefinitionsBefore(entry);

  if (!entry || !definitions.length) {
    announce("No compatible shared value is defined earlier in this file yet.", true, "Shared value unavailable");
    return;
  }

  state.useSavedPath = target;
  elements.useSavedTarget.textContent = label;
  elements.useSavedName.replaceChildren(...definitions.map((definition) => {
    const name = definition.name ?? parseAnchorName(definition.source);
    const shape = listTarget ? "list item" : valueShapeLabel(definition);

    return selectOption(`${name} · ${shape}`, name);
  }));
  elements.useSavedDialog.showModal();
  window.requestAnimationFrame(() => elements.useSavedName.focus());
}

function compatibleSequenceDefinitions(path, itemIndex) {
  const fieldType = unwrapNullable(typeAtPath(state.schema?.schema, path));
  const listType = ["list", "set"].includes(fieldType?.kind)
    ? fieldType
    : fieldType?.kind === "union"
      ? fieldType.choices?.map(unwrapNullable).find((choice) => ["list", "set"].includes(choice?.kind))
      : null;
  const elementType = unwrapNullable(listType?.elements);

  return sequenceItemAnchorDefinitions(state.session.document, path, itemIndex)
    .filter((definition) => sequenceDefinitionMatchesType(definition.source, elementType));
}

function sequenceDefinitionMatchesType(source, type) {
  if (!type || ["advanced", "string", "suggestion", "enum", "expression"].includes(type.kind)) {
    return parseSimpleLiteral(source).kind === "string";
  }

  const kind = parseSimpleLiteral(source).kind;

  if (type.kind === "boolean") {
    return kind === "boolean";
  }

  if (type.kind === "integer") {
    return kind === "integer";
  }

  if (type.kind === "decimal") {
    return kind === "integer" || kind === "decimal";
  }

  return false;
}

function closeUseSavedDialog() {
  elements.useSavedDialog.close();
  state.useSavedPath = null;
}

function useSavedSettings(event) {
  event.preventDefault();

  if (!state.useSavedPath || !elements.useSavedName.value) {
    return;
  }

  const target = state.useSavedPath;
  const listTarget = !Array.isArray(target) && Number.isInteger(target?.itemIndex);
  const path = listTarget ? target.path : target;
  const name = elements.useSavedName.value;

  try {
    if (listTarget) {
      reuseDocumentSequenceItemAnchor(state.session.document, path, target.itemIndex, name);
    } else {
      reuseDocumentAnchor(state.session.document, path, name);
    }

    state.session.exported = false;
    closeUseSavedDialog();
    refreshAfterMutation(path, { reveal: true });
    announce(`This setting is now linked to "${name}".`);
  } catch (error) {
    announce(error.message, true);
  }
}

function suggestedAnchorName(path) {
  const base = path.map((segment) => String(segment).toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, ""))
    .filter(Boolean)
    .join("-") || "reusable-settings";
  const existing = new Set(scanAnchorTokens(state.session.document.currentText)
    .filter((token) => token.kind === "anchor")
    .map((token) => token.name));

  if (!existing.has(base)) {
    return base;
  }

  let suffix = 2;

  while (existing.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}

function createReusableSettings(event) {
  event.preventDefault();

  if (!state.anchorPath || !elements.anchorName.reportValidity()) {
    return;
  }

  const target = state.anchorPath;
  const listTarget = !Array.isArray(target) && Number.isInteger(target?.itemIndex);
  const path = listTarget ? target.path : target;
  const name = elements.anchorName.value.trim();

  try {
    if (listTarget) {
      addDocumentSequenceItemAnchor(state.session.document, path, target.itemIndex, name);
    } else {
      addDocumentAnchor(state.session.document, path, name);
    }

    state.session.exported = false;
    closeAnchorDialog();
    refreshAfterMutation(path, { reveal: true });
    announce(`Created shared value "${name}".`, false, "Shared value created");
  } catch (error) {
    announce(error.message, true);
  }
}

function findAnchorDefinition(aliasEntry, name) {
  return state.session.document.index.entries
    .filter((entry) => entry.line < aliasEntry.line && parseAnchorName(entry.source) === name)
    .at(-1);
}

function findImportedAnchorDeclaration(name) {
  return state.session.document.index.entries.find((entry) =>
    entry.path.at(-1) === "anchors"
      && entry.path[0] === "(import)"
      && entry.collectionItems?.some((item) => parseImportedAnchor(item.source)?.localName === name)
  );
}

function renameOption(optionPath, nextKey) {
  if (!workspaceEditable()) {
    return null;
  }

  const conditionalOutput = isConditionalOutputPath(optionPath.slice(0, -1));
  const nextPath = applyDocumentTransaction(state.session.document, (document) => {
    const renamed = renameDocumentKey(document, optionPath, nextKey);

    if (conditionalOutput && renamed.at(-1) === "else") {
      const siblings = directChildren(document.index, renamed.slice(0, -1));
      moveDocumentMappingEntryToIndex(document, renamed, siblings.length - 1);
    }

    return renamed;
  });

  guiStudio.handleRenamePath(optionPath, nextPath);
  state.session.exported = false;
  refreshAfterMutation(nextPath, { reveal: !state.activeWorkspaceView });
  announce(`Renamed entry to ${labelForKey(nextKey)}.`, false, "Entry renamed");
  return nextPath;
}

function moveOption(optionPath, direction) {
  try {
    moveDocumentMappingEntry(state.session.document, optionPath, direction);
    state.session.exported = false;
    refreshAfterMutation(optionPath, { reveal: !state.activeWorkspaceView });
    announce(direction < 0 ? "Moved condition up." : "Moved condition down.", false, "Setting moved");
  } catch (error) {
    announce(error.message, true);
  }
}

async function updateOption(optionPath, replacement, { literal = false, reset = false, renderDelay = 0 } = {}) {
  const session = state.session;

  if (!session || !workspaceEditable()) {
    return false;
  }

  try {
    const warning = riskyChangeWarning(optionPath, replacement);

    if (warning && !await confirmEditorAction({
      title: "Apply this change?",
      message: `${warning}\n\nApply this change anyway?`,
      confirmLabel: "Apply change"
    })) {
      return false;
    }

    if (state.session !== session || !workspaceEditable()) {
      return false;
    }

    if (literal || reset) {
      replaceDocumentLiteral(session.document, optionPath, replacement, { reset });
    } else {
      replaceDocumentValue(session.document, optionPath, replacement);
    }

    session.exported = false;
    recordVisualHistory(visualHistoryFor(), session.document, optionPath);
    // An older copy left in the code editor would count as a pending code change
    sourceEditor?.sync(session);
    renderStatus();
    const refresh = ++mutationRefreshSequence;
    const section = state.activeSection;

    // A change event fires before focus reaches the next control
    window.setTimeout(() => afterFieldInput(() => {
      if (state.session === session && refresh === mutationRefreshSequence) {
        refreshAfterMutation(optionPath, { recordHistory: false, keepSection: state.activeSection !== section });
      }
    }), renderDelay);

    return true;
  } catch (error) {
    announce(error.message, true);
    return false;
  }
}

async function resetOptionToDefault(optionPath, defaultOption) {
  if (!await updateOption(optionPath, defaultOption.source, { reset: true })) {
    return;
  }

  const label = optionPath.map(labelForKey).join(" → ");
  announce(`Reset ${label} to its default value.`);
}

function addMessageEffect(optionPath, effect) {
  try {
    expandDocumentMessageEntry(state.session.document, optionPath, effect);
    state.session.exported = false;
    refreshAfterMutation(optionPath, { reveal: true });
    const label = effect === "actionbar" ? "action bar" : effect === "titles" ? "title" : "sound";
    announce(`Added a ${label} to this message.`, false, "Setting added");
  } catch (error) {
    announce(error.message, true);
  }
}

function riskyChangeWarning(path, replacement) {
  if (state.schema?.id !== "config") {
    return "";
  }

  const value = parseSimpleLiteral(replacement);
  const enabled = value.kind === "boolean" && value.value;
  const confirmOnEnable = new Set([
    pathKey(["debug"]),
    pathKey(["disable-debug-tracing"]),
    pathKey(["updates", "download"]),
    pathKey(["updates", "configs"]),
    pathKey(["updates", "synchronize-guis", "automatic"]),
    pathKey(["development-mode"])
  ]);
  const key = pathKey(path);

  if (key !== pathKey(["iSwearIKnowWhatTheFuckIAmDoingRightNow"])
    && (!enabled || !confirmOnEnable.has(key))) {
    return "";
  }

  // The experimental GUI synchronization warning belongs to the parent section
  const warningPaths = key === pathKey(["updates", "synchronize-guis", "automatic"])
    ? [path.slice(0, -1), path]
    : [path];

  return warningPaths.map((warningPath) => {
    const option = state.defaultConfigOptions.find((candidate) => pathKey(candidate.path) === pathKey(warningPath));

    if (!option?.comments?.length) {
      throw new Error(`The default config warning for "${warningPath.join(".")}" is unavailable. Reload the editor before changing this setting.`);
    }

    return option.comments.join(" ");
  }).join("\n\n");
}

function undoOption(optionPath) {
  if (!workspaceEditable()) {
    return;
  }

  if (documentAnnotationChanged(state.session.document, optionPath)) {
    undoDocumentAnnotationChange(state.session.document, optionPath);
    state.session.exported = false;
    refreshAfterMutation(optionPath, { reveal: !state.activeWorkspaceView });
    announce("Restored the previous inheritance rules.", false, "Change restored");
    return;
  }

  if (documentAnchorChanged(state.session.document, optionPath)) {
    undoDocumentAnchorRename(state.session.document, optionPath);
    state.session.exported = false;
    refreshAfterMutation(optionPath, { reveal: !state.activeWorkspaceView });
    announce("Restored the previous shared value name and linked settings.", false, "Change restored");
    return;
  }

  const change = state.session.document.changes.get(pathKey(optionPath));

  if (!change) {
    return;
  }

  try {
    if (change.kind === "renamed") {
      const originalPath = renameDocumentKey(state.session.document, optionPath, change.originalPath.at(-1), {
        rawKey: change.originalRawKey,
        track: false
      });
      state.session.document.changes.delete(pathKey(optionPath));

      if (change.previousChange) {
        state.session.document.changes.set(pathKey(originalPath), { ...change.previousChange, path: originalPath });
      }
    } else if (change.kind === "added") {
      removeDocumentEntry(state.session.document, optionPath);
    } else if (change.kind === "expanded-message") {
      undoDocumentMessageExpansion(state.session.document, optionPath);
    } else if (change.kind === "detached-alias") {
      undoDocumentAliasDetach(state.session.document, optionPath);
    } else if (change.kind === "anchor-added") {
      undoDocumentAnchorAddition(state.session.document, optionPath);
    } else if (change.kind === "anchor-removed") {
      undoDocumentAnchorRemoval(state.session.document, optionPath);
    } else if (change.kind === "reused-anchor") {
      undoDocumentAnchorReuse(state.session.document, optionPath);
    } else {
      replaceDocumentLiteral(state.session.document, optionPath, change.previousSource);
    }

    state.session.exported = false;
    refreshAfterMutation(optionPath);
  } catch (error) {
    announce(error.message, true);
  }
}

async function removeOption(optionPath, slotCount = 0) {
  const session = state.session;

  if (!session || !workspaceEditable()) {
    return;
  }

  const label = optionPath.map(labelForKey).join(" → ");

  if (!await confirmEditorAction({
    title: slotCount > 1 ? "Delete this shared button?" : "Remove this setting?",
    message: slotCount > 1
      ? `Deleting ${label} removes it from all ${slotCount} slots.`
      : `Remove ${label} from this file?`,
    confirmLabel: slotCount > 1 ? `Delete from all ${slotCount} slots` : "Remove setting"
  })) {
    return;
  }

  if (state.session !== session || !workspaceEditable()) {
    return;
  }

  try {
    removeDocumentEntry(session.document, optionPath);
    session.exported = false;
    refreshAfterMutation(optionPath);
    announce(`Removed ${label}.`, false, "Setting removed");
  } catch (error) {
    announce(error.message, true);
  }
}

function refreshAfterMutation(optionPath, { reveal = false, recordHistory = true, keepSection = false } = {}) {
  mutationRefreshSequence += 1;

  if (recordHistory) {
    recordVisualHistory(visualHistoryFor(), state.session.document, optionPath);
  }

  const previousActiveSection = state.activeSection;
  const previousSections = state.sections;

  if (reveal) {
    state.activeWorkspaceView = "";
    state.query = "";
    state.viewMode = "all";
    expandOptionPath(optionPath);
  }

  rebuildStructure();

  if (!keepSection) {
    const desiredSection = sectionKeyForPath(optionPath, state.sections)
      || sectionKeyForPath(optionPath, previousSections);

    state.activeSection = state.sections.some((section) => section.key === desiredSection)
      ? desiredSection
      : state.sections[0]?.key ?? "";
  }

  state.effectiveIndex = state.session.document.index;
  state.templatePresentation = buildTemplatePresentation({
    index: state.session.document.index,
    effectiveIndex: state.effectiveIndex,
    workspace: state.workspace,
    session: state.session
  });
  state.messageTokens = collectMessageTokens(state.workspace, state.schema);
  state.messageMacros = messageMacroContext(
    state.workspace,
    state.session,
    state.defaultLanguageOptions,
    state.defaultConfigOptions
  );

  renderWorkspace();
  refreshEffectivePreview();

  if (reveal) {
    revealOption(optionPath);
  } else if (!state.activeWorkspaceView && state.activeSection !== previousActiveSection) {
    scrollEditorToSection();
  }
}

function visualHistoryFor(session = state.session) {
  let history = visualHistories.get(session);

  if (!history) {
    history = createVisualHistory(session.document);
  }

  visualHistories.set(session, history);
  return history;
}

function synchronizeVisualHistory(session) {
  const history = ensureVisualHistory(visualHistories.get(session), session.document);
  visualHistories.set(session, history);
  return history;
}

function canUseVisualHistory() {
  return !editorBusy && !state.saving && !state.activeSchematicPath && workspaceEditable();
}

function renderVisualHistory() {
  const history = visualHistories.get(state.session);
  const disabled = !history || !canUseVisualHistory();
  elements.visualUndo.disabled = disabled || history.index === 0;
  elements.visualRedo.disabled = disabled || history.index === history.entries.length - 1;
}

function applyVisualHistory(direction) {
  if (!canUseVisualHistory()) {
    return;
  }

  const step = moveVisualHistory(visualHistoryFor(), direction);

  if (!step) {
    return;
  }

  restoreVisualHistory(state.session.document, step.snapshot);
  state.session.exported = false;
  const focused = document.activeElement;
  refreshAfterMutation(step.optionPath, { recordHistory: false });
  if (focused === elements.visualUndo && elements.visualUndo.disabled) {
    elements.visualRedo.focus({ preventScroll: true });
  } else if (focused === elements.visualRedo && elements.visualRedo.disabled) {
    elements.visualUndo.focus({ preventScroll: true });
  }

  announce(direction < 0 ? "Undid the last edit." : "Redid the last edit.", false, direction < 0 ? "Change undone" : "Change redone");
}

function refreshEffectivePreview() {
  const session = state.session;
  const sequence = ++effectivePreviewSequence;
  effectiveIndexForSession(state.workspace, session, { templateProfileForKey }).then((index) => {
    afterFieldInput(() => {
      if (sequence === effectivePreviewSequence && state.session === session) {
        renderEffectivePreview(session, index);
      }
    });
  }).catch(() => {
    if (sequence === effectivePreviewSequence && state.session === session) {
      state.effectiveIndex = session.document.index;
    }
  });
}

function renderEffectivePreview(session, index) {
  // Files without inherited or shared values already show everything
  if (state.effectiveIndex === session.document.index && sameEntries(index, session.document.index)) {
    return;
  }

  state.effectiveIndex = index;
  state.templatePresentation = buildTemplatePresentation({
    index: session.document.index,
    effectiveIndex: index,
    workspace: state.workspace,
    session
  });
  const editable = workspaceEditable();
  const views = workspaceViewsForCurrentFile();
  renderWorkspaceViews(views);

  if (state.activeWorkspaceView || state.guiPreviewExpanded) {
    renderActiveWorkspaceView(editable, views);
    return;
  }

  renderActiveSection();
}

function sameEntries(left, right) {
  return left.entries.length === right.entries.length
    && left.entries.every((entry, position) => {
      const other = right.entries[position];

      return entry.source === other.source
        && samePath(entry.path, other.path)
        && sameItems(entry.collectionItems ?? [], other.collectionItems ?? []);
    });
}

function sameItems(left, right) {
  return left.length === right.length && left.every((item, position) => item.source === right[position].source);
}

function expandOptionPath(optionPath) {
  for (let length = 1; length <= optionPath.length; length += 1) {
    state.collapsedGroups.delete(pathKey(optionPath.slice(0, length)));
  }
}

function scrollEditorToTop() {
  elements.scroll.scrollTo({ top: 0, behavior: "auto" });
}

function scrollEditorToSection() {
  const header = elements.sectionTitle.closest(".editor-section-header");

  if (!header) {
    scrollEditorToTop();
    return;
  }

  const scrollBounds = elements.scroll.getBoundingClientRect();
  const headerTop = header.getBoundingClientRect().top - scrollBounds.top + elements.scroll.scrollTop;
  const headerPosition = getComputedStyle(elements.header).position;
  const headerHeight = ["absolute", "fixed"].includes(headerPosition)
    ? elements.header.getBoundingClientRect().height
    : 0;
  const toolHeight = elements.tools.getBoundingClientRect().height;
  elements.scroll.scrollTo({
    top: Math.max(0, headerTop - headerHeight - toolHeight),
    behavior: "auto"
  });
}

function revealOption(optionPath, { highlight = false, immediate = false, alignGroup = false } = {}) {
  const reveal = () => {
    const target = findOptionTarget(elements.form, optionPath);

    if (!target) {
      scrollEditorToSection();
      return;
    }

    if (alignGroup && target.classList.contains("editor-group")) {
      stickyGroupHeaders.scrollToGroup(target, { instant: true });
    } else {
      target.scrollIntoView({
        behavior: highlight || editorPrefersReducedMotion() ? "instant" : "smooth",
        block: "center"
      });
    }

    if (highlight) {
      target.classList.add("is-search-hit");
      window.setTimeout(() => target.classList.remove("is-search-hit"), 1600);
    }

    stickyGroupHeaders.schedule();
  };

  if (immediate) {
    reveal();
  } else {
    window.requestAnimationFrame(reveal);
  }
}

function navigateToOption(optionPath, { alignGroup = false } = {}) {
  const sectionKey = sectionKeyForPath(optionPath, state.sections);
  const detail = { optionPath, alignGroup, resetView: true, focusContent: contentTriggerOwnsFocus() };

  if (sectionKey && (sectionKey !== state.activeSection || state.activeWorkspaceView)) {
    return selectEditorSection(sectionKey, detail);
  }

  commitSectionNavigation(state.activeSection, detail);
  return Promise.resolve(true);
}

async function navigateTemplateTarget({ fileName = state.session.fileName, path = [] } = {}) {
  const focusContent = contentTriggerOwnsFocus();

  if (fileName && fileName !== state.session.fileName) {
    return openWorkspaceFile(fileName, { targetPath: path, focusContent });
  }

  if (path.length) {
    return navigateToOption(path);
  }

  return false;
}

function contentTriggerOwnsFocus() {
  return document.activeElement instanceof Element
    && elements.sectionContent.contains(document.activeElement);
}

function focusWorkspaceFile(fileName) {
  const button = [...elements.workspaceFiles.querySelectorAll("[data-workspace-file]")]
    .find((candidate) => candidate.dataset.workspaceFile === fileName);
  button?.focus();
}

function focusSectionButton(sectionKey) {
  const button = [...elements.sectionList.querySelectorAll("[data-editor-section-key]")]
    .find((candidate) => candidate.dataset.editorSectionKey === sectionKey);
  button?.focus();
}

function focusSectionHeading() {
  const target = state.activeWorkspaceView === "gui-studio"
    ? elements.guiStudioTitle
    : state.activeWorkspaceView === "ranks-matrix"
      ? elements.ranksTitle
      : state.activeWorkspaceView === "building-scaling"
        ? elements.scalingTitle
        : state.activeWorkspaceView === "schematic"
          ? elements.schematicPreviewTitle
          : elements.sectionTitle;

  if (!target) {
    return;
  }

  const restoreTabIndex = target === elements.sectionTitle;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });

  if (restoreTabIndex) {
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
  }
}

function mappingSpec(group, { entryKey = "", guiSlot = null } = {}) {
  return mappingCreationSpec({
    schemaId: state.schema?.id,
    fileName: state.session?.fileName,
    group,
    entryKey,
    guiSlot
  });
}

function structureAddPanel(owner) {
  if (mappingSpec(owner).panel === "commands" && canAddMappingEntry(owner)) {
    return mappingAddPanel(owner);
  }

  if (owner.availableFields.length) {
    return availableSettingsPanel(owner);
  }

  if (owner.dynamicMapping && canAddMappingEntry(owner)) {
    return mappingAddPanel(owner);
  }

  return null;
}

function availableSettingsPanel(owner) {
  const preferred = [...owner.availableFields]
    .filter((option) => option.required || option.tier === "common")
    .sort((left, right) =>
      Number(Boolean(right.required)) - Number(Boolean(left.required))
      || left.label.localeCompare(right.label)
    )
    .slice(0, 6);
  const requiredMissing = owner.availableFields.filter((option) => option.required).length;
  const scope = owner.path?.length ? "section" : "file";

  const panel = element("aside", "editor-available editor-add-surface surface-panel rounded-3 p-3 p-xxl-4 d-flex flex-column flex-xxl-row align-items-xxl-center gap-3");
  const icon = element("span", "editor-mapping-add-icon place-items-center d-grid flex-shrink-0");
  icon.append(element("i", "fa-solid fa-sliders"));

  const copy = element("div", "min-w-0 flex-grow-1");
  copy.append(
    element("span", "editor-eyebrow", scope === "section" ? "More section settings" : "More settings"),
    element("h2", "editor-mapping-add-title mb-1 mt-1", `Add a setting to ${owner.label}`),
    element("p", "editor-mapping-add-help mb-0", availableSettingsHelp(owner, preferred, requiredMissing, scope))
  );
  if (preferred.length) {
    const quick = element("div", "editor-available-chips d-flex flex-wrap gap-1");

    for (const optionInfo of preferred) {
      const chip = element("button", "editor-pill fw-bold text-nowrap editor-chip-button editor-available-chip d-inline-flex align-items-center");
      chip.type = "button";
      chip.textContent = optionInfo.required ? `${optionInfo.label} · needed` : optionInfo.label;
      chip.title = availableSettingDescription(optionInfo);
      chip.addEventListener("click", () => addAvailableSetting(owner, optionInfo.key));
      quick.append(chip);
    }

    copy.append(quick);
  }

  const controls = element("div", "editor-available-controls d-grid gap-2 flex-shrink-0 w-100");
  const select = element("select", "form-select editor-input");
  select.append(selectOption("Choose another setting…", ""));

  for (const optionInfo of owner.availableFields) {
    const suffix = optionInfo.required ? " · needed" : "";
    select.append(selectOption(`${optionInfo.label}${suffix} · ${optionInfo.key}`, optionInfo.key));
  }

  if (owner.dynamicMapping && canAddMappingEntry(owner)) {
    const custom = selectOption("Custom named entry…", "__custom__");
    custom.dataset.customEntry = "true";
    select.append(custom);
  }

  const add = element("button", "btn btn-site-secondary w-100 d-inline-flex align-items-center justify-content-center gap-2");
  add.type = "button";
  add.disabled = true;
  add.append(element("i", "fa-solid fa-plus"), document.createTextNode("Add setting"));
  const updateAction = () => {
    if (select.selectedOptions[0]?.dataset.customEntry) {
      select.title = `Create a custom named setting inside ${owner.label}.`;
      add.lastChild.textContent = `Add to ${owner.label}`;
      add.disabled = false;
      return;
    }

    if (!select.value) {
      select.title = "Choose a setting to add.";
      add.lastChild.textContent = "Add setting";
      add.disabled = true;
      return;
    }

    const selected = owner.availableFields.find((candidate) => candidate.key === select.value);
    select.title = selected
      ? availableSettingDescription(selected)
      : "Add this setting, then edit it below.";
    add.lastChild.textContent = "Add setting";
    add.disabled = false;
  };
  select.addEventListener("change", updateAction);
  add.addEventListener("click", () => {
    if (select.selectedOptions[0]?.dataset.customEntry) {
      openMappingDialog(owner);
    } else if (select.value) {
      addAvailableSetting(owner, select.value);
    }
  });
  updateAction();
  controls.append(select, add);
  panel.append(addSurfaceIntro(icon, copy), controls);
  return panel;
}

function availableSettingDescription(option) {
  return option.description || `Add ${option.label}, then edit it below.`;
}

function availableSettingsHelp(owner, preferred, requiredMissing, scope) {
  if (requiredMissing) {
    return `${pluralize(requiredMissing, "needed setting")} ${requiredMissing === 1 ? "is" : "are"} still missing from ${owner.label}. Add ${requiredMissing === 1 ? "it" : "them"}, then edit below.`;
  }

  if (preferred.length) {
    return "Choose a common setting, or select another from the list.";
  }

  return scope === "section"
    ? "Choose a setting to add to this section."
    : "Choose a setting to add.";
}

function addAvailableSetting(owner, key, { reveal = true } = {}) {
  const setting = owner.availableFields.find((candidate) => candidate.key === key);

  if (!setting) {
    return;
  }

  if (state.session.document.index.byPath.has(pathKey(setting.path))) {
    refreshAfterMutation(setting.path, { reveal });
    announce(`${setting.label} is already present in this file.`);
    return;
  }

  try {
    const pluginDefault = defaultOptionForFile(state.schema, setting.path);

    if (unwrapNullable(setting.type)?.typeName === "MessageTitles") {
      const fields = MESSAGE_TITLE_STARTER_FIELDS.map(([fieldKey, starter]) => [
        fieldKey,
        defaultOptionForFile(state.schema, [...setting.path, fieldKey])?.source ?? starter
      ]);
      insertDocumentMapping(state.session.document, setting.path, fields);
    } else if (pluginDefault) {
      insertDocumentValue(state.session.document, setting.path, pluginDefault.source);
    } else {
      insertDocumentValue(state.session.document, setting.path, initialValueForType(setting.type));
    }

    state.session.exported = false;
    refreshAfterMutation(setting.path, { reveal });
    announce(`Added ${setting.label}.`, false, "Setting added");
  } catch (error) {
    announce(error.message, true);
  }
}

function mappingAddPanel(group) {
  const spec = mappingSpec(group);

  if (spec.panel === "commands") {
    return kingdomCommandsAddPanel(group);
  }

  const panel = element("aside", "editor-mapping-add editor-add-surface surface-panel rounded-3 p-3 p-xxl-4 d-flex flex-column flex-xxl-row align-items-xxl-center gap-3");
  const icon = element("span", "editor-mapping-add-icon place-items-center d-grid flex-shrink-0");
  icon.append(element("i", "fa-solid fa-layer-group"));
  const copy = element("div", "min-w-0 flex-grow-1");
  copy.append(
    element("span", "editor-eyebrow", spec.eyebrow),
    element("h2", "editor-mapping-add-title mb-1 mt-1", spec.title),
    element("p", "editor-mapping-add-help mb-0", spec.help || spec.blankHelp)
  );
  panel.append(addSurfaceIntro(icon, copy), mappingAddButton(group));
  return panel;
}

function kingdomCommandsAddPanel(group) {
  const available = availableKingdomCommands(group);
  const preferred = preferredKingdomCommands(available);
  const panel = element("aside", "editor-available editor-add-surface surface-panel rounded-3 p-3 p-xxl-4 d-flex flex-column flex-xxl-row align-items-xxl-center gap-3");
  const icon = element("span", "editor-mapping-add-icon place-items-center d-grid flex-shrink-0");
  icon.append(element("i", "fa-solid fa-terminal"));

  const copy = element("div", "min-w-0 flex-grow-1");
  copy.append(
    element("span", "editor-eyebrow", "Kingdoms commands"),
    element("h2", "editor-mapping-add-title mb-1 mt-1", "Add to Commands"),
    element("p", "editor-mapping-add-help mb-0", available.length
      ? "Choose a Kingdoms command to disable it, set a cooldown, or restrict it to certain worlds. Display names and aliases stay in the language file."
      : "All suggested Kingdoms commands are already listed below.")
  );
  if (preferred.length) {
    const quick = element("div", "editor-available-chips d-flex flex-wrap gap-1");

    for (const commandId of preferred) {
      const chip = element("button", "editor-pill fw-bold text-nowrap editor-chip-button editor-available-chip d-inline-flex align-items-center");
      chip.type = "button";
      chip.textContent = labelForKey(commandId);
      chip.title = `Add /k ${commandId}`;
      chip.addEventListener("click", () => addKingdomCommandEntry(group, commandId));
      quick.append(chip);
    }

    copy.append(quick);
  }

  const controls = element("div", "editor-available-controls d-grid gap-2 flex-shrink-0 w-100");
  const select = element("select", "form-select editor-input");
  select.append(selectOption(available.length ? "Choose a command…" : "Custom command…", ""));

  for (const commandId of available) {
    select.append(selectOption(`${labelForKey(commandId)} · ${commandId}`, commandId));
  }

  if (available.length) {
    const custom = selectOption("Custom command…", "__custom__");
    custom.dataset.customEntry = "true";
    select.append(custom);
  }

  const add = element("button", "btn btn-site-secondary w-100 d-inline-flex align-items-center justify-content-center gap-2");
  add.type = "button";
  add.disabled = !available.length;
  add.append(element("i", "fa-solid fa-plus"), document.createTextNode("Add to Commands"));

  const updateAction = () => {
    if (!available.length || select.selectedOptions[0]?.dataset.customEntry) {
      select.title = "Create a custom addon command entry.";
      add.lastChild.textContent = "Add custom command";
      add.disabled = false;
      return;
    }

    if (!select.value) {
      select.title = preferred.length
        ? "Use a common command, or choose another from this list."
        : "Choose a Kingdoms command to add.";
      add.lastChild.textContent = "Add to Commands";
      add.disabled = true;
      return;
    }

    select.title = `Add /k ${select.value}, then edit its disable, cooldown, and world settings.`;
    add.lastChild.textContent = "Add to Commands";
    add.disabled = false;
  };

  select.addEventListener("change", updateAction);
  add.addEventListener("click", () => {
    if (!available.length || select.selectedOptions[0]?.dataset.customEntry) {
      openMappingDialog(group);
    } else if (select.value) {
      addKingdomCommandEntry(group, select.value);
    }
  });
  updateAction();
  controls.append(select, add);
  panel.append(addSurfaceIntro(icon, copy), controls);
  return panel;
}

function addSurfaceIntro(icon, copy) {
  const intro = element("div", "d-flex align-items-start gap-3 min-w-0 flex-grow-1");
  intro.append(icon, copy);
  return intro;
}

function availableKingdomCommands(group) {
  const existing = new Set();

  for (const entry of state.session.document.index.entries) {
    if (entry.path.length === group.path.length + 1
      && group.path.every((segment, index) => entry.path[index] === segment)) {
      existing.add(entry.key);
    }
  }

  return KINGDOM_COMMANDS.filter((commandId) => !existing.has(commandId));
}

function preferredKingdomCommands(available) {
  const favorites = ["claim", "invite", "fly", "create", "admin", "home", "map", "nation"];

  return favorites.filter((commandId) => available.includes(commandId)).slice(0, 6);
}

function addKingdomCommandEntry(group, commandId) {
  const path = [...group.path, commandId];
  const spec = mappingSpec(group, { entryKey: commandId });

  if (state.session.document.index.byPath.has(pathKey(path))) {
    refreshAfterMutation(path, { reveal: true });
    announce(`${labelForKey(commandId)} is already in Commands.`);
    return;
  }

  try {
    insertMappingStarter(state.session.document, path, spec.starter, group.valueType);
    state.session.exported = false;
    refreshAfterMutation(path, { reveal: true });
    announce(spec.announcements.added, false, "Setting added");
  } catch (error) {
    announce(error.message, true);
  }
}

function mappingAddButton(group) {
  const spec = mappingSpec(group);
  const button = element("button", "btn btn-sm btn-site-secondary d-inline-flex align-items-center justify-content-center gap-2 flex-shrink-0");
  button.type = "button";
  button.append(
    element("i", "fa-solid fa-plus"),
    document.createTextNode(spec.actionLabel)
  );
  button.addEventListener("click", () => {
    if (spec.mode === "direct") {
      addDirectMappingEntry(group, spec);
    } else {
      openMappingDialog(group);
    }
  });
  return button;
}

function addDirectMappingEntry(group, spec) {
  const drafts = directMappingDraftsFor(state.session);
  const groupKey = pathKey(group.path);

  if (drafts.has(groupKey)) {
    document.querySelector(`[data-mapping-draft-key="${CSS.escape(groupKey)}"]`)?.focus();
    announce(spec.announcements.unfinished);
    return;
  }

  drafts.set(groupKey, { key: "", source: spec.starter.source });
  renderActiveSection();
  document.querySelector(`[data-mapping-draft-key="${CSS.escape(groupKey)}"]`)?.focus();
  announce(spec.announcements.started);
}

function directMappingDraftsFor(session) {
  let drafts = directMappingDrafts.get(session);

  if (!drafts) {
    drafts = new Map();
    directMappingDrafts.set(session, drafts);
  }

  return drafts;
}

function renderDirectMappingDraft(group) {
  const spec = mappingSpec(group);

  if (spec.mode !== "direct" || !state.session) {
    return null;
  }

  const session = state.session;
  const groupKey = pathKey(group.path);
  const draft = directMappingDrafts.get(session)?.get(groupKey);

  if (!draft) {
    return null;
  }

  const row = element("aside", "editor-option editor-ghost-card rounded-3 p-3 d-grid gap-3");
  row.dataset.mappingDraft = groupKey;
  const heading = element("div", "d-flex align-items-center justify-content-between gap-2");
  heading.append(element("strong", "", `Unfinished ${spec.noun}`));
  const cancel = element("button", "btn btn-sm btn-site-ghost", "Cancel");
  cancel.type = "button";
  cancel.dataset.mappingDraftCancel = groupKey;
  cancel.addEventListener("click", () => {
    directMappingDrafts.get(session)?.delete(groupKey);
    renderActiveSection();
    announce(spec.announcements.cancelled);
  });
  heading.append(cancel);

  const controls = element("div", "row g-3");
  const keyField = element("div", "col-12 col-lg-6 d-grid gap-1");
  const keyLabel = element("label", "form-label mb-0", spec.keyLabel);
  const keyInput = element("input", "form-control editor-input");
  keyInput.required = true;
  keyInput.spellcheck = false;
  keyInput.value = draft.key;
  keyInput.dataset.mappingDraftKey = groupKey;
  keyInput.setAttribute("aria-label", spec.keyLabel);
  const keyControl = configureMappingKeyInput(keyInput, group.keyType, group.key);
  keyInput.addEventListener("input", () => {
    draft.key = keyInput.value;
    keyInput.setCustomValidity("");
  });
  keyInput.addEventListener("change", () => {
    const key = keyInput.value.trim();
    keyInput.setCustomValidity(key ? "" : `Choose the ${spec.noun}.`);
    valueInput.setCustomValidity(valueInput.value.trim() ? "" : "Enter a value.");

    if (!keyInput.reportValidity() || !valueInput.reportValidity()) {
      return;
    }

    const path = [...group.path, key];

    if (session.document.index.byPath.has(pathKey(path))) {
      keyInput.setCustomValidity(`This ${spec.noun} already exists in this section.`);
      keyInput.reportValidity();
      return;
    }

    try {
      insertDocumentValue(session.document, path, draft.source);
      directMappingDrafts.get(session)?.delete(groupKey);
      session.exported = false;
      refreshAfterMutation(path, { reveal: true });
      announce(mappingSpec(group, { entryKey: key }).announcements.added, false, "Setting added");
    } catch (error) {
      keyInput.setCustomValidity(error.message);
      keyInput.reportValidity();
    }
  });
  keyField.append(keyLabel, keyControl, element("small", "editor-control-hint", spec.keyHelp));

  const valueField = element("div", "col-12 col-lg-6 d-grid gap-1");
  const valueLabel = element("label", "form-label mb-0", "Value");
  const valueInput = element("input", "form-control editor-input");
  const valueType = unwrapNullable(group.valueType);
  valueInput.type = ["integer", "decimal"].includes(valueType?.kind) ? "number" : "text";

  if (valueType?.kind === "integer") {
    valueInput.step = "1";
  }

  if (valueType?.kind === "decimal") {
    valueInput.step = "any";
  }

  if (valueType?.minimum !== undefined) {
    valueInput.min = String(valueType.minimum);
  }

  if (valueType?.maximum !== undefined) {
    valueInput.max = String(valueType.maximum);
  }

  valueInput.value = draft.source;
  valueInput.required = true;
  valueInput.dataset.mappingDraftValue = groupKey;
  valueInput.setAttribute("aria-label", "Value");
  valueInput.addEventListener("input", () => {
    draft.source = valueInput.value;
  });
  valueField.append(valueLabel, valueInput);
  controls.append(keyField, valueField);
  row.append(heading, controls);
  return row;
}

function openMappingDialog(group, { guiSlot = null } = {}) {
  state.mappingGroup = group;
  state.mappingGuiSlot = guiSlot;
  const spec = mappingSpec(group, { guiSlot });
  state.mappingTemplates = spec.templates && guiSlot === null ? mappingTemplates(group) : [];
  elements.mappingEyebrow.textContent = spec.eyebrow;
  elements.mappingDescriptionCopy.textContent = spec.descriptionCopy;
  elements.mappingParent.textContent = spec.parentLabel || group.path.map(labelForKey).join(" → ");
  elements.mappingDescription.hidden = false;
  elements.mappingTitle.textContent = spec.title;
  elements.mappingKeyLabel.textContent = spec.keyLabel || mappingKeyLabel(group.keyType);
  elements.mappingKey.value = "";
  elements.mappingKey.setCustomValidity("");
  configureMappingKeyInput(elements.mappingKey, group.keyType, group.key);
  elements.mappingTemplate.replaceChildren();
  if (state.mappingTemplates.length) {
    elements.mappingTemplate.append(selectOption(spec.blankLabel, ""));
  }

  for (const template of state.mappingTemplates) {
    elements.mappingTemplate.append(selectOption(`Duplicate "${labelForKey(template.key)}"`, template.key));
  }

  elements.mappingTemplateField.hidden = state.mappingTemplates.length === 0;
  elements.mappingShapeField.hidden = state.mappingGroup.valueType?.typeName !== "any";
  elements.mappingShape.value = "text";
  const creationHelp = state.mappingGuiSlot !== null
    ? `The new button will use inventory slot ${state.mappingGuiSlot}. You can change its position in the complete button settings afterward.`
    : state.mappingTemplates.length
      ? spec.templateHelp
      : spec.blankHelp || "The new entry begins with an editable value that you can change immediately afterward.";
  elements.mappingHint.textContent = [spec.keyHelp || mappingKeyHelp(group.keyType), creationHelp]
    .filter(Boolean)
    .join(" ");
  elements.mappingSubmit.querySelector("span").textContent = spec.submitLabel;
  elements.mappingSubmit.querySelector("i").className = "fa-solid fa-plus me-2";
  elements.mappingDialog.showModal();
  elements.mappingKey.focus();
}

function addMappingEntry(event) {
  event.preventDefault();

  if (!elements.mappingKey.reportValidity()) {
    return;
  }

  const key = elements.mappingKey.value.trim();
  const path = [...state.mappingGroup.path, key];
  const spec = mappingSpec(state.mappingGroup, { entryKey: key, guiSlot: state.mappingGuiSlot });

  if (!key) {
    return elements.mappingKey.focus();
  }

  if (spec.keyValidation === "condition" && !(spec.conditional && key === "else")) {
    const problem = expressionProblem(key, "condition");

    if (problem) {
      elements.mappingKey.setCustomValidity(problem);
      elements.mappingKey.reportValidity();
      return;
    }
  }

  if (state.session.document.index.byPath.has(pathKey(path))) {
    elements.mappingKey.setCustomValidity("An entry with this name already exists in this section.");
    elements.mappingKey.reportValidity();
    return;
  }

  elements.mappingKey.setCustomValidity("");

  try {
    const guiSlot = state.mappingGuiSlot;
    const template = state.mappingTemplates.find((entry) => entry.key === elements.mappingTemplate.value);

    if (spec.conditional) {
      insertDocumentConditionalValue(
        state.session.document,
        path,
        template?.source ?? initialMappingValue(state.mappingGroup.valueType)
      );
    } else if (template) {
      insertDocumentValue(state.session.document, path, template.source);
    } else {
      insertMappingStarter(state.session.document, path, spec.starter, state.mappingGroup.valueType);
    }

    state.session.exported = false;
    elements.mappingDialog.close();

    if (guiSlot !== null) {
      if (state.activeWorkspaceView === "gui-studio" && !state.guiPreviewExpanded) {
        guiStudio.focusOption(path, { slot: guiSlot });
        refreshAfterMutation(path, { reveal: false });
      } else {
        setGuiPreviewExpanded(false, { restoreFocus: false });
        refreshAfterMutation(path, { reveal: true });
      }
    } else {
      refreshAfterMutation(path, { reveal: !state.activeWorkspaceView });
    }

    announce(spec.announcements.added, false, "Setting added");
  } catch (error) {
    announce(error.message, true);
  }
}

function insertMappingStarter(document, path, starter, valueType) {
  if (starter?.kind === "source") {
    insertDocumentValue(document, path, starter.source);
  } else if (starter?.kind === "fields") {
    insertDocumentMapping(document, path, starter.fields);
  } else if (starter?.kind === "tree") {
    insertDocumentMappingTree(document, path, starter.fields);
  } else {
    insertDocumentValue(document, path, initialMappingValue(valueType));
  }
}

function initialMappingValue(type) {
  if (type?.typeName !== "any") {
    return initialValueForType(type);
  }

  if (elements.mappingShape.value === "mapping") {
    return "{}";
  }

  if (elements.mappingShape.value === "list") {
    return "[]";
  }

  if (elements.mappingShape.value === "boolean") {
    return "false";
  }

  if (elements.mappingShape.value === "number") {
    return "0";
  }

  return '""';
}

function canAddMappingEntry(group) {
  return Boolean(group.valueType);
}

function isConditionalOutputGroup(group) {
  return isConditionMappingGroup(group) && group.keyType.allowFallback;
}

function isConditionMappingGroup(group) {
  return group?.keyType?.kind === "expression" && group.keyType.language === "condition";
}

function isConditionalOutputPath(groupPath) {
  const visit = (owners) => {
    for (const owner of owners ?? []) {
      if (samePath(owner.path ?? [], groupPath)) {
        return isConditionalOutputGroup(owner);
      }

      const nested = visit(owner.groups);

      if (nested !== null) {
        return nested;
      }
    }

    return null;
  };

  return visit(state.sections) ?? false;
}

function mappingTemplates(group) {
  return state.session.document.index.entries.filter((entry) =>
    entry.path.length === group.path.length + 1
      && group.path.every((segment, index) => entry.path[index] === segment)
      && !/(?:^|\s)&[A-Za-z0-9_-]+/.test(entry.source)
  );
}

async function openPreview() {
  if (!state.workspace) {
    return;
  }

  if (sourceEditor?.hasDraftChanges()) {
    announce("Apply or discard the pending code changes before reviewing.", true, "Code changes pending");
    return;
  }

  try {
    setBusy(true, "Preparing review…");
    const workspace = state.workspace;
    elements.previewName.textContent = workspace.name;
    const changedSessions = workspace.files.filter(fileSessionHasChanges);
    const snapshot = reviewWarningSnapshot(changedSessions);
    const previewSession = changedSessions.includes(state.session) ? state.session : changedSessions[0];
    elements.previewFile.replaceChildren(...changedSessions.map((session) =>
      selectOption(
        `${session.fileName}${session.created ? " · new" : session.document.changes.size ? ` · ${pluralize(session.document.changes.size, "change")}` : ""}`,
        session.fileName
      )
    ));
    elements.previewFile.value = previewSession?.fileName ?? "";
    elements.previewFileField.hidden = changedSessions.length < 2;
    elements.previewSourceDetails.hidden = changedSessions.length === 0;
    if (previewSession) {
      await renderPreviewSource();
    }

    const changes = [
      ...workspaceFileChanges(workspace).map((change) => ({ ...change, fileName: change.path })),
      ...workspace.files.flatMap((session) =>
        describeChanges(session.document).map((change) => ({ ...change, fileName: session.fileName }))
      )
    ];
    const messagePaths = new Set(changes.filter((change) => change.messages).map((change) => change.fileName));
    const [macrosBefore, macrosAfter] = await Promise.all([
      messageMacrosByPath(messagePaths.size ? originalFiles(workspace) : [], messagePaths),
      messageMacrosByPath(workspace.files, messagePaths)
    ]);
    elements.previewChangesEmpty.hidden = changes.length > 0;
    elements.previewChanges.replaceChildren(...changes.map((change) => {
      const card = element("article", "editor-review-change editor-ghost-card rounded-3 p-3");
      const heading = element("div", "d-flex flex-wrap align-items-center gap-2");
      heading.append(
        element("span", "editor-pill fw-bold text-nowrap editor-review-change-kind d-inline-flex align-items-center", change.kind),
        element(
          "strong",
          "editor-small-heading",
          change.kind === "File" || change.kind === "Schematic"
            ? change.path
            : workspace.files.length > 1 ? `${change.fileName} → ${change.path}` : change.path
        )
      );
      card.append(heading, change.messages
        ? reviewMessageChange(change.messages, { before: macrosBefore.get(change.fileName), after: macrosAfter.get(change.fileName) })
        : reviewChangeSummary(change.summary));
      return card;
    }));

    const warnings = await collectWorkspaceWarnings(changedSessions);

    if (state.workspace !== workspace) {
      return;
    }

    const currentSnapshot = reviewWarningSnapshot(workspace.files.filter(fileSessionHasChanges));

    if (!matchesReviewWarningSnapshot({ snapshot: currentSnapshot }, snapshot)) {
      refreshReviewWarnings();
      return;
    }

    reviewWarningSequence += 1;
    reviewWarningCache = {
      snapshot,
      count: warnings.length
    };
    renderReviewWarningBadge(warnings.length);
    elements.previewWarningsPanel.hidden = warnings.length === 0;
    elements.previewWarnings.replaceChildren(...warnings.map((warning) =>
      element("li", "", workspace.files.length > 1 ? `${warning.fileName}: ${warning.message}` : warning.message)
    ));
    elements.previewDialog.showModal();
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
}

function originalFiles(workspace) {
  return workspace.files.map((session) => session.document.changes.size
    ? createFileSession(session.fileName, session.document.originalBytes)
    : session);
}

function reviewMessageChange({ before, after }, macros) {
  const comparison = element("div", "d-flex flex-column flex-sm-row gap-3 mt-2");

  for (const [label, value, context] of [["Before", before, macros.before], ["After", after, macros.after]]) {
    if (value) {
      const side = element("div", "w-100 min-w-0");
      side.append(element("span", "editor-subfield-label fw-bold", label), ...settingValueElements(value, context));
      comparison.append(side);
    }
  }

  return comparison;
}

function reviewChangeSummary(summary) {
  const paragraph = element("p", "mb-0 mt-1");

  for (const part of Array.isArray(summary) ? summary : [summary]) {
    paragraph.append(typeof part === "string"
      ? document.createTextNode(part)
      : element("code", "", part.value));
  }

  return paragraph;
}

async function renderPreviewSource() {
  const path = elements.previewFile.value || state.session?.fileName;
  const session = state.workspace?.files.find((candidate) => candidate.fileName === path);

  if (!session || !fileSessionHasChanges(session)) {
    return;
  }

  const editor = await loadPreviewSourceEditor();
  editor.setSource(session.document.currentText, {
    highlightedLines: changedSourceLineNumbers(session.document, { wholeFile: session.created })
  });
  if (elements.previewSourceDetails.open) {
    window.requestAnimationFrame(() => editor.requestMeasure());
  }
}

function cachedSessionSchema(session) {
  const cached = sessionSchemas.get(session);

  if (cached?.fileName === session.fileName && cached.index === session.document.index) {
    return { hit: true, schema: cached.schema };
  }

  return { hit: false, schema: null };
}

function semanticSessionWarnings(session, schema) {
  const { index } = session.document;
  const cached = semanticWarningsByIndex.get(index);

  if (cached && cached.schemaId === schema?.id) {
    return cached.warnings;
  }

  const sections = state.sectionsIndex === index && schema?.id === state.schema?.id
    ? state.sections
    : buildFormStructure(index, schema?.schema);
  const warnings = semanticWarnings({ index, schemaId: schema?.id, sections });
  semanticWarningsByIndex.set(index, { schemaId: schema?.id, warnings });
  return warnings;
}

function reviewWarningDefaults() {
  return { languageOptions: state.defaultLanguageOptions, configOptions: state.defaultConfigOptions };
}

function workspaceReviewWarnings(changedSessions) {
  const warnings = changedSessions.flatMap(({ session, schema }) => [
    ...session.document.warnings,
    ...semanticSessionWarnings(session, schema),
    ...crossFileWarnings(state.workspace, session, reviewWarningDefaults())
  ].map((message) => ({ fileName: session.fileName, message })));

  return [...warnings, ...warningsCausedInUnchangedFiles(state.workspace, reviewWarningDefaults())];
}

async function collectWorkspaceWarnings(changedSessions) {
  const analyses = await Promise.all(changedSessions.map(async (session) => {
    const cached = cachedSessionSchema(session);

    if (cached.hit) {
      return { session, schema: cached.schema };
    }

    const { fileName } = session;
    const { index } = session.document;
    const schema = await schemaForFile(fileName, index);

    if (session.fileName === fileName && session.document.index === index) {
      sessionSchemas.set(session, { fileName, index, schema });
    }

    return { session, schema };
  }));

  return workspaceReviewWarnings(analyses);
}

function reviewWarningSnapshot(changedSessions) {
  return {
    workspace: state.workspace,
    fileCount: state.workspace?.files.length ?? 0,
    defaultLanguageOptions: state.defaultLanguageOptions,
    defaultConfigOptions: state.defaultConfigOptions,
    sessions: changedSessions.map((session) => ({
      session,
      fileName: session.fileName,
      index: session.document.index
    }))
  };
}

function matchesReviewWarningSnapshot(cache, snapshot) {
  if (!cache) {
    return false;
  }

  const previous = cache.snapshot;

  return previous.workspace === snapshot.workspace
    && previous.fileCount === snapshot.fileCount
    && previous.defaultLanguageOptions === snapshot.defaultLanguageOptions
    && previous.defaultConfigOptions === snapshot.defaultConfigOptions
    && previous.sessions.length === snapshot.sessions.length
    && previous.sessions.every((entry, position) => {
      const next = snapshot.sessions[position];
      return entry.session === next.session
        && entry.fileName === next.fileName
        && entry.index === next.index;
    });
}

function renderReviewWarningBadge(count) {
  const hasWarnings = count > 0;
  const serverSave = Boolean(state.remoteSession) || state.workspace?.sourceKind === "example";
  elements.reviewButton.classList.toggle("has-warnings", hasWarnings);
  elements.reviewWarningBadge.hidden = !hasWarnings;
  elements.reviewWarningCount.textContent = hasWarnings ? String(count) : "";
  elements.reviewButton.setAttribute(
    "aria-label",
    hasWarnings ? `Review changes (${pluralize(count, "warning")})` : "Review changes"
  );

  if (hasWarnings) {
    elements.reviewButton.title = `${pluralize(count, "warning")} to check before ${serverSave ? "saving" : "downloading"}`;
  } else {
    elements.reviewButton.removeAttribute("title");
  }
}

function refreshReviewWarnings() {
  const workspace = state.workspace;
  const changedSessions = workspace ? workspace.files.filter(fileSessionHasChanges) : [];

  if (!changedSessions.length && !workspace?.removedFiles.size) {
    reviewWarningSequence += 1;
    reviewWarningCache = null;
    renderReviewWarningBadge(0);
    return;
  }

  const snapshot = reviewWarningSnapshot(changedSessions);

  if (matchesReviewWarningSnapshot(reviewWarningCache, snapshot)) {
    renderReviewWarningBadge(reviewWarningCache.count);
    return;
  }

  const resolvedSchemas = changedSessions.map((session) => ({
    session,
    ...cachedSessionSchema(session)
  }));

  if (resolvedSchemas.every((entry) => entry.hit)) {
    const warnings = workspaceReviewWarnings(resolvedSchemas);
    reviewWarningSequence += 1;
    reviewWarningCache = { snapshot, count: warnings.length };
    renderReviewWarningBadge(warnings.length);
    return;
  }

  const sequence = ++reviewWarningSequence;
  collectWorkspaceWarnings(changedSessions).then((warnings) => {
    if (sequence !== reviewWarningSequence || state.workspace !== workspace) {
      return;
    }

    const currentSnapshot = reviewWarningSnapshot(workspace.files.filter(fileSessionHasChanges));

    if (!matchesReviewWarningSnapshot({ snapshot: currentSnapshot }, snapshot)) {
      return;
    }

    reviewWarningCache = { snapshot, count: warnings.length };
    renderReviewWarningBadge(warnings.length);
  }).catch(() => {
    if (sequence !== reviewWarningSequence || state.workspace !== workspace) {
      return;
    }

    reviewWarningCache = null;
    renderReviewWarningBadge(0);
  });
}

async function saveCurrentWorkspace() {
  if (!state.workspace || state.workspace.sourceKind === "example"
    || editorBusy || state.saving || state.downloadingRecovery) {
    return;
  }

  renderSessionExpiry();
  const remoteIssue = remoteWorkspaceIssue();

  if (remoteIssue?.terminal) {
    openSessionEndedDialog();
    return;
  }

  if (remoteIssue) {
    announce(remoteIssue.message, true, remoteIssue.title);
    return;
  }

  const unfinishedRows = state.workspace.files.reduce(
    (count, session) => count + (directMappingDrafts.get(session)?.size ?? 0),
    0
  );

  if (unfinishedRows) {
    const action = state.remoteSession ? "saving" : "downloading";
    announce(`Finish or cancel ${pluralize(unfinishedRows, "unfinished item")} before ${action}.`, true);
    return;
  }

  if (sourceEditor?.hasDraftChanges()) {
    announce(`Apply the pending code changes before ${state.remoteSession ? "saving" : "downloading"}.`, true, "Code changes pending");
    return;
  }

  const remoteSave = Boolean(state.remoteSession);
  let applyTimeout = null;

  try {
    if (remoteSave) {
      saveOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (elements.previewDialog.open) {
        elements.previewDialog.close();
      }

      setSaving(true, "Checking configs…");
    } else {
      setBusy(true, "Checking configs…");
    }

    const changedSessions = state.workspace.files.filter(fileSessionHasChanges);
    const warnings = await collectWorkspaceWarnings(changedSessions);
    const action = state.remoteSession ? "save to the server" : "download";

    if (warnings.length && !await confirmEditorAction({
      title: remoteSave ? "Save with warnings?" : "Download with warnings?",
      message: `${pluralize(warnings.length, "warning")} still ${warnings.length === 1 ? "needs" : "need"} review. ${action[0].toLocaleUpperCase("en-US")}${action.slice(1)} anyway?`,
      confirmLabel: remoteSave ? "Save anyway" : "Download anyway"
    })) {
      return;
    }

    if (state.remoteSession) {
      const remoteSession = state.remoteSession;
      setSavingProgress("Preparing and encrypting configs…");
      const artifact = await workspaceDownloadArtifact(state.workspace);
      const bytes = new Uint8Array(await artifact.blob.arrayBuffer());
      setSavingProgress("Waiting for your Minecraft server to validate and apply the changes…");
      const revision = await remoteSession.save(bytes, state.workspace.remoteRevision);
      await clearRemoteDraft(state.draftRecovery);
      acceptRemoteWorkspaceSave(state.workspace, bytes, revision);
      // Older steps describe their changes against the version before this save
      state.workspace.files.forEach((session) => visualHistories.delete(session));
      synchronizeVisualHistory(state.session);
      renderWorkspace();
      announce("The server applied the edited configs.", false, "Server configs saved");
      return;
    }

    const name = await downloadWorkspace(state.workspace);
    renderStatus();
    announce(`Downloaded ${name}.`, false, "Download ready");
  } catch (error) {
    if (remoteSave) {
      syncUploadedRemoteRevision();
    }

    if (error instanceof RemoteApplyTimeoutError) {
      applyTimeout = error;
    } else {
      announce(error.message, true);
    }
  } finally {
    if (remoteSave) {
      setSaving(false);
      if (state.remoteSession) {
        handleRemoteSnapshot(state.remoteSession);
      }
    } else {
      setBusy(false);
    }
  }

  if (applyTimeout && !remoteWorkspaceIssue()?.terminal) {
    await confirmEditorAction({
      title: "Server save not confirmed",
      eyebrow: "Save timed out",
      message: applyTimeout.message,
      confirmLabel: "Back to editor",
      cancelLabel: null,
      confirmIcon: "fa-arrow-left",
      focusConfirm: true
    });
  }
}

function syncUploadedRemoteRevision() {
  const revision = state.remoteSession?.baseRevision;

  if (!state.workspace?.remoteContract
    || !Number.isSafeInteger(revision)
    || revision <= state.workspace.remoteRevision) {
    return;
  }

  state.workspace.remoteRevision = revision;
}

async function downloadOriginalFile() {
  if (!state.workspace) {
    return;
  }

  try {
    setBusy(true, "Preparing original backup…");
    const name = await downloadOriginalWorkspace(state.workspace);
    announce(`Downloaded ${name} without editor changes.`, false, "Download ready");
  } catch (error) {
    announce(error.message, true);
  } finally {
    setBusy(false);
  }
}

function renderStatus() {
  const summary = workspaceChangeSummary(state.workspace);
  const remoteIssue = remoteWorkspaceIssue();

  if (state.workMoved) {
    elements.changeStatus.textContent = "Changes moved to another tab";
  } else if (remoteIssue) {
    elements.changeStatus.textContent = remoteIssue.status;
  } else if (summary.changes) {
    elements.changeStatus.textContent = `${pluralize(summary.changes, "change")} in ${pluralize(summary.files, "file")} ready to ${state.remoteSession ? "save" : "download"}`;
  } else if (state.remoteSession?.snapshot?.state === "applied") {
    elements.changeStatus.textContent = "Saved to server";
  } else {
    elements.changeStatus.textContent = "No changes yet";
  }

  elements.changeStatus.classList.toggle("has-changes", summary.changes > 0 && !remoteIssue);
  renderVisualHistory();
  renderSaveAction();
  refreshReviewWarnings();
  renderLockedWorkspace();

  if (!remoteIssue?.locksEditor) {
    scheduleRemoteDraftSave();
  }
}

function renderSessionExpiry({ warn = true } = {}) {
  const snapshot = state.remoteSession?.snapshot;
  const available = Boolean(snapshot && state.workspace?.remoteContract);
  elements.sessionTimes.forEach((element) => element.hidden = !available);

  if (!available) {
    return;
  }

  const closed = ["cancelled", "conflicted"].includes(snapshot.state);
  const remaining = Math.max(0, Math.ceil((snapshot.expiresAt - Date.now()) / 1_000));

  if (!closed && (remaining === 0 || snapshot.state === "expired")) {
    state.remoteExpired = true;
  }

  const label = closed ? "Session closed" : state.remoteExpired
    ? "Session expired"
    : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")} left`;
  elements.sessionTimes.forEach((element) => {
    element.textContent = label;
    element.classList.toggle("text-warning", !closed && remaining <= 600);
    element.setAttribute("aria-label", closed || state.remoteExpired ? label : `Server session time remaining: ${label}`);
  });

  if (closed || state.remoteExpired) {
    handleRemoteSnapshot(state.remoteSession);

    if (state.remoteIssueKey === (closed ? snapshot.state : "expired")) {
      window.clearInterval(sessionExpiryTimer);
      sessionExpiryTimer = 0;
    }

    return;
  }

  if (!warn) {
    return;
  }

  const warning = SESSION_EXPIRY_WARNINGS.findLast((minutes) => remaining <= minutes * 60);
  if (!warning || (sessionExpiryWarning && warning >= sessionExpiryWarning)) {
    return;
  }

  sessionExpiryWarning = warning;
  const unsavedAdvice = draftsAreKept()
    ? `Unsaved changes stay on this device for ${UNSAVED_WORK_RETENTION_HOURS} hours after it ends so you can continue in your next session.`
    : "Download a backup of anything unsaved.";

  showSiteToast({
    container: elements.toastContainer,
    title: "Session expires soon",
    message: `Your editor session expires within ${warning} ${warning === 1 ? "minute" : "minutes"}. Save finished changes to the server. ${unsavedAdvice}`,
    kind: "is-warning",
    delay: 10_000,
    replace: true
  });
}

function renderLockedWorkspace() {
  const locked = editorLocked();
  elements.sectionActions.inert = locked;
  elements.outpostPageActions.inert = locked;
  elements.guiAuthoringBar.inert = locked;
  elements.guiSoundHost.inert = locked;
  // Custom pickers can create new choices when a readonly input receives focus
  elements.form.inert = locked;
  elements.guiSlotPane.querySelectorAll(".editor-gui-inspector").forEach((node) => {
    node.inert = locked;
  });
  sourceEditor?.setReadOnly(locked);

  [elements.addSchematic, elements.replaceSchematic, elements.removeSchematic].forEach((button) => {
    button.disabled = locked;
  });

  if (!locked) {
    return;
  }

  state.recoveryCodeDraft ??= sourceEditor?.draftForRecovery() ?? null;
  [elements.form, ...elements.guiSlotPane.querySelectorAll(".editor-gui-inspector")].forEach(lockFormControls);
}

function lockFormControls(root) {
  root?.querySelectorAll("input, textarea, select, button").forEach((control) => {
    if (control.matches("textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color])")) {
      control.readOnly = true;
    } else {
      control.disabled = true;
    }
  });
}

// The uploaded revision is newer than the workspace until a running save finishes
function editorLocked() {
  return !state.saving && Boolean(remoteWorkspaceIssue()?.locksEditor);
}

function workspaceEditable() {
  return Boolean(!remoteWorkspaceIssue()?.locksEditor && state.session?.document?.editable);
}

async function downloadRecoveryBackup() {
  if (!state.remoteSession || !state.workspace || editorBusy || state.downloadingRecovery || state.saving) {
    return;
  }

  state.downloadingRecovery = true;
  elements.recoveryButtons.forEach((button) => button.disabled = true);
  renderSaveAction();

  try {
    const { manualOnly } = await downloadWorkspaceRecovery(state.workspace, currentCodeDraft());
    elements.sessionEndedDialog.close();
    announce(
      manualOnly
        ? "This backup is too large for Restore backup. Extract it and copy your changes manually. Nothing was saved to the server."
        : "Use Restore backup in the save menu of a new session to continue from it. Nothing was saved to the server.",
      false,
      "Backup downloaded"
    );
  } catch (error) {
    announce(`Your backup could not be downloaded: ${error.message}`, true, "Backup unavailable");
  } finally {
    state.downloadingRecovery = false;
    elements.recoveryButtons.forEach((button) => button.disabled = state.saving);
    renderSaveAction();
  }
}

function remoteWorkspaceIssue() {
  const snapshot = state.remoteSession?.snapshot;
  const workspace = state.workspace;

  if (!snapshot || !workspace?.remoteContract) {
    return null;
  }

  const terminal = {
    cancelled: { status: "Server session cancelled", title: "Editing session cancelled" },
    expired: { status: "Server session expired", title: "Editing session expired" },
    conflicted: { status: "Server files changed", title: "Server files changed" }
  }[state.remoteExpired ? "expired" : snapshot.state];

  if (terminal) {
    return { ...terminal, key: state.remoteExpired ? "expired" : snapshot.state, terminal: true, locksEditor: true };
  }

  if (snapshot.resultRevision !== workspace.remoteRevision) {
    return {
      key: `revision:${snapshot.resultRevision}`,
      status: "Newer server changes available",
      message: "Another tab or person saved newer changes. Load them to keep editing with your unsaved changes.",
      title: "Open configs are out of date",
      terminal: false,
      locksEditor: true
    };
  }

  if (snapshot.state === "applying") {
    return {
      key: `applying:${snapshot.resultRevision}`,
      status: "Server is applying changes",
      message: "Your server is still applying the previous save. You can save again once it finishes.",
      title: "Server is applying changes",
      terminal: false,
      locksEditor: false
    };
  }

  return null;
}

function handleRemoteSnapshot(remoteSession) {
  if (state.remoteSession !== remoteSession || document.body.classList.contains("editor-is-busy")) {
    return;
  }

  const issue = remoteWorkspaceIssue();
  renderStatus();

  if (!issue || issue.key === state.remoteIssueKey) {
    return;
  }

  state.remoteIssueKey = issue.key;

  if (issue.locksEditor) {
    for (const dialog of document.querySelectorAll("dialog[open]")) {
      dialog.close();
    }

    Dropdown.getInstance(elements.saveMenuToggle)?.hide();
    setEditorNavigationDrawerOpen(false, { restoreFocus: false });
    setGuiPreviewExpanded(false, { restoreFocus: false });

    if (state.session) {
      renderWorkspace();
    }

    const recovery = state.draftRecovery;
    const stored = flushRemoteDraftSave();

    if (issue.terminal) {
      // Release drafts left by closed tabs of this session before the original expiry
      void stored.then(async () => {
        await recovery?.endSession().catch(() => {});
        openSessionEndedDialog();
      });
    }
  }

  if (!issue.terminal) {
    announce(issue.message, true, issue.title);
    return;
  }

  forgetRemoteEditorLink();
  remoteSession.close();
}

function setBusy(busy, message = "") {
  editorBusy = busy;
  document.body.classList.toggle("editor-is-busy", busy);
  document.body.setAttribute("aria-busy", String(busy));
  elements.navigationToggle.disabled = busy;
  renderVisualHistory();
  renderSaveAction();

  if (busy && message) {
    elements.changeStatus.textContent = message;
  } else if (!busy && state.workspace) {
    renderStatus();
  }
}

function setSaving(saving, message = "") {
  state.saving = saving;
  elements.saveOverlay.hidden = !saving;
  elements.shell.inert = saving;
  elements.recoveryButtons.forEach((button) => button.disabled = saving || state.downloadingRecovery);
  setBusy(saving, message);

  if (saving) {
    setSavingProgress(message);
    elements.saveStatus.focus();
    return;
  }

  const openerDialog = saveOpener?.closest("dialog");
  const focusTarget = saveOpener?.isConnected
    && !saveOpener.disabled
    && (!openerDialog || openerDialog.open)
    ? saveOpener
    : elements.sectionTitle;
  saveOpener = null;
  focusTarget?.focus();
}

function setSavingProgress(message) {
  elements.saveProgress.textContent = message;
  elements.changeStatus.textContent = message;
}

function currentCodeDraft() {
  return state.recoveryCodeDraft ?? sourceEditor?.draftForRecovery() ?? null;
}

function hasUnsavedWork() {
  return !state.workMoved && Boolean(workspaceHasUnexportedChanges(state.workspace) || currentCodeDraft());
}

function draftsAreKept() {
  return Boolean(state.draftRecovery) && !remoteDraftErrorReported;
}

function openSessionEndedDialog() {
  if (!remoteWorkspaceIssue()?.locksEditor) {
    return;
  }

  renderSessionEndedDialog();

  if (!elements.sessionEndedDialog.open) {
    elements.sessionEndedDialog.showModal();
  }
}

function renderSessionEndedDialog() {
  const unsaved = hasUnsavedWork();
  const kept = draftsAreKept();
  const keptMessage = `Your unsaved changes will be waiting there. They stay on this device for ${UNSAVED_WORK_RETENTION_HOURS} hours, even if you close this tab.`;
  const message = !unsaved
    ? "You have no unsaved changes here."
    : kept
      ? keptMessage
      : "This browser is not keeping your unsaved changes. Download a backup before you close this tab, then restore it from the save menu of the new session.";

  elements.sessionEndedTitle.textContent = state.workMoved ? "Your changes moved to another tab" : remoteWorkspaceIssue().title;
  elements.sessionEndedMessage.replaceChildren(...(state.workMoved
    ? ["Keep editing them there. You can close this tab."]
    : ["Run ", element("code", "cmd text-nowrap", "/k admin editor"), ` in-game and open the new link to keep editing. ${message}`]));
  elements.sessionEndedLinkDetails.hidden = !unsaved || !kept;
  elements.sessionEndedBackup.hidden = !unsaved || kept;
  elements.sessionEndedCopy.classList.toggle("d-none", state.workMoved);
}

function handleDraftTaken({ draftId, outcome }) {
  // An editable tab still has its own copy and saves a new draft with the next change
  if (draftId !== state.draftRecovery?.draftId || !editorLocked()) {
    return;
  }

  state.draftRecovery = null;
  state.workMoved = outcome === "moved";
  renderStatus();
  renderSessionEndedDialog();
}

async function loadNewerSave() {
  if (editorBusy || state.saving) {
    return;
  }

  if (state.remoteSession.link.persistenceAvailable === false) {
    announce("Open the server editor link again to load the newer save.", true, "Reload unavailable");
    return;
  }

  if (await keepWorkForReload()) {
    window.location.reload();
  }
}

async function openPastedLink() {
  const input = elements.sessionEndedLinkInput;
  const error = await openLinkInThisTab(input.value.trim().replace(/^[^#]*/, ""));
  elements.sessionEndedLinkError.textContent = error;
  elements.sessionEndedLinkError.hidden = !error;
  input.classList.toggle("is-invalid", Boolean(error));

  if (error) {
    input.focus();
  }
}

async function openLinkInThisTab(fragment) {
  const address = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(window.history.state, "", address);
  let error = "";

  try {
    const { session } = await parseRemoteEditorFragment(fragment);

    if (editorBusy || state.saving) {
      error = "Wait for the editor to finish, then open the link again.";
    } else if (session.id === state.remoteSession?.link.id) {
      error = remoteWorkspaceIssue()?.terminal
        ? "That link belongs to the session that ended. Run /k admin editor for a new one."
        : "This link is already open in this tab.";
    } else {
      if (await keepWorkForReload()) {
        window.history.replaceState(window.history.state, "", `${address}${fragment}`);
        window.location.reload();
      }

      return "";
    }
  } catch (invalid) {
    error = invalid.message;
  }

  if (!elements.sessionEndedDialog.open) {
    announce(error, true, "Link not opened");
  }

  return error;
}

async function keepWorkForReload() {
  if (!state.remoteSession || !hasUnsavedWork()) {
    return true;
  }

  // Lock editing until the draft finishes saving so no edit escapes the reload
  setBusy(true, "Saving unsaved changes…");
  elements.shell.inert = true;
  sourceEditor?.setReadOnly(true);

  if (!await flushRemoteDraftSave()) {
    elements.shell.inert = false;
    sourceEditor?.setReadOnly(editorLocked());
    setBusy(false);
    announce("Your unsaved changes could not be kept on this device. Download a backup first.", true, "Changes not kept");
    return false;
  }

  try {
    sessionStorage.setItem(REQUESTED_DRAFT_STORAGE_KEY, state.draftRecovery.draftId);
  } catch {
    // Without the id the next page asks before restoring
  }

  leavingWithKeptWork = true;
  return true;
}

function takeRequestedDraftId() {
  try {
    const draftId = sessionStorage.getItem(REQUESTED_DRAFT_STORAGE_KEY);
    sessionStorage.removeItem(REQUESTED_DRAFT_STORAGE_KEY);
    return draftId;
  } catch {
    return null;
  }
}

async function offerUnsavedWork(workspace, recovery) {
  const offer = await findUnsavedWork(workspace, recovery);

  if (!offer) {
    return null;
  }

  let accepted = offer.requested && !offer.unfamiliar;

  while (accepted || await confirmUnsavedWork(offer)) {
    if (await chooseCarryOverSides(offer.plan.conflicts, { macros: await conflictMessageMacros(workspace, offer.plan) })) {
      const next = await applyCarryOver(workspace, offer.plan);

      if (next.files.some((session) => session.fileName === offer.activePath)) {
        next.activePath = offer.activePath;
      }

      return { ...offer, workspace: next };
    }

    accepted = false;
  }

  if (offer.unfamiliar) {
    await recovery.skip(offer.record);
  } else if (await recovery.remove(offer.record)) {
    announceDraftTaken(offer.record.draftId, "discarded");
  }

  return null;
}

async function findUnsavedWork(workspace, recovery) {
  const requestedId = takeRequestedDraftId();
  const records = await recovery.available();
  let fallback = null;
  let unreadable = null;

  // Another tab can have newer work than the one this tab reloaded with
  records.sort((left, right) => Number(right.draftId === requestedId) - Number(left.draftId === requestedId));

  for (const record of records) {
    let draft;

    try {
      draft = await recovery.read(record);
    } catch {
      await recovery.remove(record);
      announce("A saved local draft could not be decrypted and was discarded.", true, "Local draft unavailable");
      continue;
    }

    const sameSession = record.sessionId === recovery.sessionId;
    let plan;

    try {
      plan = planCarryOver(workspace, await readUnsavedWork(draft.archiveBytes));
    } catch (error) {
      unreadable ??= error;
      continue;
    }

    if (carryOverPlanIsEmpty(plan)) {
      // Matching contents do not prove that the draft belongs to this server
      if (sameSession && !plan.skipped.length) {
        await recovery.remove(record);
      }

      continue;
    }

    const offer = {
      record,
      plan,
      sameSession,
      activePath: draft.activePath,
      updatedAt: draft.updatedAt,
      requested: record.draftId === requestedId,
      unfamiliar: !sameSession && plan.unfamiliar
    };

    if (offer.requested || !offer.unfamiliar) {
      return offer;
    }

    fallback ??= offer;
  }

  if (!fallback && unreadable) {
    throw unreadable;
  }

  return fallback;
}

async function conflictMessageMacros(workspace, plan) {
  if (!plan.conflicts.length) {
    return {};
  }

  const paths = new Set(plan.conflicts.map((conflict) => conflict.path));

  return {
    yours: await messageMacrosByPath(filesWithUnsavedWork(workspace, plan), paths),
    server: await messageMacrosByPath(workspace.files, paths)
  };
}

async function messageMacrosByPath(files, paths) {
  if (!paths.size) {
    return new Map();
  }

  const [languageOptions, configOptions] = await Promise.all([
    defaultOptionsForResource("languages/en.yml"),
    defaultOptionsForResource("config.yml")
  ]);

  return new Map(files
    .filter((session) => paths.has(session.fileName))
    .map((session) => [session.fileName, messageMacroContext({ files }, session, languageOptions, configOptions)]));
}

function confirmUnsavedWork({ plan, sameSession, unfamiliar, updatedAt }) {
  const savedAt = formatDate(updatedAt, { timeSeparator: " " });
  const files = listFileNames(carryOverFileNames(plan));
  const message = sameSession
    ? `Unsaved changes to ${files} from ${savedAt} were found on this device. Restore them, or discard them and open the configs currently running on your Minecraft server.`
    : `Your last session ended with unsaved changes to ${files} from ${savedAt}. Add them to the current configs from your Minecraft server? Nothing is saved until you choose Save to server.`;

  return confirmEditorAction({
    title: sameSession ? "Restore unsaved changes?" : "Bring over your unsaved changes?",
    message: [
      message,
      unfamiliar ? "Most of these configs differ from the ones you were editing. Check that this link is for the same server." : "",
      skippedWorkNote(plan)
    ].filter(Boolean).join("\n\n"),
    confirmLabel: sameSession ? "Restore draft" : "Bring them over",
    cancelLabel: sameSession ? "Use server version" : unfamiliar ? "Keep for later" : "Discard changes",
    eyebrow: sameSession ? "Unsaved local draft" : "Continue editing",
    confirmIcon: "fa-clock-rotate-left",
    dismissible: false,
    focusConfirm: true
  });
}

function listFileNames(names) {
  if (names.length > 3) {
    return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more files`;
  }

  return [names.slice(0, -1).join(", "), names.at(-1)].filter(Boolean).join(" and ");
}

function skippedWorkNote(plan) {
  return plan.skipped.length
    ? `Changes to ${listFileNames(plan.skipped)} cannot be added in this session.`
    : "";
}

async function openPendingCode(pendingCode) {
  const pending = pendingCode && rebasePendingCode(pendingCode, state.workspace);

  if (!pending) {
    return false;
  }

  if (pending.session !== state.session) {
    await activateWorkspaceFile(pending.session.fileName);
  }

  const editor = await loadSourceEditor();
  await setEditorMode("source", { focus: false });
  editor.restoreDraft(pending.session, pending.source);
  return Boolean(pending.overlapped);
}

async function restoreBackup(file) {
  const workspace = state.workspace;

  if (!workspace || !state.remoteSession || editorBusy || state.saving || editorLocked()) {
    return;
  }

  if (sourceEditor?.hasDraftChanges()) {
    announce("Apply or discard the pending code changes before restoring a backup.", true, "Code changes pending");
    return;
  }

  // Edits made while the backup loads would be lost
  setBusy(true, "Restoring backup…");
  elements.shell.inert = true;

  try {
    const plan = planCarryOver(workspace, await readUnsavedWork(new Uint8Array(await file.arrayBuffer())));

    if (carryOverPlanIsEmpty(plan)) {
      announce(skippedWorkNote(plan) || "The open configs already contain everything from this backup.", false, "Nothing to restore");
      return;
    }

    if (plan.unfamiliar && !await confirmEditorAction({
      title: "Restore this backup here?",
      message: "Most of these configs differ from the ones in the backup. Check that it was made for the same server.",
      confirmLabel: "Restore anyway",
      eyebrow: "Different configs"
    })) {
      return;
    }

    if (!await chooseCarryOverSides(plan.conflicts, {
      yours: "In the backup",
      current: "In the open configs",
      macros: await conflictMessageMacros(workspace, plan)
    })) {
      return;
    }

    const next = await applyCarryOver(workspace, plan);

    if (editorLocked()) {
      return;
    }

    await loadWorkspace(next, {
      remoteSession: state.remoteSession,
      draftRecovery: state.draftRecovery,
      announceOpen: false
    });
    const codeOverlapped = await openPendingCode(plan.pendingCode);
    const overlapNote = codeOverlapped ? " Some server changes overlapped your pending code. Check it before applying." : "";
    announce(`Restored changes to ${listFileNames(carryOverFileNames(plan))}. ${skippedWorkNote(plan)}${overlapNote}`.trim(), false, "Backup restored");
  } catch (error) {
    announce(`This backup could not be restored: ${error.message}`, true, "Backup not restored");
  } finally {
    elements.shell.inert = false;
    setBusy(false);
    elements.saveMenuToggle.focus({ preventScroll: true });
    handleRemoteSnapshot(state.remoteSession);
  }
}

async function announceWaitingWork(reason = "") {
  const waiting = await hasWaitingUnsavedWork().catch(() => false);
  const message = waiting ? "Run /k admin editor in-game and open the new link to continue with your unsaved changes." : "";

  if (reason || message) {
    announce([reason, message].filter(Boolean).join(" "), Boolean(reason), reason ? undefined : "Unsaved changes are waiting");
  }
}

async function openRemoteWorkspace() {
  let link;

  try {
    link = await takeRemoteEditorLink();
  } catch (error) {
    announce(error.message, true);
    finishRemoteSessionBootstrap();
    return;
  }

  if (!link) {
    finishRemoteSessionBootstrap();
    await announceWaitingWork();
    return;
  }

  await acknowledgeExperimentalEditor();

  const remoteSession = new RemoteEditorSession(link, {
    onSnapshot() {
      handleRemoteSnapshot(remoteSession);
    }
  });
  const draftRecovery = createRemoteDraftRecovery(link);

  try {
    announce("Opening encrypted configs from your KingdomsX server…", false, "Opening server configs");
    setBusy(true, "Opening encrypted server configs…");
    const artifact = await remoteSession.open();
    const workspace = await openWorkspaceArtifact(artifact);
    let restored = null;
    let draftError = null;

    try {
      restored = draftRecovery && await offerUnsavedWork(workspace, draftRecovery);
    } catch (error) {
      draftError = error;
    }

    await loadWorkspace(restored?.workspace ?? workspace, { remoteSession, draftRecovery });
    let codeOverlapped = false;

    if (restored) {
      codeOverlapped = await openPendingCode(restored.plan.pendingCode);

      // Only drop the earlier copy once this session has stored the work itself
      if (await flushRemoteDraftSave()) {
        // Skipped changes stay available for the next session
        const updated = await (restored.plan.skipped.length
          ? draftRecovery.skip(restored.record)
          : draftRecovery.remove(restored.record));

        if (updated) {
          announceDraftTaken(restored.record.draftId, "moved");
        }
      }
    }

    if (link.persistenceAvailable === false) {
      announce(
        "The configs opened, but this browser could not save the private session link. Keep the original console link because reloading this tab will not restore the session.",
        true,
        "Reload recovery unavailable"
      );
    } else if (draftError) {
      announce(`The server configs opened without your unsaved changes: ${draftError.message}`, true, "Local draft unavailable");
    } else if (restored) {
      const overlapNote = codeOverlapped ? " Some server changes overlapped your pending code. Check it before applying." : "";
      announce(
        `Your changes to ${listFileNames(carryOverFileNames(restored.plan))} are ready to review and save.${overlapNote}`,
        false,
        "Unsaved changes restored"
      );
    } else {
      announce("Opened encrypted configs from your KingdomsX server.", false, "Server configs opened");
    }
  } catch (error) {
    remoteSession.close();

    if ([404, 410].includes(error?.status)
      || ["cancelled", "expired", "conflicted"].includes(remoteSession.snapshot?.state)) {
      await draftRecovery?.endSession().catch(() => {});
      forgetRemoteEditorLink();
    }

    await announceWaitingWork(error.message);
  } finally {
    setBusy(false);
    finishRemoteSessionBootstrap();
    renderSessionExpiry();
    handleRemoteSnapshot(remoteSession);
  }
}

function finishRemoteSessionBootstrap() {
  delete document.documentElement.dataset.editorSessionPending;
}

function scheduleRemoteDraftSave() {
  if (!state.draftRecovery || !state.remoteSession || !state.workspace) {
    return;
  }

  window.clearTimeout(remoteDraftSaveTimer);
  remoteDraftSaveTimer = window.setTimeout(queueRemoteDraftSave, REMOTE_DRAFT_SAVE_DELAY_MS);
}

async function flushRemoteDraftSave() {
  if (!state.draftRecovery || !state.remoteSession || !state.workspace) {
    return false;
  }

  window.clearTimeout(remoteDraftSaveTimer);
  return queueRemoteDraftSave();
}

function queueRemoteDraftSave() {
  const write = remoteDraftWrite.then(persistRemoteDraft).catch((error) => {
    if (!remoteDraftErrorReported) {
      remoteDraftErrorReported = true;
      announce(`Local draft recovery is unavailable: ${error.message}`, true, "Draft recovery unavailable");
    }

    return false;
  });
  remoteDraftWrite = write;
  return write;
}

async function persistRemoteDraft() {
  const recovery = state.draftRecovery;
  const remoteSession = state.remoteSession;
  const workspace = state.workspace;

  if (!recovery || !remoteSession || !workspace) {
    return false;
  }

  if (!hasUnsavedWork()) {
    await recovery.clear();
    return true;
  }

  const artifact = await workspaceRecoveryArtifact(workspace, currentCodeDraft(), { checkLimits: true });
  const archiveBytes = new Uint8Array(await artifact.blob.arrayBuffer());

  if (recovery !== state.draftRecovery || workspace !== state.workspace) {
    return false;
  }

  await recovery.save({
    expiresAt: remoteSession.snapshot.expiresAt,
    ended: Boolean(remoteWorkspaceIssue()?.terminal),
    archiveBytes,
    activePath: state.session?.fileName
  });
  remoteDraftErrorReported = false;
  return true;
}

async function clearRemoteDraft(recovery) {
  if (!recovery) {
    return;
  }

  window.clearTimeout(remoteDraftSaveTimer);
  const removal = remoteDraftWrite.then(() => recovery.clear());
  remoteDraftWrite = removal.catch(() => {});

  try {
    await removal;
  } catch (error) {
    if (!remoteDraftErrorReported) {
      remoteDraftErrorReported = true;
      announce(`The local draft could not be removed: ${error.message}`, true, "Draft cleanup unavailable");
    }
  }
}

openRemoteWorkspace();

function announce(message, error = false, title = error ? "Something went wrong" : "Done") {
  announceEditorToast(elements.toastContainer, message, error, title);
}
