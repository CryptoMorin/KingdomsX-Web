const DEFAULT_STUCK_HEADER_HEIGHT = 40;
const DEFAULT_MOBILE_STUCK_HEADER_HEIGHT = 52;
const STUCK_THRESHOLD_EPSILON = 0.5;
const PIN_CLEARANCE = 1;
const MOBILE_STICKY_QUERY = "(max-width: 767.98px)";

export function createStickyGroupHeaders({
  shell,
  scroll,
  header,
  tools,
  content,
  form,
  desktop,
  mobile,
  prefersReducedMotion
}) {
  let entries = [];
  let activeDesktopEntries = [];
  const desktopSlots = [];
  let desktopVisible = false;
  let activeMobileEntry = null;
  let usesSelfScroll = true;
  let headerHeight = 0;
  let toolsHeight = 0;
  let stuckHeight = DEFAULT_STUCK_HEADER_HEIGHT;
  let mobileStuckHeight = DEFAULT_MOBILE_STUCK_HEADER_HEIGHT;
  let geometryDirty = true;
  let frame = 0;
  const mobileQuery = window.matchMedia(MOBILE_STICKY_QUERY);
  const mobileSummary = mobile.details.querySelector(":scope > summary");

  const resizeObserver = new ResizeObserver(invalidate);

  for (const element of [header, tools, content, form]) {
    if (element) {
      resizeObserver.observe(element);
    }
  }

  scroll.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", invalidate, { passive: true });
  mobileQuery.addEventListener("change", invalidate);
  mobile.pin.addEventListener("click", () => {
    if (activeMobileEntry) {
      scrollToGroup(activeMobileEntry.group);
    }
  });
  mobile.details.addEventListener("toggle", () => {
    if (mobile.details.open && !activeMobileEntry?.ancestors.length) {
      mobile.details.open = false;
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (mobile.details.open && !mobile.details.contains(event.target)) {
      mobile.details.open = false;
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mobile.details.open) {
      mobile.details.open = false;
      mobileSummary.focus();
    }
  });

  function refresh() {
    entries = [...form.querySelectorAll(".editor-group")]
      .map((group) => {
        const groupHeader = group.querySelector(":scope > .editor-group-header");

        if (!groupHeader) {
          return null;
        }

        const titleNode = groupHeader.querySelector(".editor-group-title");
        const keyNode = groupHeader.querySelector(".editor-group-key");
        const badgesNode = groupHeader.querySelector(".editor-semantic-badges");

        return {
          group,
          header: groupHeader,
          title: titleNode?.textContent ?? "",
          key: keyNode?.textContent ?? "",
          label: group.dataset.groupLabel || titleNode?.textContent || "",
          badgesNode,
          depth: Number(group.style.getPropertyValue("--editor-group-depth") || 1),
          ancestors: [],
          start: 0,
          end: 0,
          left: 0,
          width: 0
        };
      })
      .filter(Boolean);

    const entriesByGroup = new Map(entries.map((entry) => [entry.group, entry]));

    for (const entry of entries) {
      let parent = entry.group.parentElement?.closest(".editor-group");

      while (parent) {
        const parentEntry = entriesByGroup.get(parent);

        if (parentEntry) {
          entry.ancestors.unshift(parentEntry);
        }

        parent = parent.parentElement?.closest(".editor-group");
      }
    }

    clearDesktopHeader();
    clearMobileHeader();
    invalidate();
  }

  function invalidate() {
    geometryDirty = true;
    schedule();
  }

  function schedule() {
    if (frame) {
      return;
    }

    frame = window.requestAnimationFrame(update);
  }

  function update() {
    frame = 0;

    if (geometryDirty && !measureGeometry()) {
      return;
    }

    updateStuckStates();
  }

  function measureGeometry() {
    const nextUsesSelfScroll = scroll.scrollHeight > scroll.clientHeight + 1;
    const headerStyle = getComputedStyle(header);
    const toolsStyle = getComputedStyle(tools);
    const shellStyle = getComputedStyle(shell);
    const scrollStyle = getComputedStyle(scroll);
    const nextHeaderHeight = ["absolute", "fixed"].includes(headerStyle.position)
      ? header.getBoundingClientRect().height
      : 0;
    const nextToolsHeight = toolsStyle.position === "sticky"
      ? tools.getBoundingClientRect().height
      : 0;
    const nextStuckHeight = Number.parseFloat(
      scrollStyle.getPropertyValue("--editor-stuck-header-height")
    ) || DEFAULT_STUCK_HEADER_HEIGHT;
    const nextMobileStuckHeight = mobileQuery.matches
      ? mobile.root.querySelector(".editor-mobile-group-sticky-header").getBoundingClientRect().height
        || DEFAULT_MOBILE_STUCK_HEADER_HEIGHT
      : DEFAULT_MOBILE_STUCK_HEADER_HEIGHT;
    const currentHeaderOffset = Number.parseFloat(
      shellStyle.getPropertyValue("--editor-header-offset")
    ) || 0;
    const currentToolsOffset = Number.parseFloat(
      scrollStyle.getPropertyValue("--editor-tools-offset")
    ) || 0;

    const headerOffsetChanged = Math.abs(currentHeaderOffset - nextHeaderHeight) > STUCK_THRESHOLD_EPSILON;
    const toolsOffsetChanged = Math.abs(currentToolsOffset - nextToolsHeight) > STUCK_THRESHOLD_EPSILON;

    if (headerOffsetChanged) {
      shell.style.setProperty("--editor-header-offset", `${nextHeaderHeight}px`);
    }

    if (toolsOffsetChanged) {
      scroll.style.setProperty("--editor-tools-offset", `${nextToolsHeight}px`);
    }

    if (headerOffsetChanged || toolsOffsetChanged) {
      schedule();
      return false;
    }

    const scrollBounds = nextUsesSelfScroll ? scroll.getBoundingClientRect() : null;
    const desktopBounds = desktop && !mobileQuery.matches ? desktop.getBoundingClientRect() : null;
    const scrollPosition = nextUsesSelfScroll ? scroll.scrollTop : window.scrollY;
    const origin = nextUsesSelfScroll ? scrollBounds.top : 0;
    const measuredEntries = entries.map((entry) => {
      const groupBounds = entry.group.getBoundingClientRect();

      return {
        entry,
        start: groupBounds.top + entry.group.clientTop - origin + scrollPosition,
        end: groupBounds.bottom - origin + scrollPosition,
        left: desktopBounds ? groupBounds.left - desktopBounds.left : 0,
        width: groupBounds.width
      };
    });

    usesSelfScroll = nextUsesSelfScroll;
    headerHeight = nextHeaderHeight;
    toolsHeight = nextToolsHeight;
    stuckHeight = nextStuckHeight;
    mobileStuckHeight = nextMobileStuckHeight;

    for (const measurement of measuredEntries) {
      const { entry, start, end, left, width } = measurement;
      entry.start = start;
      entry.end = end;
      entry.left = left;
      entry.width = width;
    }

    if (activeDesktopEntries.length) {
      syncDesktopSlotGeometry();
    }

    geometryDirty = false;

    return true;
  }

  function updateStuckStates() {
    const scrollPosition = usesSelfScroll ? scroll.scrollTop : window.scrollY;

    if (mobileQuery.matches) {
      clearDesktopHeader();
      updateMobileState(scrollPosition);
      return;
    }

    clearMobileHeader();

    const nextDesktop = [];

    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const stickyTop = stickyOffset(entry.depth);

      if (entry.start < scrollPosition + stickyTop - STUCK_THRESHOLD_EPSILON
        && entry.end > scrollPosition + stickyTop + stuckHeight) {
        nextDesktop.push(entry);
      }
    }

    if (sameEntryList(activeDesktopEntries, nextDesktop)) {
      return;
    }

    renderDesktopHeader(nextDesktop);
    activeDesktopEntries = nextDesktop;
  }

  function renderDesktopHeader(stuckEntries) {
    if (!desktop) {
      return;
    }

    while (desktopSlots.length < stuckEntries.length) {
      const slot = createDesktopSlot();
      desktopSlots.push(slot);
      desktop.append(slot.root);
    }

    for (let index = 0; index < desktopSlots.length; index += 1) {
      const slot = desktopSlots[index];
      const entry = stuckEntries[index] ?? null;

      if (!entry) {
        if (slot.entry) {
          slot.entry = null;
          slot.root.classList.remove("is-stuck");
          delete slot.root.dataset.optionPath;
          slot.pin.tabIndex = -1;
        }
        continue;
      }

      if (slot.entry === entry) {
        continue;
      }

      slot.entry = entry;
      slot.root.classList.add("is-stuck");
      slot.root.style.setProperty("--editor-group-depth", String(entry.depth));

      if (entry.group.dataset.optionPath) {
        slot.root.dataset.optionPath = entry.group.dataset.optionPath;
      } else {
        delete slot.root.dataset.optionPath;
      }

      slot.title.textContent = entry.title;

      if (entry.key) {
        slot.key.textContent = entry.key;
        slot.key.classList.remove("d-none");
      } else {
        slot.key.classList.add("d-none");
      }

      if (entry.badgesNode) {
        slot.badges.replaceChildren(entry.badgesNode.cloneNode(true));
        slot.badges.classList.remove("d-none");
      } else if (!slot.badges.classList.contains("d-none")) {
        slot.badges.replaceChildren();
        slot.badges.classList.add("d-none");
      }

      const jumpLabel = `Jump to top of ${entry.label}`;
      slot.pin.setAttribute("aria-label", jumpLabel);
      slot.pin.title = jumpLabel;
      slot.pin.tabIndex = 0;
      applyDesktopSlotGeometry(slot, entry);
    }

    const hasStuck = stuckEntries.length > 0;

    if (desktopVisible !== hasStuck) {
      desktopVisible = hasStuck;
      desktop.setAttribute("aria-hidden", hasStuck ? "false" : "true");
      desktop.inert = !hasStuck;
    }
  }

  function createDesktopSlot() {
    const root = document.createElement("div");
    root.className = "editor-group-sticky";

    const stickyHeader = document.createElement("div");
    stickyHeader.className = "editor-group-sticky-header editor-sticky-group-header px-3 d-flex align-items-center gap-2";

    const stickyHeading = document.createElement("div");
    stickyHeading.className = "editor-group-heading min-w-0 flex-grow-1";

    const stickyTitleRow = document.createElement("div");
    stickyTitleRow.className = "d-flex align-items-center gap-2 min-w-0";

    const title = document.createElement("span");
    title.className = "editor-group-title editor-item-title overflow-hidden fw-bold text-nowrap";
    stickyTitleRow.append(title);

    const key = document.createElement("code");
    key.className = "editor-group-key d-block text-truncate d-none";
    stickyTitleRow.append(key);

    const badges = document.createElement("span");
    badges.className = "d-inline-flex align-items-center gap-2 d-none";
    stickyTitleRow.append(badges);

    stickyHeading.append(stickyTitleRow);

    const stickyActions = document.createElement("div");
    stickyActions.className = "editor-group-actions d-flex align-items-center flex-shrink-0";

    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "editor-icon-button editor-interactive-surface d-inline-grid editor-group-pin flex-shrink-0";
    pin.tabIndex = -1;

    const icon = document.createElement("i");
    icon.className = "fa-solid fa-arrow-up";
    icon.setAttribute("aria-hidden", "true");
    pin.append(icon);

    const slot = { root, title, key, badges, pin, entry: null, left: -1, width: -1 };
    pin.addEventListener("click", () => {
      if (slot.entry) {
        scrollToGroup(slot.entry.group);
      }
    });

    stickyActions.append(pin);
    stickyHeader.append(stickyHeading, stickyActions);
    root.append(stickyHeader);

    return slot;
  }

  function applyDesktopSlotGeometry(slot, entry) {
    if (slot.left !== entry.left) {
      slot.left = entry.left;
      slot.root.style.left = `${entry.left}px`;
    }

    if (slot.width !== entry.width) {
      slot.width = entry.width;
      slot.root.style.width = `${entry.width}px`;
    }
  }

  function syncDesktopSlotGeometry() {
    for (const slot of desktopSlots) {
      if (slot.entry) {
        applyDesktopSlotGeometry(slot, slot.entry);
      }
    }
  }

  function clearDesktopHeader() {
    if (!desktop || (!activeDesktopEntries.length && !desktopVisible)) {
      return;
    }

    activeDesktopEntries = [];
    desktopVisible = false;

    for (const slot of desktopSlots) {
      if (slot.entry) {
        slot.entry = null;
        slot.root.classList.remove("is-stuck");
        delete slot.root.dataset.optionPath;
        slot.pin.tabIndex = -1;
      }
    }

    desktop.setAttribute("aria-hidden", "true");
    desktop.inert = true;
  }

  function updateMobileState(scrollPosition) {
    const stickyTop = headerHeight + toolsHeight;
    let active = null;

    for (const entry of entries) {
      const withinGroup = entry.start < scrollPosition + stickyTop - STUCK_THRESHOLD_EPSILON
        && entry.end > scrollPosition + stickyTop + mobileStuckHeight;

      if (withinGroup && (!active
        || entry.depth > active.depth
        || (entry.depth === active.depth && entry.start > active.start))) {
        active = entry;
      }
    }

    if (activeMobileEntry !== active) {
      renderMobileHeader(active);
    }

    const stuck = Boolean(active);
    mobile.root.classList.toggle("is-stuck", stuck);
    mobile.root.setAttribute("aria-hidden", stuck ? "false" : "true");
    mobile.root.inert = !stuck;
    mobile.pin.tabIndex = stuck ? 0 : -1;
  }

  function clearMobileHeader() {
    if (!activeMobileEntry && !mobile.root.classList.contains("is-stuck")) {
      return;
    }

    renderMobileHeader(null);
    mobile.root.classList.remove("is-stuck");
    mobile.root.setAttribute("aria-hidden", "true");
    mobile.root.inert = true;
    mobile.pin.tabIndex = -1;
  }

  function renderMobileHeader(entry) {
    activeMobileEntry = entry;
    mobile.details.open = false;
    mobile.title.textContent = entry?.title ?? "";
    mobile.key.textContent = entry?.key ?? "";
    mobile.key.hidden = !entry?.key;
    mobile.context.textContent = entry ? compactAncestorPath(entry.ancestors) : "";
    mobile.pin.setAttribute("aria-label", entry ? `Jump to top of ${entry.title}` : "Jump to group");
    const hasAncestors = Boolean(entry?.ancestors.length);
    mobile.details.classList.toggle("has-ancestors", hasAncestors);
    mobileSummary.tabIndex = hasAncestors ? 0 : -1;

    if (hasAncestors) {
      mobileSummary.setAttribute("aria-label", `Show parent groups for ${entry.title}`);
    } else {
      mobileSummary.removeAttribute("aria-label");
    }

    const tree = document.createElement("ul");
    tree.className = "editor-tree editor-mobile-group-tree list-unstyled p-0";
    tree.setAttribute("aria-label", "Parent groups");
    let branch = tree;

    for (const [index, ancestor] of (entry?.ancestors ?? []).entries()) {
      const item = document.createElement("li");
      item.className = "editor-tree-item editor-mobile-group-tree-item is-last min-w-0";

      if (index) {
        item.dataset.depthTone = String(((index - 1) % 8) + 1);
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "editor-mobile-group-ancestor d-flex align-items-center gap-2 w-100 border-0 text-start";
      button.setAttribute("aria-label", `Jump to ${ancestor.title}`);

      const title = document.createElement("span");
      title.className = "d-block min-w-0 flex-grow-1 text-truncate";
      title.textContent = ancestor.title;
      button.append(title);

      if (ancestor.key) {
        const key = document.createElement("code");
        key.className = "d-block text-truncate";
        key.textContent = ancestor.key;
        button.append(key);
      }

      button.addEventListener("click", () => {
        mobile.details.open = false;
        scrollToGroup(ancestor.group);
      });
      item.append(button);
      branch.append(item);

      if (index < entry.ancestors.length - 1) {
        const children = document.createElement("ul");
        children.className = "editor-tree editor-mobile-group-tree list-unstyled p-0";
        item.append(children);
        branch = children;
      }
    }

    mobile.ancestors.replaceChildren(...(hasAncestors ? [tree] : []));
  }

  function stickyOffset(depth) {
    const depthOffset = mobileQuery.matches ? 0 : Math.max(0, depth - 1) * stuckHeight;

    return headerHeight + toolsHeight + depthOffset;
  }

  function scrollToGroup(group, { instant = false } = {}) {
    const entry = entries.find((candidate) => candidate.group === group);

    if (!entry) {
      return;
    }

    if (geometryDirty && !measureGeometry()) {
      window.requestAnimationFrame(() => scrollToGroup(group, { instant }));
      return;
    }

    focusOriginalHeader(entry.header);
    const target = Math.max(0, entry.start - stickyOffset(entry.depth) - PIN_CLEARANCE);
    const behavior = instant || prefersReducedMotion() ? "instant" : "smooth";

    if (usesSelfScroll) {
      scroll.scrollTo({ top: target, behavior });
    } else {
      window.scrollTo({ top: target, behavior });
    }

    schedule();
  }

  return {
    invalidate,
    refresh,
    schedule,
    scrollToGroup
  };
}

function sameEntryList(left, right) {
  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }

  return true;
}

function compactAncestorPath(ancestors) {
  const labels = ancestors.map((entry) => entry.title);

  if (!labels.length) {
    return "";
  }

  if (labels.length <= 4) {
    return labels.join(" → ");
  }

  return `${labels.slice(0, 3).join(" → ")} → … → ${labels.at(-1)}`;
}

function focusOriginalHeader(header) {
  if (!header) {
    return;
  }

  const originalTabIndex = header.getAttribute("tabindex");
  header.tabIndex = -1;
  header.focus({ preventScroll: true });
  header.addEventListener("blur", () => {
    if (originalTabIndex === null) {
      header.removeAttribute("tabindex");
    } else {
      header.setAttribute("tabindex", originalTabIndex);
    }
  }, { once: true });
}
