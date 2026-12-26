import { showSiteToast } from "../site-toast.js";
import { element, iconButton } from "./dom.js";
export { pluralize } from "./dom.js";

export function queryWorkspaceElements(root = document) {
  return {
    shell: root.querySelector("[data-editor-shell]"),
    header: root.querySelector(".editor-header"),
    empty: root.querySelector("[data-editor-empty]"),
    workspace: root.querySelector("[data-editor-workspace]"),
    sessionTimes: root.querySelectorAll("[data-editor-session-time]"),
    sessionEndedDialog: root.querySelector("[data-session-ended-dialog]"),
    sessionEndedTitle: root.querySelector("[data-session-ended-title]"),
    sessionEndedMessage: root.querySelector("[data-session-ended-message]"),
    sessionEndedCopy: root.querySelector("[data-session-ended-copy]"),
    sessionEndedBackup: root.querySelector("[data-session-ended-dialog] [data-download-recovery]"),
    sessionEndedLinkDetails: root.querySelector("[data-session-ended-link]"),
    sessionEndedLinkForm: root.querySelector("[data-session-ended-link-form]"),
    sessionEndedLinkInput: root.querySelector("[data-session-ended-link-input]"),
    sessionEndedLinkError: root.querySelector("[data-session-ended-link-error]"),
    saveActions: root.querySelector("[data-editor-save-actions]"),
    primarySaveButton: root.querySelector("[data-editor-primary-action]"),
    saveMenuToggle: root.querySelector("[data-editor-save-menu-toggle]"),
    recoveryButtons: root.querySelectorAll("[data-download-recovery]"),
    restoreBackupButton: root.querySelector("[data-restore-backup]"),
    restoreBackupInput: root.querySelector("[data-restore-backup-input]"),
    navigation: root.querySelector("[data-editor-navigation]"),
    headerNavigation: root.querySelector("[data-editor-header-navigation]"),
    controls: root.querySelector("[data-editor-controls]"),
    headerControls: root.querySelector("[data-editor-header-controls]"),
    headerActions: root.querySelector(".editor-header-actions"),
    sidebarControls: root.querySelector("[data-editor-sidebar-controls]"),
    navigationToggle: root.querySelector("[data-toggle-editor-navigation]"),
    navigationClose: root.querySelector("[data-close-editor-navigation]"),
    navigationBackdrop: root.querySelector("[data-editor-navigation-backdrop]"),
    navigationTabs: root.querySelector("[data-editor-navigation-tabs]"),
    navigationTabButtons: root.querySelectorAll("[data-editor-navigation-tab]"),
    sidebar: root.querySelector("[data-editor-sidebar]"),
    visualWorkspace: root.querySelector("[data-visual-workspace]"),
    sourceWorkspace: root.querySelector("[data-source-workspace]"),
    editorModeSwitch: root.querySelector("[data-editor-mode-switch]"),
    editorModeButtons: root.querySelectorAll("[data-editor-mode]"),
    fileInput: root.querySelector("[data-file-input]"),
    schematicFileInput: root.querySelector("[data-schematic-file-input]"),
    fileName: root.querySelector("[data-current-file]"),
    fileMeta: root.querySelector("[data-current-file-meta]"),
    workspaceName: root.querySelector("[data-workspace-name]"),
    workspaceMeta: root.querySelector("[data-workspace-meta]"),
    changeFileSingle: root.querySelector("[data-change-file-single]"),
    workspaceFilesPanel: root.querySelector("[data-workspace-files-panel]"),
    filesResizer: root.querySelector('[data-sidebar-resizer="files"]'),
    sectionsResizer: root.querySelector('[data-sidebar-resizer="sections"]'),
    workspaceFilesCount: root.querySelector("[data-workspace-files-count]"),
    workspaceFileSearch: root.querySelector("[data-workspace-file-search]"),
    workspaceFiles: root.querySelector("[data-workspace-files]"),
    search: root.querySelector("[data-setting-search]"),
    clearSearch: root.querySelector("[data-clear-search]"),
    tools: root.querySelector("[data-editor-tools]"),
    desktopGroupSticky: root.querySelector("[data-editor-desktop-group-sticky]"),
    mobileGroupSticky: root.querySelector("[data-editor-mobile-group-sticky]"),
    mobileGroupDetails: root.querySelector("[data-editor-mobile-group-details]"),
    mobileGroupContext: root.querySelector("[data-editor-mobile-group-context]"),
    mobileGroupTitle: root.querySelector("[data-editor-mobile-group-title]"),
    mobileGroupKey: root.querySelector("[data-editor-mobile-group-key]"),
    mobileGroupAncestors: root.querySelector("[data-editor-mobile-group-ancestors]"),
    mobileGroupPin: root.querySelector("[data-editor-mobile-group-pin]"),
    viewModes: root.querySelectorAll("[data-view-mode]"),
    viewResults: root.querySelector("[data-view-results]"),
    visualUndo: root.querySelector("[data-visual-undo]"),
    visualRedo: root.querySelector("[data-visual-redo]"),
    collapseGroups: root.querySelector("[data-collapse-groups]"),
    expandGroups: root.querySelector("[data-expand-groups]"),
    viewsPanel: root.querySelector("[data-editor-views-panel]"),
    viewsList: root.querySelector("[data-editor-views]"),
    paletteOpen: root.querySelector("[data-open-command-palette]"),
    paletteDialog: root.querySelector("[data-command-palette-dialog]"),
    paletteInput: root.querySelector("[data-command-palette-input]"),
    paletteBody: root.querySelector("[data-command-palette-body]"),
    paletteResults: root.querySelector("[data-command-palette-results]"),
    paletteEmpty: root.querySelector("[data-command-palette-empty]"),
    paletteRecent: root.querySelector("[data-command-palette-recent]"),
    paletteClearRecent: root.querySelector("[data-clear-command-palette-recent]"),
    paletteStatus: root.querySelector("[data-command-palette-status]"),
    paletteCloseButtons: root.querySelectorAll("[data-close-command-palette]"),
    guiPreview: root.querySelector("[data-gui-preview]"),
    guiStudioTitle: root.querySelector("[data-gui-studio-title]"),
    guiEditTitle: root.querySelector("[data-gui-edit-title]"),
    guiTypeSelect: root.querySelector("[data-gui-type-select]"),
    guiRowsControl: root.querySelector("[data-gui-rows-control]"),
    guiRowsSelect: root.querySelector("[data-gui-rows-select]"),
    guiOpenSound: root.querySelector("[data-gui-open-sound]"),
    guiSoundHost: root.querySelector("[data-gui-sound-host]"),
    guiMenuSettings: root.querySelector("[data-gui-menu-settings]"),
    guiAuthoringBar: root.querySelector("[data-gui-authoring-bar]"),
    guiToolSwitch: root.querySelector("[data-gui-tool-switch]"),
    guiToolButtons: root.querySelectorAll("[data-gui-tool]"),
    guiBrushHost: root.querySelector("[data-gui-brush-host]"),
    guiFillBorder: root.querySelector("[data-gui-fill-border]"),
    guiFillEmpty: root.querySelector("[data-gui-fill-empty]"),
    guiPaintApply: root.querySelector("[data-gui-paint-apply]"),
    guiPaintCount: root.querySelector("[data-gui-paint-count]"),
    guiPaintCancel: root.querySelector("[data-gui-paint-cancel]"),
    guiEditSlotsBar: root.querySelector("[data-gui-edit-slots-bar]"),
    guiEditSlotsLabel: root.querySelector("[data-gui-edit-slots-label]"),
    guiEditSlotsDone: root.querySelector("[data-gui-edit-slots-done]"),
    guiEditSlotsCancel: root.querySelector("[data-gui-edit-slots-cancel]"),
    guiPreviewMeta: root.querySelector("[data-gui-preview-meta]"),
    guiPreviewWorkspace: root.querySelector("[data-gui-preview-workspace]"),
    guiPreviewLauncher: root.querySelector("[data-gui-preview-launcher]"),
    guiPreviewBackdrop: root.querySelector("[data-gui-preview-backdrop]"),
    guiPreviewClose: root.querySelector("[data-close-gui-preview]"),
    guiSlotPane: root.querySelector("[data-gui-slot-pane]"),
    outpostPageActions: root.querySelector("[data-outpost-page-actions]"),
    addOutpostPage: root.querySelector("[data-add-outpost-page]"),
    deleteOutpostPage: root.querySelector("[data-delete-outpost-page]"),
    guiPreviewNotice: root.querySelector("[data-gui-preview-notice]"),
    guiPreviewGrid: root.querySelector("[data-gui-preview-grid]"),
    guiPreviewUnplaced: root.querySelector("[data-gui-preview-unplaced]"),
    guiPreviewUnplacedList: root.querySelector("[data-gui-preview-unplaced-list]"),
    guiPreviewUnplacedSearch: root.querySelector("[data-gui-preview-unplaced-search]"),
    guiPreviewUnplacedToggle: root.querySelector("[data-gui-preview-unplaced-toggle]"),
    guiPreviewUnplacedToggleIcon: root.querySelector("[data-gui-preview-unplaced-toggle-icon]"),
    guiPreviewUnplacedToggleLabel: root.querySelector("[data-gui-preview-unplaced-toggle-label]"),
    ranksMatrix: root.querySelector("[data-ranks-matrix]"),
    ranksTitle: root.querySelector("[data-ranks-title]"),
    ranksScopes: root.querySelector("[data-ranks-scopes]"),
    ranksAdd: root.querySelector("[data-ranks-add]"),
    ranksBackSettings: root.querySelector("[data-ranks-back-settings]"),
    ranksPriorityList: root.querySelector("[data-ranks-priority-list]"),
    ranksFilter: root.querySelector("[data-ranks-filter]"),
    ranksCount: root.querySelector("[data-ranks-count]"),
    ranksContext: root.querySelector("[data-ranks-context]"),
    ranksTable: root.querySelector("[data-ranks-table]"),
    buildingScaling: root.querySelector("[data-building-scaling]"),
    scalingTitle: root.querySelector("[data-scaling-title]"),
    scalingEyebrow: root.querySelector("[data-scaling-eyebrow]"),
    scalingMeta: root.querySelector("[data-scaling-meta]"),
    scalingViewSchematic: root.querySelector("[data-scaling-view-schematic]"),
    scalingBackSettings: root.querySelector("[data-scaling-back-settings]"),
    scalingTable: root.querySelector("[data-scaling-table]"),
    openBuildingScaling: root.querySelector("[data-open-building-scaling]"),
    schematicPreview: root.querySelector("[data-schematic-preview]"),
    schematicPreviewTitle: root.querySelector("[data-schematic-preview-title]"),
    schematicPreviewHelp: root.querySelector("[data-schematic-preview-help]"),
    schematicPreviewSource: root.querySelector("[data-schematic-preview-source]"),
    schematicPreviewMeta: root.querySelector("[data-schematic-preview-meta]"),
    schematicPreviewLevels: root.querySelector("[data-schematic-preview-levels]"),
    schematicPreviewCanvas: root.querySelector("[data-schematic-preview-canvas]"),
    schematicPreviewStatus: root.querySelector("[data-schematic-preview-status]"),
    schematicPreviewNotice: root.querySelector("[data-schematic-preview-notice]"),
    schematicPreviewViewport: root.querySelector("[data-schematic-preview-viewport]"),
    addSchematic: root.querySelector("[data-add-schematic]"),
    replaceSchematic: root.querySelector("[data-replace-schematic]"),
    removeSchematic: root.querySelector("[data-remove-schematic]"),
    addSchematicDialog: root.querySelector("[data-add-schematic-dialog]"),
    addSchematicForm: root.querySelector("[data-add-schematic-form]"),
    addSchematicLevel: root.querySelector("[data-add-schematic-level]"),
    addSchematicFile: root.querySelector("[data-add-schematic-file]"),
    addSchematicDescription: root.querySelector("[data-add-schematic-description]"),
    addSchematicHint: root.querySelector("[data-add-schematic-hint]"),
    addSchematicPath: root.querySelector("[data-add-schematic-path]"),
    addSchematicCloseButtons: root.querySelectorAll("[data-close-add-schematic]"),
    sectionList: root.querySelector("[data-editor-sections]"),
    sectionTitle: root.querySelector("[data-current-section]"),
    sectionKey: root.querySelector("[data-section-key]"),
    sectionSummary: root.querySelector("[data-section-summary]"),
    sectionDescription: root.querySelector("[data-section-description]"),
    sectionActions: root.querySelector("[data-section-actions]"),
    scroll: root.querySelector("[data-editor-scroll]"),
    fileContent: root.querySelector("[data-editor-file-content]"),
    sectionContent: root.querySelector("[data-editor-section-content]"),
    form: root.querySelector("[data-editor-form]"),
    formEmpty: root.querySelector("[data-form-empty]"),
    warnings: root.querySelector("[data-editor-warnings]"),
    loadedActions: root.querySelectorAll("[data-loaded-action]"),
    saveButtons: root.querySelectorAll("[data-save-workspace]"),
    originalDownloadLabels: root.querySelectorAll("[data-original-download-label]"),
    originalDownloadButtons: root.querySelectorAll("[data-download-original]"),
    reviewEyebrow: root.querySelector("[data-review-eyebrow]"),
    reviewWarningHeading: root.querySelector("[data-review-warning-heading]"),
    changeStatus: root.querySelector("[data-change-status]"),
    settingsOpen: root.querySelector("[data-open-editor-settings]"),
    settingsDialog: root.querySelector("[data-editor-settings-dialog]"),
    settingsForm: root.querySelector("[data-editor-settings-form]"),
    settingsFontOptions: root.querySelectorAll("[data-editor-settings-font]"),
    settingsTextSizeOptions: root.querySelectorAll("[data-editor-settings-text-size]"),
    settingsReduceMotion: root.querySelector("[data-editor-settings-reduce-motion]"),
    settingsCloseButtons: root.querySelectorAll("[data-close-editor-settings]"),
    settingsReset: root.querySelector("[data-reset-editor-settings]"),
    previewDialog: root.querySelector("[data-preview-dialog]"),
    reviewButton: root.querySelector("[data-preview-yaml]"),
    reviewWarningBadge: root.querySelector("[data-preview-warning-badge]"),
    reviewWarningCount: root.querySelector("[data-preview-warning-count]"),
    previewName: root.querySelector("[data-preview-name]"),
    previewSource: root.querySelector("[data-preview-source-host]"),
    previewSourceDetails: root.querySelector("[data-preview-source-details]"),
    previewChanges: root.querySelector("[data-preview-changes]"),
    previewChangesEmpty: root.querySelector("[data-preview-changes-empty]"),
    previewWarningsPanel: root.querySelector("[data-preview-warnings-panel]"),
    previewWarnings: root.querySelector("[data-preview-warnings]"),
    previewFileField: root.querySelector("[data-preview-file-field]"),
    previewFile: root.querySelector("[data-preview-file]"),
    sourceForm: root.querySelector("[data-source-form]"),
    sourceFile: root.querySelector("[data-source-file]"),
    sourceEditor: root.querySelector("[data-source-editor]"),
    sourceUndo: root.querySelector("[data-source-undo]"),
    sourceRedo: root.querySelector("[data-source-redo]"),
    sourceWarnings: root.querySelector("[data-source-warnings]"),
    sourceWarningList: root.querySelector("[data-source-warning-list]"),
    sourceStatus: root.querySelector("[data-source-status]"),
    mappingDialog: root.querySelector("[data-mapping-dialog]"),
    mappingForm: root.querySelector("[data-mapping-form]"),
    mappingParent: root.querySelector("[data-mapping-parent]"),
    mappingDescription: root.querySelector("[data-mapping-description]"),
    mappingDescriptionCopy: root.querySelector("[data-mapping-description-copy]"),
    mappingEyebrow: root.querySelector("[data-mapping-eyebrow]"),
    mappingKey: root.querySelector("[data-mapping-key]"),
    mappingKeyLabel: root.querySelector("[data-mapping-key-label]"),
    mappingTitle: root.querySelector("[data-mapping-title]"),
    mappingTemplateField: root.querySelector("[data-mapping-template-field]"),
    mappingTemplate: root.querySelector("[data-mapping-template]"),
    mappingShapeField: root.querySelector("[data-mapping-shape-field]"),
    mappingShape: root.querySelector("[data-mapping-shape]"),
    mappingHint: root.querySelector("[data-mapping-hint]"),
    mappingSubmit: root.querySelector("[data-mapping-submit]"),
    anchorDialog: root.querySelector("[data-anchor-dialog]"),
    anchorForm: root.querySelector("[data-anchor-form]"),
    anchorEyebrow: root.querySelector("[data-anchor-eyebrow]"),
    anchorHeadingPrefix: root.querySelector("[data-anchor-heading-prefix]"),
    anchorHeadingSuffix: root.querySelector("[data-anchor-heading-suffix]"),
    anchorTarget: root.querySelector("[data-anchor-target]"),
    anchorDescription: root.querySelector("[data-anchor-description]"),
    anchorNameLabel: root.querySelector("[data-anchor-name-label]"),
    anchorNameHint: root.querySelector("[data-anchor-name-hint]"),
    anchorName: root.querySelector("[data-anchor-name]"),
    anchorCloseButtons: root.querySelectorAll("[data-close-anchor]"),
    anchorCloseLabels: root.querySelectorAll("[data-anchor-close-label]"),
    anchorSubmitLabel: root.querySelector("[data-anchor-submit-label]"),
    useSavedDialog: root.querySelector("[data-use-saved-dialog]"),
    useSavedForm: root.querySelector("[data-use-saved-form]"),
    useSavedTarget: root.querySelector("[data-use-saved-target]"),
    useSavedName: root.querySelector("[data-use-saved-name]"),
    useSavedCloseButtons: root.querySelectorAll("[data-close-use-saved]"),
    annotationDialog: root.querySelector("[data-annotation-dialog]"),
    annotationForm: root.querySelector("[data-annotation-form]"),
    annotationTarget: root.querySelector("[data-annotation-target]"),
    annotationPolicies: root.querySelectorAll("[data-annotation-policy]"),
    annotationCloseButtons: root.querySelectorAll("[data-close-annotation]"),
    saveOverlay: root.querySelector("[data-editor-save-overlay]"),
    saveStatus: root.querySelector("[data-editor-save-status]"),
    saveProgress: root.querySelector("[data-editor-save-progress]"),
    toastContainer: root.querySelector("[data-editor-toast-container]")
  };
}

export function createWorkspaceState() {
  return {
    workspace: null,
    session: null,
    schema: null,
    effectiveIndex: null,
    sections: [],
    sectionsIndex: null,
    activeSection: "",
    activeWorkspaceView: "",
    ranksMatrixScope: "",
    buildingLevelByFile: new Map(),
    guiSoundOpen: false,
    mappingGroup: null,
    mappingTemplates: [],
    mappingGuiSlot: null,
    anchorPath: null,
    useSavedPath: null,
    guiPreview: null,
    guiPreviewExpanded: false,
    fileQuery: "",
    expandedFolders: new Set(),
    activeSchematicPath: "",
    replacingSchematicPath: "",
    addingSchematicTarget: null,
    query: "",
    viewMode: "all",
    collapsedGroups: new Set(),
    templatePresentation: null,
    annotationPath: null,
    messageTokens: [],
    messageMacros: null,
    defaultLanguageOptions: [],
    defaultConfigOptions: [],
    defaultMiscUpgradeOptions: [],
    editorMode: "visual",
    navigationDrawerOpen: false,
    navigationPanel: "sections",
    remoteSession: null,
    draftRecovery: null,
    remoteIssueKey: "",
    remoteExpired: false,
    recoveryCodeDraft: null,
    workMoved: false,
    downloadingRecovery: false,
    saving: false
  };
}

export function displaySettingPath(path = []) {
  return Array.isArray(path) ? path.join(" \u2192 ") : String(path ?? "");
}

export function dangerButton(label, action, iconOnly = false) {
  const classes = iconOnly
    ? "editor-icon-button editor-interactive-surface editor-icon-button--danger d-inline-grid"
    : "btn btn-sm btn-site-danger d-inline-flex align-items-center gap-2";
  const node = iconOnly ? iconButton(label, "fa-solid fa-trash", classes) : element("button", classes);

  if (!iconOnly) {
    node.type = "button";
    node.title = label;
    node.setAttribute("aria-label", label);
    node.append(element("i", "fa-solid fa-trash"), document.createTextNode("Remove section"));
  }

  node.addEventListener("click", action);
  return node;
}

export function undoButton(label, action) {
  return headerIconButton(label, "fa-solid fa-rotate-left", action);
}

export function headerIconButton(label, iconClass, action) {
  const node = iconButton(label, iconClass, "editor-icon-button editor-interactive-surface d-inline-grid");
  node.addEventListener("click", action);
  return node;
}

export function appendSemanticBadges(container, owner) {
  const visibleSyntax = owner.syntax && owner.syntax.showBadge !== false ? owner.syntax : null;

  if (!visibleSyntax && !owner.annotations?.length) {
    return;
  }

  const badges = element("span", "editor-semantic-badges d-inline-flex flex-wrap align-items-center gap-1 ms-2");

  if (visibleSyntax) {
    badges.append(semanticBadge(visibleSyntax.label, visibleSyntax.kind));
  }

  for (const annotation of owner.annotations ?? []) {
    const badge = semanticBadge(annotation.label, annotation.id);
    badge.title = annotation.description;
    badges.append(badge);
  }

  container.append(badges);
}

export function inheritancePolicyText(annotations = []) {
  if (!annotations.length) {
    return "";
  }

  return `Inheritance rules: ${annotations.map((annotation) => annotation.label).join(", ")}. ${annotations.map((annotation) => annotation.description).join(" ")}`;
}

export function semanticBadge(label, kind) {
  return element(
    "span",
    `editor-pill fw-bold text-nowrap editor-badge editor-badge--syntax editor-badge--${kind} d-inline-flex align-items-center`,
    label
  );
}

export function sidebarChangeBadge(changeCount, label) {
  const badge = element(
    "span",
    "editor-pill fw-bold text-nowrap editor-sidebar-badge editor-sidebar-badge--changes d-inline-flex align-items-center justify-content-center flex-shrink-0 gap-1 text-center"
  );
  const icon = element("i", "fa-solid fa-pencil");
  icon.setAttribute("aria-hidden", "true");
  badge.title = label;
  badge.setAttribute("aria-label", label);
  badge.append(icon, document.createTextNode(String(changeCount)));
  return badge;
}

export function addonPill(addon) {
  const pill = element(
    "span",
    "editor-pill fw-bold text-nowrap editor-addon-pill flex-shrink-0 overflow-hidden",
    addon.label
  );
  pill.dataset.addon = addon.id;
  pill.title = `${addon.label} addon`;
  pill.setAttribute("aria-label", `${addon.label} addon`);
  return pill;
}

export function announceEditorToast(
  container,
  message,
  error = false,
  title = error ? "Something went wrong" : "Done"
) {
  showSiteToast({
    container,
    title,
    message,
    kind: error ? "is-error" : "is-success",
    delay: 5000,
    replace: true
  });
}
