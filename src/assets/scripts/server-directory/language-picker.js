import { normalizeServerLanguageFilter } from "../../../server-listing-metadata";

export const createOptionLabel = ({ label, nativeLabel }) => {
  const text = document.createElement("span");
  text.className = "d-flex align-items-baseline justify-content-between gap-2 flex-grow-1 min-w-0";

  const primary = document.createElement("span");
  primary.className = "text-truncate";
  primary.textContent = label;
  text.append(primary);

  if (nativeLabel) {
    const native = document.createElement("small");
    native.className = "text-body-secondary text-truncate";
    native.textContent = nativeLabel;
    text.append(native);
  }

  return text;
};

export const createLanguageMenu = (menu, toggle, entries, createOption) => {
  const header = document.createElement("div");
  header.className = "server-language-search d-flex align-items-center gap-2 flex-shrink-0 p-2";

  const search = document.createElement("input");
  search.type = "search";
  search.className = "form-control form-control-sm";
  search.placeholder = "Search languages...";
  search.setAttribute("aria-label", "Search languages");
  search.autocomplete = "off";
  header.append(search);

  const list = document.createElement("div");
  list.className = "flex-grow-1 min-h-0 overflow-y-auto p-2";
  const options = entries.map((entry) => {
    const option = createOption(entry);
    list.append(option);

    return {
      option,
      value: entry.value,
      text: `${entry.label} ${entry.nativeLabel ?? ""} ${entry.value}`.toLowerCase(),
    };
  });

  const empty = document.createElement("p");
  empty.className = "small text-body-secondary text-center py-2 mb-0";
  empty.textContent = "No matching languages.";
  empty.hidden = true;
  list.append(empty);
  menu.append(header, list);

  const filter = () => {
    const query = search.value.trim().toLowerCase();
    const exact = normalizeServerLanguageFilter(query);
    let found = false;

    for (const { option, value, text } of options) {
      option.hidden = exact ? value !== exact : !text.includes(query);
      found ||= !option.hidden;
    }

    empty.hidden = found;
    list.scrollTop = 0;
  };

  search.addEventListener("input", filter);
  search.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) {
      return;
    }

    if (event.key !== "ArrowDown" && event.key !== "Enter") {
      return;
    }

    event.preventDefault();
    const first = list.querySelector("button:not([hidden]), label:not([hidden]) input:enabled");

    if (event.key === "ArrowDown") {
      first?.focus();
    } else if (search.value.trim()) {
      first?.click();
    }
  });

  toggle.addEventListener("shown.bs.dropdown", () => search.focus({ preventScroll: true }));
  toggle.addEventListener("hidden.bs.dropdown", () => {
    if (search.value) {
      search.value = "";
      filter();
    }
  });

  return { header, search, list };
};
