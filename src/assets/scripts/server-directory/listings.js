import {
  createPaginationControl,
  disposeServerMetadataTooltips,
  initServerMetadataTooltips,
  renderPagination,
  renderServerCardSkeletons,
  renderServerState,
} from "./ui.js";
import { publicServerCardsHtml } from "./listing-html.ts";
import { DIRECTORY_UNAVAILABLE, emptyDirectoryState, FALLBACK_SERVER_ICON, playerCountLabel } from "./listing-presentation.ts";

const PAGE_SIZE_DEFAULT = 8;

const enhanceServerCards = (container) => {
  initServerMetadataTooltips(container);
  // Server-rendered counts use the browser's locale without refetching the listings
  container.querySelectorAll("[data-server-player-count]").forEach((value) => {
    const label = playerCountLabel(JSON.parse(value.dataset.serverPlayerCount));
    value.textContent = label;
    value.title = label;
  });

  container.querySelectorAll("img.server-icon").forEach((icon) => {
    const useFallback = () => {
      if (icon.src !== new URL(FALLBACK_SERVER_ICON, window.location.origin).href) {
        icon.src = FALLBACK_SERVER_ICON;
      }
    };

    icon.addEventListener("error", useFallback, { once: true });

    if (icon.complete && icon.naturalWidth === 0) {
      useFallback();
    }
  });
};

const renderServers = (container, items, context = {}) => {
  if (items.length) {
    container.innerHTML = publicServerCardsHtml(items, context.directoryOrigin);
    container.removeAttribute("aria-busy");
    enhanceServerCards(container);

    return;
  }

  const state = emptyDirectoryState(context);

  renderServerState(container, state.title, state.message, "", state.icon);
};

const fetchServers = async ({
  apiBase,
  mode,
  page = 1,
  limit = 12,
  status = "all",
  sort = "newest",
  region = "",
  language = "",
  query = "",
}) => {
  const origin = apiBase || window.location.origin;
  const url = mode === "recent"
    ? new URL("/api/servers/recent", origin)
    : new URL("/api/servers", origin);

  url.searchParams.set("limit", String(limit));

  if (mode !== "recent") {
    url.searchParams.set("page", String(page));
    url.searchParams.set("status", status);
    url.searchParams.set("sort", sort);

    if (region) {
      url.searchParams.set("region", region);
    }

    if (language) {
      url.searchParams.set("language", language);
    }

    if (query) {
      url.searchParams.set("q", query);
    }
  }

  const response = await fetch(url, {
    headers: { accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Server listings request failed.");
  }

  return response.json();
};

const isAtLinkedSection = () => {
  const section = document.querySelector(":target");

  return section !== null
    && Math.abs(section.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(section).scrollMarginTop)) < 2;
};

const keepScrollPosition = (container, render) => {
  const { bottom } = container.getBoundingClientRect();
  // Reloads and back navigation can restore a position that already includes the rendered cards
  const isRestored = ["reload", "back_forward"].includes(performance.getEntriesByType("navigation")[0]?.type)
    && !isAtLinkedSection();

  render();

  if (bottom <= 0 && !isRestored) {
    window.scrollBy({ top: container.getBoundingClientRect().bottom - bottom, behavior: "instant" });
  }
};

const renderListPagination = (pagination, currentPage, totalPages, pageUrl) => {
  renderPagination(pagination, currentPage, totalPages, (control) => {
    const link = createPaginationControl(
      document.createElement(control.disabled ? "span" : "a"),
      control
    );

    if (control.disabled) {
      link.classList.add("disabled");
      link.setAttribute("aria-disabled", "true");
    } else {
      link.href = pageUrl(control.page);
    }

    return link;
  });
};

export const initServerLists = (directory) => {
  const loads = [...document.querySelectorAll("[data-server-list]")].map((container) => {
    const mode = container.dataset.serverMode ?? "recent";
    const { page, status, sort, region, language, query } = directory
      ? directory.readDirectoryStateFromUrl(container.dataset.serverDirectoryPath)
      : { page: 1, status: "all" };
    const apiBase = container.dataset.serverApiBase ?? "";
    const limit = Number(container.dataset.serverLimit ?? String(PAGE_SIZE_DEFAULT));
    const pagination = document.querySelector("[data-server-pagination]");
    const syncToolbarControls = directory?.initDirectoryFilters();

    const load = async () => {
      disposeServerMetadataTooltips(container);
      renderServerCardSkeletons(container, Math.max(1, Math.min(limit, 8)));

      try {
        const data = await fetchServers({ apiBase, mode, page, limit, status, sort, region, language, query });

        const resolvedSort = data.sort ?? sort;
        const resolvedRegion = data.region ?? region;
        const resolvedLanguage = data.language ?? language;
        const pageUrl = (number) => directory.directoryPath(status, number, resolvedSort, resolvedRegion, resolvedLanguage, query);

        if (directory && page > (data.totalPages ?? 1)) {
          window.location.replace(pageUrl(data.totalPages ?? 1));

          return;
        }

        keepScrollPosition(container, () => renderServers(container, data.items ?? [], {
          directoryOrigin: mode === "recent" ? apiBase || undefined : window.location.origin,
          mode,
          status,
          counts: data.counts ?? {},
          region: resolvedRegion,
          language: resolvedLanguage,
          query,
        }));

        if (directory) {
          syncToolbarControls?.(status, resolvedSort, resolvedRegion, resolvedLanguage, query);
          renderListPagination(pagination, data.page ?? page, data.totalPages ?? 1, pageUrl);
        }
      } catch {
        keepScrollPosition(container, () => renderServerState(
          container,
          DIRECTORY_UNAVAILABLE.title,
          DIRECTORY_UNAVAILABLE.message,
          "servers-state-error",
          "fa-exclamation",
        ));
      }
    };

    syncToolbarControls?.(status, sort, region, language, query);

    if (container.dataset.serverRendered === "true") {
      enhanceServerCards(container);
      const highlighted = container.querySelector("[data-server-highlighted]");

      if (highlighted) {
        highlighted.focus({ preventScroll: true });
        highlighted.scrollIntoView({ block: "start", behavior: "instant" });
      }

      return;
    }

    return load();
  });

  return Promise.all(loads);
};
