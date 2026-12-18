import { element } from "./dom.js";
import { displayHelpText, labelForKey, labelForSection } from "./schema-options.js";
import { schematicPreviewsEnabled } from "./schematic-catalog.js";
import { GENERAL_SECTION } from "./settings-form.js";
import { workspaceSchematicFiles } from "./workspace-session.js";
import { parseSimpleLiteral, pathKey } from "./yaml-source.js";

const KIND_ORDER = {
  file: 1,
  schematic: 2,
  section: 3,
  group: 4,
  setting: 5
};

const KIND_LABELS = {
  file: "Config file",
  schematic: "Schematic",
  section: "Section",
  group: "Group",
  setting: "Setting"
};

const indexedEntryCache = new WeakMap();

export function buildImmediatePaletteItems(workspace, {
  activeSession = null,
  activeSections = [],
  activeSchemaId = ""
} = {}) {
  if (!workspace) {
    return [];
  }

  const items = [];
  const files = workspace.files ?? [];

  for (const session of files) {
    items.push(createPaletteItem({
      id: `file:${session.fileName}`,
      kind: "file",
      title: session.fileName.split("/").at(-1) || session.fileName,
      subtitle: `${session.fileName} · ${session.document.index.entries.length} entries`,
      fileName: session.fileName,
      path: [],
      changed: session.document.changes.size > 0,
      keywords: [session.fileName]
    }));
  }

  if (schematicPreviewsEnabled(workspace)) {
    for (const entry of workspaceSchematicFiles(workspace)) {
      items.push(createPaletteItem({
        id: `schematic:${entry.path}`,
        kind: "schematic",
        title: entry.path.split("/").at(-1) || entry.path,
        subtitle: entry.path,
        fileName: entry.path,
        changed: workspace.changedSupportFiles?.has(entry.path) ?? false,
        keywords: [entry.path, "schematic", "3d"]
      }));
    }
  }

  if (activeSession) {
    if (activeSections.length) {
      items.push(...collectActiveSectionItems(activeSession, activeSections, activeSchemaId));
    } else {
      items.push(...cachedFileItems(activeSession));
    }
  }

  return items;
}

export async function indexRemainingWorkspaceFiles(workspace, {
  excludeFileName = "",
  signal = null,
  onChunk,
  budgetMs = 8
} = {}) {
  if (!workspace?.files?.length) {
    return;
  }

  const pending = workspace.files.filter((session) => session.fileName !== excludeFileName);
  let cursor = 0;

  while (cursor < pending.length) {
    if (signal?.aborted) {
      return;
    }

    const start = performance.now();
    const chunk = [];

    while (cursor < pending.length) {
      if (signal?.aborted) {
        return;
      }

      const session = pending[cursor];
      cursor += 1;
      chunk.push(...cachedFileItems(session));

      if (performance.now() - start >= budgetMs) {
        break;
      }
    }

    if (chunk.length) {
      onChunk(chunk, { done: cursor >= pending.length });
    }

    if (cursor < pending.length) {
      await nextIdleSlice();
    }
  }
}

export function searchCommandPalette(items, rawQuery, {
  activeFileName = "",
  limit = 50
} = {}) {
  const query = String(rawQuery ?? "").trim().toLocaleLowerCase("en-US");

  if (!query) {
    return [];
  }

  const tokens = query.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const item of items) {
    if (!tokens.every((token) => item.searchText.includes(token))) {
      continue;
    }

    scored.push({
      item,
      score: matchScore(item, query, tokens, activeFileName)
    });
  }

  scored.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    return compareItems(left.item, right.item);
  });

  return scored.slice(0, limit).map(({ item }) => item);
}

const RECENT_KEY = "kingdomsx.editor.recent.v1";
const RECENT_LIMIT = 8;

export function createRecentDestinations(scope, storage = () => window.sessionStorage) {
  let ids = [];

  try {
    const saved = JSON.parse(storage().getItem(RECENT_KEY));

    if (scope && saved?.scope === scope && Array.isArray(saved.ids)) {
      ids = [...new Set(saved.ids.filter((id) => typeof id === "string"))].slice(0, RECENT_LIMIT);
    } else {
      storage().removeItem(RECENT_KEY);
    }
  } catch {
    // Keep recent files in memory when storage is disabled
  }

  const save = (next) => {
    ids = next;

    try {
      if (ids.length) {
        storage().setItem(RECENT_KEY, JSON.stringify({ scope, ids }));
      } else {
        storage().removeItem(RECENT_KEY);
      }
    } catch {
      // Recent destinations still work in memory
    }
  };

  return {
    remember(id) {
      if (ids[0] !== id) {
        save([id, ...ids.filter((other) => other !== id)].slice(0, RECENT_LIMIT));
      }
    },
    clear: () => save([]),
    resolve(items, previous = []) {
      if (!ids.length) {
        return [];
      }

      const matches = new Map(previous.map((item) => [item.id, item]));

      for (const item of items) {
        if (ids.includes(item.id)) {
          matches.set(item.id, item);
        }

        // General has no entry in the YAML index
        if (item.kind === "file") {
          const id = `section:${item.fileName}:${GENERAL_SECTION}`;

          if (ids.includes(id)) {
            matches.set(id, createPaletteItem({
              id, kind: "section", title: "General", fileName: item.fileName, sectionKey: GENERAL_SECTION
            }));
          }
        }
      }

      return ids.map((id) => matches.get(id)).filter(Boolean);
    }
  };
}

export function createCommandPaletteController(elements, {
  getWorkspace,
  getActiveSession,
  getActiveSections,
  getActiveSchemaId,
  canOpen,
  onSelectItem
}) {
  let activeWorkspace = null;
  let allItems = [];
  let visibleItems = [];
  let activeIndex = -1;
  let indexingController = null;
  let indexingDone = false;
  let lastTrigger = null;
  let recent = null;
  let recentItems = [];

  const remember = (fileName, { sectionKey = "", path = [], schematic = false } = {}) => {
    if (path.length) {
      const entry = getActiveSession()?.document.index.byPath.get(pathKey(path));
      const kind = entry?.container ? (path.length === 1 ? "section" : "group") : "setting";
      recent?.remember(`${kind}:${fileName}:${pathKey(path)}`);
    } else if (sectionKey) {
      recent?.remember(`section:${fileName}:${sectionKey}`);
    } else {
      recent?.remember(`${schematic ? "schematic" : "file"}:${fileName}`);
    }
  };

  const invalidate = (scope) => {
    recentItems = [];
    recent = createRecentDestinations(scope);
    indexingController?.abort();
    indexingController = null;
    activeWorkspace = null;
    allItems = [];
    visibleItems = [];
    activeIndex = -1;
    indexingDone = false;
    elements.paletteStatus.hidden = true;
  };

  const renderStatus = () => {
    const showStatus = Boolean(activeWorkspace) && !indexingDone;
    elements.paletteStatus.hidden = !showStatus;
    elements.paletteStatus.textContent = showStatus ? "Indexing remaining files…" : "";
  };

  const renderResults = () => {
    const searching = Boolean(elements.paletteInput.value.trim());
    elements.paletteRecent.hidden = searching || !visibleItems.length;
    elements.paletteResults.setAttribute("aria-label", searching ? "Search results" : "Recently opened");
    elements.paletteEmpty.hidden = visibleItems.length > 0 || !searching || !indexingDone;
    elements.paletteBody.hidden = !visibleItems.length;
    elements.paletteInput.setAttribute("aria-expanded", String(visibleItems.length > 0));

    if (!visibleItems.length) {
      elements.paletteResults.replaceChildren();
      elements.paletteInput.removeAttribute("aria-activedescendant");
      return;
    }

    const titleCounts = new Map();

    for (const item of visibleItems) {
      titleCounts.set(item.title, (titleCounts.get(item.title) ?? 0) + 1);
    }

    const nodes = visibleItems.map((item, index) => {
      const selected = index === activeIndex;
      const option = element("button", `editor-palette-item cursor-pointer d-grid gap-1 min-w-0 text-start px-3 py-2${selected ? " is-selected" : ""}`);
      option.type = "button";
      option.tabIndex = -1;
      option.id = `editor-palette-option-${index}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", selected ? "true" : "false");

      const top = element("div", "d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-1 gap-sm-2 min-w-0");
      const titleGroup = element("div", "d-flex align-items-center gap-2 min-w-0");
      const title = titleCounts.get(item.title) > 1 && item.path.length > 1
        ? [...item.path.slice(0, -1).map((key) => labelForKey(String(key))), item.title].join(" → ")
        : item.title;
      titleGroup.append(
        element("span", "editor-pill fw-bold text-nowrap flex-shrink-0", item.kindLabel),
        element("strong", "text-truncate", title)
      );
      top.append(titleGroup);

      const badges = element("span", "editor-search-origin d-flex align-items-center gap-2 min-w-0");

      if (item.changed) {
        badges.append(element("span", "editor-pill fw-bold text-nowrap text-warning", "Changed"));
      }

      const file = element("span", "editor-palette-item-meta text-truncate", item.fileName);
      file.title = item.fileName;
      badges.append(file);
      top.append(badges);
      option.append(top);

      if (item.subtitle) {
        option.append(element("span", "editor-palette-item-meta editor-search-description overflow-hidden", item.subtitle));
      }

      option.addEventListener("mousemove", () => {
        if (index !== activeIndex) {
          setSelection(index, { scroll: false });
        }
      });
      option.addEventListener("click", () => {
        void activateItem(item);
      });
      return option;
    });

    elements.paletteResults.replaceChildren(...nodes);

    if (activeIndex >= 0) {
      elements.paletteInput.setAttribute("aria-activedescendant", nodes[activeIndex].id);
    } else {
      elements.paletteInput.removeAttribute("aria-activedescendant");
    }
  };

  const updateResults = ({ preserveSelection = false } = {}) => {
    if (!elements.paletteDialog.open) {
      return;
    }

    const selectedId = preserveSelection ? (visibleItems[activeIndex]?.id ?? "") : "";
    const query = elements.paletteInput.value.trim();
    visibleItems = query
      ? searchCommandPalette(allItems, query, { activeFileName: getActiveSession()?.fileName ?? "" })
      : recentItems;
    activeIndex = selectedId ? visibleItems.findIndex((item) => item.id === selectedId) : -1;
    renderResults();

    if (!preserveSelection) {
      elements.paletteBody.scrollTop = 0;
    }
  };

  const setSelection = (nextIndex, { scroll = true } = {}) => {
    const count = visibleItems.length;

    if (!count) {
      return;
    }

    activeIndex = ((nextIndex % count) + count) % count;
    const children = [...elements.paletteResults.children];

    children.forEach((child, index) => {
      const selected = index === activeIndex;
      child.classList.toggle("is-selected", selected);
      child.setAttribute("aria-selected", selected ? "true" : "false");

      if (selected) {
        elements.paletteInput.setAttribute("aria-activedescendant", child.id);

        if (scroll) {
          child.scrollIntoView({ block: "nearest" });
        }
      }
    });
  };

  const activateItem = async (item) => {
    lastTrigger = null;
    elements.paletteDialog.close();
    await onSelectItem(item);
  };

  const restoreTriggerFocus = () => {
    if (!lastTrigger?.isConnected || lastTrigger.closest("[inert]")) {
      return;
    }

    const styles = window.getComputedStyle(lastTrigger);

    if (styles.display !== "none" && styles.visibility !== "hidden") {
      lastTrigger.focus({ preventScroll: true });
    }
  };

  const open = async (trigger = null) => {
    if (elements.paletteDialog.open) {
      elements.paletteDialog.close();
      return;
    }

    const workspace = getWorkspace();

    if (!workspace || !canOpen()) {
      return;
    }

    lastTrigger = trigger ?? (document.activeElement instanceof Element ? document.activeElement : null);
    indexingController?.abort();
    const controller = new AbortController();
    indexingController = controller;
    activeWorkspace = workspace;

    const activeSession = getActiveSession();
    const activeSections = getActiveSections();
    const activeSchemaId = getActiveSchemaId();
    const backgroundCount = (workspace.files ?? []).filter((file) => file !== activeSession).length;

    allItems = buildImmediatePaletteItems(workspace, {
      activeSession,
      activeSections,
      activeSchemaId
    });
    recentItems = recent?.resolve(allItems) ?? [];
    indexingDone = backgroundCount === 0;
    elements.paletteInput.removeAttribute("aria-activedescendant");
    elements.paletteInput.value = "";
    elements.paletteDialog.showModal();
    renderStatus();
    updateResults();
    elements.paletteInput.focus();

    if (backgroundCount === 0) {
      return;
    }

    await indexRemainingWorkspaceFiles(workspace, {
      excludeFileName: activeSession?.fileName ?? "",
      signal: controller.signal,
      onChunk: (chunk, { done }) => {
        if (controller.signal.aborted || workspace !== getWorkspace()) {
          return;
        }

        allItems.push(...chunk);
        recentItems = recent?.resolve(chunk, recentItems) ?? [];

        if (done) {
          indexingDone = true;
        }

        renderStatus();
        updateResults({ preserveSelection: true });
      }
    });

    if (!controller.signal.aborted && workspace === getWorkspace()) {
      indexingDone = true;
      renderStatus();
      renderResults();
    }
  };

  const toggle = (trigger = null) => {
    if (elements.paletteDialog.open) {
      elements.paletteDialog.close();
      return true;
    }

    if (!getWorkspace() || !canOpen()) {
      return false;
    }

    void open(trigger);
    return true;
  };

  elements.paletteClearRecent.addEventListener("click", () => {
    recent?.clear();
    recentItems = [];
    updateResults();
    elements.paletteInput.focus();
  });
  elements.paletteOpen.addEventListener("click", (event) => {
    void open(event.currentTarget);
  });
  elements.paletteCloseButtons.forEach((button) => {
    button.addEventListener("click", () => elements.paletteDialog.close());
  });
  elements.paletteDialog.addEventListener("close", () => {
    indexingController?.abort();
    restoreTriggerFocus();
  });
  elements.paletteInput.addEventListener("input", updateResults);
  elements.paletteInput.addEventListener("keydown", (event) => {
    if (event.isComposing) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      elements.paletteDialog.close();
      return;
    }

    if (!visibleItems.length) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelection(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelection(activeIndex < 0 ? visibleItems.length - 1 : activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setSelection(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setSelection(visibleItems.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = visibleItems[activeIndex] ?? (elements.paletteInput.value.trim() ? visibleItems[0] : null);

      if (item) {
        void activateItem(item);
      }
    }
  });

  return {
    open,
    toggle,
    remember,
    invalidate
  };
}

function collectActiveSectionItems(session, sections, schemaId) {
  const items = [];

  for (const section of sections) {
    const sectionTitle = labelForSection(schemaId, section.key, section.label);
    const targetPath = section.path ?? [];
    const help = displayHelpText(section.comments?.join(" ") || section.typeDescription || "");

    items.push(createPaletteItem({
      id: `section:${session.fileName}:${section.key}`,
      kind: "section",
      title: sectionTitle,
      subtitle: help || `${section.fieldCount} settings`,
      fileName: session.fileName,
      path: targetPath,
      sectionKey: section.key,
      dotPath: section.path?.join(".") || (section.key === GENERAL_SECTION ? "General" : section.key),
      changed: section.path?.length ? session.document.changes.has(pathKey(section.path)) : false,
      keywords: [section.key, help]
    }));

    collectOwnerItems(items, session, section, section.key);
  }

  return items;
}

function collectOwnerItems(items, session, owner, sectionKey) {
  for (const field of owner.fields ?? []) {
    const dotPath = field.path.join(".");
    const title = field.label || labelForKey(String(field.path.at(-1) ?? ""));
    const valuePreview = summarizeFieldValue(field.entry);
    const help = displayHelpText(field.comments?.join(" ") || field.typeDescription || "");

    items.push(createPaletteItem({
      id: `setting:${session.fileName}:${pathKey(field.path)}`,
      kind: "setting",
      title,
      subtitle: help || (valuePreview ? `${dotPath} · ${valuePreview}` : dotPath),
      fileName: session.fileName,
      path: [...field.path],
      sectionKey,
      dotPath,
      changed: session.document.changes.has(pathKey(field.path)),
      keywords: [field.entry.key, dotPath, help, valuePreview]
    }));
  }

  for (const group of owner.groups ?? []) {
    const dotPath = group.path.join(".");
    const title = group.label || labelForKey(String(group.path.at(-1) ?? ""));
    const help = displayHelpText(group.comments?.join(" ") || group.typeDescription || "");

    items.push(createPaletteItem({
      id: `group:${session.fileName}:${pathKey(group.path)}`,
      kind: "group",
      title,
      subtitle: help || dotPath,
      fileName: session.fileName,
      path: [...group.path],
      sectionKey,
      dotPath,
      changed: session.document.changes.has(pathKey(group.path)),
      keywords: [group.path.at(-1) ?? "", dotPath, help]
    }));

    collectOwnerItems(items, session, group, sectionKey);
  }
}

function cachedFileItems(session) {
  const index = session.document.index;
  let descriptors = indexedEntryCache.get(index);

  if (!descriptors) {
    descriptors = buildEntryDescriptors(session.fileName, index);
    indexedEntryCache.set(index, descriptors);
  }

  const changes = session.document.changes;

  if (!changes.size) {
    return descriptors;
  }

  return descriptors.map((item) => {
    const key = pathKey(item.path);

    return changes.has(key) ? { ...item, changed: true } : item;
  });
}

function buildEntryDescriptors(fileName, index) {
  const items = [];

  for (const entry of index.entries ?? []) {
    const dotPath = entry.path.join(".");
    const title = labelForKey(entry.key);
    const valuePreview = summarizeFieldValue(entry);
    const commentText = displayHelpText((entry.comments ?? []).join(" "));
    const kind = entry.path.length === 1 && entry.container
      ? "section"
      : entry.container
        ? "group"
        : "setting";

    items.push(createPaletteItem({
      id: `${kind}:${fileName}:${pathKey(entry.path)}`,
      kind,
      title,
      subtitle: commentText || (valuePreview ? `${dotPath} · ${valuePreview}` : dotPath),
      fileName,
      path: [...entry.path],
      dotPath,
      changed: false,
      keywords: [entry.key, dotPath, commentText, valuePreview]
    }));
  }

  return items;
}

function createPaletteItem({
  id,
  kind,
  title,
  subtitle = "",
  fileName,
  path = [],
  sectionKey = "",
  dotPath = path.join("."),
  changed = false,
  keywords = []
}) {
  const normalizedTitle = String(title ?? "").toLocaleLowerCase("en-US");
  const normalizedFile = String(fileName ?? "").toLocaleLowerCase("en-US");
  const normalizedDotPath = String(dotPath ?? "").toLocaleLowerCase("en-US");
  const normalizedSubtitle = String(subtitle ?? "").toLocaleLowerCase("en-US");
  const normalizedKeywords = keywords.map((word) => String(word ?? "").toLocaleLowerCase("en-US"));

  return {
    id,
    kind,
    kindLabel: KIND_LABELS[kind] ?? kind,
    title,
    subtitle,
    fileName,
    path,
    sectionKey,
    changed,
    normalizedTitle,
    normalizedFile,
    normalizedDotPath,
    searchText: [
      normalizedTitle,
      normalizedFile,
      normalizedDotPath,
      normalizedSubtitle,
      ...normalizedKeywords
    ].filter(Boolean).join(" ")
  };
}

function summarizeFieldValue(entry) {
  if (!entry || entry.container) {
    return "";
  }

  const parsed = parseSimpleLiteral(entry.source).value;
  const text = String(parsed ?? entry.source ?? "").trim();

  if (!text) {
    return "";
  }

  return text.length > 48 ? `${text.slice(0, 45)}...` : text;
}

function matchScore(item, query, tokens, activeFileName) {
  let score = 0;

  if (item.normalizedDotPath === query || item.normalizedTitle === query || item.normalizedFile === query) {
    score += 120;
  } else if (
    item.normalizedTitle.startsWith(query)
    || item.normalizedDotPath.startsWith(query)
    || item.normalizedDotPath.split(".").at(-1)?.startsWith(query)
  ) {
    score += 75;
  } else if (item.normalizedTitle.includes(query) || item.normalizedDotPath.includes(query)) {
    score += 45;
  } else if (item.normalizedFile.includes(query)) {
    score += 35;
  }

  for (const token of tokens) {
    if (item.normalizedTitle.includes(token)) {
      score += 12;
    }

    if (item.normalizedDotPath.includes(token)) {
      score += 10;
    }

    if (item.normalizedFile.includes(token)) {
      score += 8;
    }
  }

  score += Math.max(0, 18 - (KIND_ORDER[item.kind] ?? 5) * 3);

  if (item.fileName === activeFileName) {
    score += 9;
  }

  if (item.changed) {
    score += 4;
  }

  return score;
}

function compareItems(left, right) {
  const kindDelta = (KIND_ORDER[left.kind] ?? 9) - (KIND_ORDER[right.kind] ?? 9);

  if (kindDelta !== 0) {
    return kindDelta;
  }

  return left.title.localeCompare(right.title, "en-US");
}

function nextIdleSlice() {
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    return new Promise((resolve) => window.requestIdleCallback(() => resolve(), { timeout: 60 }));
  }

  return new Promise((resolve) => setTimeout(resolve, 0));
}
