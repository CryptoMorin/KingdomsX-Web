import { Dropdown, Modal } from "bootstrap";
import { createLanguageMenu, createOptionLabel } from "./language-picker.js";
import { publicDirectoryPath } from "./listing-presentation.ts";
import {
  normalizeServerLanguageFilter,
  normalizeServerRegionFilter,
  normalizeServerSearchQuery,
  SERVER_LANGUAGES,
  SERVER_REGIONS,
  SERVER_SORT_OPTIONS,
  serverLanguageLabel,
  serverRegionLabel,
  serverSortLabel,
} from "../../../server-listing-metadata";

const DEFAULT_SORT = "newest";
const cleanSort = (value) => SERVER_SORT_OPTIONS.some((sort) => sort.value === value) ? value : DEFAULT_SORT;

const cleanPageNumber = (value) => {
  const page = Number(value);

  return Number.isInteger(page) && page > 0 ? page : 1;
};

const directoryBasePath = () =>
  window.location.pathname === "/servers" || window.location.pathname.startsWith("/servers/")
    ? "/servers"
    : "";

export const directoryPath = (status, page, sort = DEFAULT_SORT, region = "", language = "", query = "") =>
  publicDirectoryPath(status, page, sort, directoryBasePath(), region, language, query);

export const readDirectoryStateFromUrl = (renderedPath) => {
  const url = new URL(renderedPath ?? window.location.href, window.location.origin);
  const query = url.searchParams;
  const segments = url.pathname
    .replace(/\/+$/, "")
    .split("/")
    .filter(Boolean);

  if (segments[0] === "servers") {
    segments.shift();
  }

  let status = "online";
  let region = "";
  let language = "";
  let page = 1;
  let sort = cleanSort(query.get("sort"));

  if (segments[0] === "all" || segments[0] === "online" || segments[0] === "offline") {
    status = segments.shift() ?? "online";
  }

  if (segments[0] === "region") {
    segments.shift();
    region = segments.shift() ?? "";
  }

  if (segments[0] === "language") {
    segments.shift();
    language = segments.shift() ?? "";
  }

  if (segments[0] === "sort") {
    segments.shift();
    sort = cleanSort(segments.shift());
  }

  if (segments[0] === "page") {
    page = cleanPageNumber(segments[1]);
  }

  return {
    page,
    status,
    sort,
    region: normalizeServerRegionFilter(query.get("region") ?? region),
    language: normalizeServerLanguageFilter(query.get("language") ?? language),
    query: normalizeServerSearchQuery(query.get("q")),
  };
};

const updateFilterControls = (filters, status, sort = DEFAULT_SORT, region = "", language = "", query = "") => {
  filters?.querySelectorAll("[data-server-filter]").forEach((filter) => {
    const filterStatus = filter instanceof HTMLElement ? filter.dataset.serverFilter ?? "all" : "all";
    const active = filterStatus === status;
    filter.classList.toggle("is-active", active);

    if (filter instanceof HTMLAnchorElement) {
      filter.href = directoryPath(filterStatus, 1, sort, region, language, query);
    }

    if (active) {
      filter.setAttribute("aria-current", "page");
    } else {
      filter.removeAttribute("aria-current");
    }
  });
};

const scrollOptionIntoContainer = (container, option) => {
  if (!(container instanceof HTMLElement) || !(option instanceof HTMLElement)) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const optionRect = option.getBoundingClientRect();

  if (optionRect.top < containerRect.top) {
    container.scrollTop -= containerRect.top - optionRect.top;
  } else if (optionRect.bottom > containerRect.bottom) {
    container.scrollTop += optionRect.bottom - containerRect.bottom;
  }
};

const createDirectoryFilterDropdown = (picker, entries, withSearch = false) => {
  const toggle = picker.querySelector("button");
  const label = toggle.querySelector(".text-truncate");
  const menu = picker.querySelector(".dropdown-menu");
  const dropdown = Dropdown.getOrCreateInstance(toggle, { autoClose: "outside" });
  const items = new Map();
  let value;

  const select = (nextValue) => {
    const selected = entries.find((entry) => entry.value === nextValue) ?? entries[0];
    value = selected.value;
    label.textContent = selected.label;
    toggle.classList.toggle("is-active", Boolean(value));

    for (const [key, option] of items) {
      option.classList.toggle("is-active", key === value);
      option.setAttribute("aria-pressed", String(key === value));
    }
  };

  const createOption = (entry) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "dropdown-item servers-filter-option align-items-center gap-2 p-2 rounded-2";
    option.addEventListener("click", () => {
      select(entry.value);
      dropdown.hide();
      toggle.focus({ preventScroll: true });
    });

    const check = document.createElement("i");
    check.className = "fa-solid fa-check servers-filter-check flex-shrink-0";
    check.setAttribute("aria-hidden", "true");
    option.append(createOptionLabel(entry), check);
    items.set(entry.value, option);

    return option;
  };

  const languageMenu = withSearch ? createLanguageMenu(menu, toggle, entries, createOption) : null;

  if (!languageMenu) {
    menu.append(...entries.map(createOption));
  }

  // Bootstrap handles arrows at document capture, before the menu gets the event
  const navigate = (event) => {
    if (!picker.contains(event.target)) {
      return;
    }

    if (event.target === languageMenu?.search) {
      if (event.key === "Escape" && (event.isComposing || event.keyCode === 229)) {
        event.stopPropagation();
      }

      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      return;
    }

    const visible = [...items.values()].filter((option) => !option.hidden);
    const index = visible.indexOf(event.target);
    const last = visible.length - 1;
    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Home") {
      visible[0]?.focus();
    } else if (event.key === "End") {
      visible[last]?.focus();
    } else if (event.key === "ArrowUp") {
      const previous = index === 0 ? languageMenu?.search : visible[index - 1];
      (previous ?? visible[last])?.focus();
    } else {
      const next = index === -1 ? languageMenu?.search : visible[index + 1];
      (next ?? visible[0])?.focus();
    }
  };

  toggle.addEventListener("shown.bs.dropdown", () => {
    window.addEventListener("keydown", navigate, true);
    scrollOptionIntoContainer(languageMenu?.list ?? menu, items.get(value));
  });
  toggle.addEventListener("hidden.bs.dropdown", () => window.removeEventListener("keydown", navigate, true));

  return {
    select,
    get value() {
      return value;
    },
    hide() {
      dropdown.hide();
    },
  };
};

const renderFilterChips = ({ status, sort, region, language, query }) => {
  const group = document.querySelector("[data-filter-chips]");

  if (!(group instanceof HTMLElement))
    return 0;

  group.replaceChildren();

  const add = (type, icon, label, href) => {
    const link = document.createElement("a");
    link.className = "btn btn-site-secondary btn-site-sm servers-filter-chip d-inline-flex align-items-center gap-2";
    link.href = href;
    link.setAttribute("aria-label", `Remove ${type} filter: ${label}`);

    const glyph = document.createElement("i");
    glyph.className = `fa-solid ${icon}`;
    glyph.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "text-truncate";
    text.textContent = label;

    const close = document.createElement("i");
    close.className = "fa-solid fa-xmark";
    close.setAttribute("aria-hidden", "true");
    link.append(glyph, text, close);
    group.append(link);
  };

  if (query)
    add("search", "fa-magnifying-glass", query, directoryPath(status, 1, sort, region, language));

  if (region)
    add("region", "fa-globe", serverRegionLabel(region), directoryPath(status, 1, sort, "", language, query));

  if (language)
    add("language", "fa-language", serverLanguageLabel(language), directoryPath(status, 1, sort, region, "", query));

  if (sort !== DEFAULT_SORT)
    add("sort", "fa-arrow-down-wide-short", serverSortLabel(sort), directoryPath(status, 1, DEFAULT_SORT, region, language, query));

  group.hidden = !group.childElementCount;
  return group.childElementCount;
};

export const initDirectoryFilters = () => {
  const modal = document.querySelector("#servers-filters-modal");
  const form = modal?.querySelector("form");
  const trigger = document.querySelector("[data-server-filters-toggle]");
  const fallback = document.querySelector("[data-server-sort-form]");
  const filters = document.querySelector("[data-server-filters]");

  if (!form || !(trigger instanceof HTMLButtonElement) || !(fallback instanceof HTMLFormElement))
    return;

  Modal.getOrCreateInstance(modal);
  const badge = trigger.querySelector(".servers-filters-count");
  const { q, sort } = form.elements;
  const region = createDirectoryFilterDropdown(
    form.querySelector('[data-filter-picker="region"]'),
    [{ value: "", label: "All regions" }, ...SERVER_REGIONS],
  );
  const language = createDirectoryFilterDropdown(
    form.querySelector('[data-filter-picker="language"]'),
    [{ value: "", label: "All languages" }, ...SERVER_LANGUAGES],
    true,
  );
  let applied;

  modal.addEventListener("show.bs.modal", () => {
    q.value = applied.query;
    region.select(applied.region);
    language.select(applied.language);
    sort.value = applied.sort;
  });

  modal.addEventListener("shown.bs.modal", () => {
    // Bootstrap focuses the dialog after its transition, even if a picker is already open
    const openMenu = form.querySelector(".dropdown-menu.show");
    openMenu?.querySelector("input, .is-active")?.focus({ preventScroll: true });
  });

  modal.addEventListener("hide.bs.modal", () => {
    region.hide();
    language.hide();
  });

  form.addEventListener("reset", () => {
    region.select("");
    language.select("");
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    window.location.href = directoryPath(applied.status, 1, sort.value, region.value, language.value, q.value);
  });

  return (status, sort, region, language, query) => {
    applied = { status, sort, region, language, query };
    updateFilterControls(filters, status, sort, region, language, query);
    const count = renderFilterChips(applied);
    badge.hidden = !count;
    badge.textContent = String(count);
    trigger.setAttribute("aria-label", count ? `Search & Filters (${count} active)` : "Search & Filters");
    fallback.hidden = true;
    trigger.hidden = false;
  };
};
