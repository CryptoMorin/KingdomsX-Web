import { Dropdown } from "bootstrap";
import { createLanguageMenu, createOptionLabel } from "./language-picker.js";
import { listingDescriptionLinkError } from "../../../server-listing-description";
import {
  SERVER_LANGUAGE_LIMIT,
  SERVER_LANGUAGES,
  SERVER_REGIONS,
  serverLanguagesLabel,
  serverRegionsLabel,
} from "../../../server-listing-metadata";
import { readSocialFormValues, readSocialValues, SERVER_DESCRIPTION_LIMIT, SOCIAL_PLATFORMS } from "./ui.js";

const field = (name, label, options = {}) => {
  const wrap = document.createElement("div");
  wrap.className = options.column || "col-md-6";

  const floating = document.createElement("div");
  floating.className = `form-floating server-submit-floating ${options.icon ? "server-submit-floating-icon" : ""} ${options.counter ? "server-submit-floating-counted" : ""}`.trim();

  if (options.icon) {
    const iconWrap = document.createElement("span");
    iconWrap.className = "server-submit-field-icon d-inline-flex align-items-center justify-content-center";
    const icon = document.createElement("i");
    icon.className = options.icon;
    icon.setAttribute("aria-hidden", "true");
    iconWrap.append(icon);
    floating.append(iconWrap);
  }

  const control = options.textarea
    ? document.createElement("textarea")
    : document.createElement("input");

  if (!options.textarea) {
    control.type = options.type || "text";
  }

  control.className = `form-control ${options.className || ""}`.trim();
  control.id = `server-${name}`;
  control.name = name;
  const maxLength = Number(options.maxLength || 255);

  if (!options.allowOverLimit) {
    control.maxLength = maxLength;
  }

  control.required = Boolean(options.required);
  control.value = options.value || "";

  control.placeholder = options.placeholder || label;

  if (options.minLength) {
    control.minLength = options.minLength;
  }

  if (options.rows) {
    control.rows = options.rows;
  }

  if (options.inputMode) {
    control.inputMode = options.inputMode;
  }

  if (options.autocomplete) {
    control.autocomplete = options.autocomplete;
  }

  if (options.disabled) {
    control.disabled = true;
  }

  const labelNode = document.createElement("label");
  labelNode.htmlFor = `server-${name}`;
  labelNode.textContent = label;

  floating.append(control, labelNode);

  if (options.counter) {
    const counter = document.createElement("span");
    counter.className = "server-submit-counter pe-none";
    counter.id = `${control.id}-counter`;
    control.setAttribute("aria-describedby", counter.id);

    const updateCounter = () => {
      counter.textContent = `${control.value.length}/${maxLength}`;
      const overLimit = control.value.length > maxLength;

      counter.style.color = overLimit ? "#ff463d" : "";
      control.setAttribute("aria-invalid", String(overLimit));
    };

    control.addEventListener("input", updateCounter);
    updateCounter();
    floating.append(counter);
  }

  wrap.append(floating);

  return wrap;
};

const createMetadataPicker = (name, title, help) => {
  const wrap = document.createElement("div");
  wrap.className = "col-md-6";
  const picker = document.createElement("div");
  picker.className = "dropdown form-floating server-submit-floating";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "form-select dark-select server-submit-region-toggle text-start w-100";
  toggle.id = `server-${name}`;
  toggle.dataset.bsToggle = "dropdown";
  toggle.setAttribute("aria-expanded", "false");

  const instructions = document.createElement("span");
  instructions.className = "visually-hidden";
  instructions.id = `${toggle.id}-instructions`;
  instructions.textContent = help;
  toggle.setAttribute("aria-describedby", instructions.id);

  const summary = document.createElement("span");
  summary.className = "d-block text-truncate";
  summary.id = `${toggle.id}-summary`;
  toggle.append(summary);

  const label = document.createElement("label");
  label.id = `${toggle.id}-label`;
  label.htmlFor = toggle.id;
  label.textContent = title;
  toggle.setAttribute("aria-labelledby", `${label.id} ${summary.id}`);

  const menu = document.createElement("div");
  menu.className = "dropdown-menu server-submit-region-menu w-100";
  menu.id = `${toggle.id}-options`;
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-labelledby", label.id);
  toggle.setAttribute("aria-controls", menu.id);
  picker.append(toggle, label, instructions, menu);
  wrap.append(picker);

  const dropdown = Dropdown.getOrCreateInstance(toggle, { autoClose: "outside" });
  picker.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) {
      dropdown.hide();
    }
  });

  const checkboxes = [];
  const createOption = (entry, checked) => {
    const option = document.createElement("label");
    option.className = "dropdown-item form-check align-items-center gap-2 py-2 ps-2 pe-3 mb-0 rounded-2";
    option.tabIndex = -1;
    const checkbox = document.createElement("input");
    checkbox.className = "form-check-input flex-shrink-0 m-0";
    checkbox.type = "checkbox";
    checkbox.name = name;
    checkbox.value = entry.value;
    checkbox.checked = checked;
    // Bootstrap arrow navigation focuses menu items, so move focus to their checkboxes
    option.addEventListener("focus", () => checkbox.focus());
    option.append(checkbox, createOptionLabel(entry));
    checkboxes.push(checkbox);

    return option;
  };

  menu.addEventListener("keydown", (event) => {
    if (event.target.type !== "checkbox") {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      event.target.click();
      return;
    }

    const visible = checkboxes.filter((input) => !input.disabled && !input.parentElement.hidden);
    const index = visible.indexOf(event.target);
    const nextIndex = {
      ArrowDown: (index + 1) % visible.length,
      ArrowUp: (index - 1 + visible.length) % visible.length,
      Home: 0,
      End: visible.length - 1,
    }[event.key];

    if (nextIndex !== undefined) {
      event.preventDefault();
      visible[nextIndex]?.focus();
    }
  });

  const selectedValues = () => checkboxes.filter((input) => input.checked).map((input) => input.value);
  const setSummary = (value) => {
    summary.textContent = value;
    toggle.title = value;
  };

  return { wrap, toggle, menu, dropdown, instructions, checkboxes, createOption, selectedValues, setSummary };
};

const createRegionsField = (item) => {
  const { wrap, toggle, menu, dropdown, instructions, checkboxes, createOption, selectedValues, setSummary } =
    createMetadataPicker("regions", "Server region(s)", "Required. Select one or more server regions.");
  toggle.dataset.serverRegionsToggle = "";
  menu.classList.add("p-2", "overflow-y-auto");
  for (const region of SERVER_REGIONS) {
    menu.append(createOption(region, item?.regions?.includes(region.value) ?? false));
  }

  const invalid = document.createElement("p");
  invalid.className = "invalid-feedback mb-0";
  invalid.id = "server-regions-error";
  invalid.textContent = "Select at least one server region.";
  invalid.setAttribute("role", "alert");
  wrap.append(invalid);

  const updateRegions = () => {
    const selected = selectedValues();
    setSummary(selected.length ? serverRegionsLabel(selected) : "Select server region(s)");
    checkboxes[0].setCustomValidity(selected.length ? "" : invalid.textContent);

    if (selected.length) {
      invalid.classList.remove("d-block");
      toggle.removeAttribute("aria-invalid");
      toggle.setAttribute("aria-describedby", instructions.id);
    }
  };

  menu.addEventListener("change", updateRegions);
  checkboxes[0].addEventListener("invalid", (event) => {
    event.preventDefault();
    invalid.classList.add("d-block");
    toggle.setAttribute("aria-invalid", "true");
    toggle.setAttribute("aria-describedby", `${instructions.id} ${invalid.id}`);
    dropdown.show();
    checkboxes[0].focus();
  });
  updateRegions();

  return wrap;
};

const createLanguagesField = (item) => {
  const { wrap, toggle, menu, checkboxes, createOption, selectedValues, setSummary } =
    createMetadataPicker("languages", "Server language(s)", `Optional. Select up to ${SERVER_LANGUAGE_LIMIT} server languages.`);
  toggle.dataset.serverLanguagesToggle = "";
  menu.classList.add("server-submit-language-menu", "p-0", "overflow-hidden");

  const initialLanguages = new Set(item?.languages ?? []);
  const { header, search } = createLanguageMenu(menu, toggle, SERVER_LANGUAGES, (entry) =>
    createOption(entry, initialLanguages.has(entry.value))
  );

  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.className = "btn btn-site btn-site-sm w-auto flex-shrink-0";
  clearButton.textContent = "Clear";
  header.append(clearButton);

  const updateLanguages = () => {
    const selected = selectedValues();
    const atLimit = selected.length >= SERVER_LANGUAGE_LIMIT;
    setSummary(selected.length ? serverLanguagesLabel(selected) : "Select server language(s)");
    clearButton.hidden = selected.length === 0;

    checkboxes.forEach((checkbox) => {
      checkbox.disabled = atLimit && !checkbox.checked;
    });
  };

  clearButton.addEventListener("click", () => {
    checkboxes.forEach((checkbox) => {
      checkbox.checked = false;
    });
    updateLanguages();
    search.focus();
  });

  menu.addEventListener("change", updateLanguages);
  updateLanguages();

  return wrap;
};

export const createListingMetadataFields = (item = null) => {
  return [
    createRegionsField(item),
    createLanguagesField(item),
  ];
};

export const appendPublicFields = (row, item = null) => {
  const social = readSocialValues(item);

  row.append(
    field("websiteUrl", "Website", {
      maxLength: 255,
      inputMode: "url",
      value: item?.websiteUrl,
      placeholder: "kingdomsx.example.com",
      icon: "fa-solid fa-globe",
    }),
    ...SOCIAL_PLATFORMS.map(({ key, label, icon, placeholder }) =>
      field(key, label, {
        maxLength: 255,
        value: social[key],
        placeholder,
        icon,
      })
    )
  );
};

export const publicDetailsPayload = (form) => {
  const formData = new FormData(form);

  return {
    description: String(formData.get("description") ?? ""),
    regions: formData.getAll("regions"),
    languages: formData.getAll("languages"),
    websiteUrl: String(formData.get("websiteUrl") ?? ""),
    socialLinks: readSocialFormValues(formData),
  };
};

export const listingDetailsPayload = (form) => {
  const formData = new FormData(form);

  return {
    name: String(formData.get("name") ?? ""),
    ...publicDetailsPayload(form),
  };
};

export const createListingNameField = (item, column) =>
  field("name", "Server name", {
    column,
    required: true,
    maxLength: 80,
    autocomplete: "organization",
    value: item?.name,
    placeholder: "KingdomsX Realm",
  });

export const listingDescriptionIssue = (value, { descriptionMinimum, descriptionMaximum }) => {
  const length = value.trim().length;

  if (length < 40) {
    return descriptionMinimum(length);
  }

  if (value.length > SERVER_DESCRIPTION_LIMIT) {
    return descriptionMaximum;
  }

  return listingDescriptionLinkError(value);
};

export const createListingDescriptionField = (item) =>
  field("description", "Description", {
    column: "col-12",
    textarea: true,
    rows: 4,
    required: true,
    minLength: 40,
    maxLength: SERVER_DESCRIPTION_LIMIT,
    allowOverLimit: true,
    value: item?.description,
    placeholder: `Describe the server experience in ${SERVER_DESCRIPTION_LIMIT} characters or less.`,
    counter: true,
  });
