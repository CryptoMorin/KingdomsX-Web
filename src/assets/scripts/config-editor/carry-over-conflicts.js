import { element } from "./dom.js";
import { labelForKey } from "./schema-options.js";
import { readSettingValue, settingValueElements } from "./setting-value.js";
import { indexYamlSource } from "./yaml-source.js";

const dialog = document.querySelector("[data-carry-over-dialog]");
const list = dialog.querySelector("[data-carry-over-conflicts]");
const progress = dialog.querySelector("[data-carry-over-progress]");
const confirm = dialog.querySelector("[data-carry-over-confirm]");
const bulk = dialog.querySelector("[data-carry-over-bulk]");
let openConflicts = [];

list.addEventListener("change", ({ target }) => {
  openConflicts[Number(target.dataset.conflict)].choice = target.value;
  renderProgress();
});

bulk.addEventListener("click", ({ target }) => {
  const choice = target.dataset.carryOverAll;

  if (!choice) {
    return;
  }

  list.querySelectorAll(`input[value="${choice}"]`).forEach((input) => {
    input.checked = true;
    openConflicts[Number(input.dataset.conflict)].choice = choice;
  });
  renderProgress();
});

dialog.querySelector("[data-carry-over-back]").addEventListener("click", () => dialog.close());

// Resolves to false when the user goes back without deciding
export function chooseCarryOverSides(conflicts, { yours = "Your change", current = "On the server", macros = {} } = {}) {
  if (!conflicts.length) {
    return Promise.resolve(true);
  }

  openConflicts = conflicts;
  list.replaceChildren(...conflicts.map((conflict, index) => conflictField(conflict, index, {
    labels: { yours, server: current },
    macros: { yours: macros.yours?.get(conflict.path), server: macros.server?.get(conflict.path) }
  })));
  bulk.hidden = conflicts.length < 2;
  renderProgress();
  dialog.returnValue = "";
  dialog.showModal();
  // Focusing the first option would make it look chosen
  dialog.focus();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      // Obfuscated text keeps animating while its preview is in the page
      list.replaceChildren();
      openConflicts = [];
      resolve(dialog.returnValue === "confirm");
    }, { once: true });
  });
}

function conflictField(conflict, index, { labels, macros }) {
  const field = element("fieldset", "min-w-0");
  const legend = element("legend", "editor-small-heading text-break mb-2", conflictTitle(conflict));
  const options = element("div", "d-flex flex-column flex-sm-row gap-2");
  const values = conflictValues(conflict);

  for (const side of ["yours", "server"]) {
    const option = element("label", "editor-settings-option w-100 min-w-0 rounded-3 p-3 d-grid align-content-start");
    const input = element("input", "form-check-input");
    input.type = "radio";
    input.name = `carry-over-${index}`;
    input.value = side;
    input.checked = conflict.choice === side;
    input.dataset.conflict = index;
    const copy = element("span", "min-w-0");
    copy.append(element("strong", "d-block", labels[side]), ...conflictValue(values[side], macros[side]));
    option.append(input, copy);
    options.append(option);
  }

  field.append(legend, options);
  return field;
}

function conflictTitle({ path, paths }) {
  const settings = paths.slice(0, 3).map((setting) => setting.map(labelForKey).join(" → "));
  const more = paths.length > 3 ? ` and ${paths.length - 3} more` : "";

  return [path, settings.join(", ") + more].filter(Boolean).join(" → ");
}

function conflictValues(conflict) {
  const { yours, server, wholeFile } = conflict;

  if (wholeFile) {
    return { yours: { note: yours }, server: { note: server } };
  }

  const read = conflict.paths.length === 1 ? settingValue : (text) => ({ text });
  const values = { yours: read(yours), server: read(server) };

  // Values like null and "null" read the same and only differ in their source
  return yours && server && values.yours.text === values.server.text
    ? { yours: { ...values.yours, text: yours }, server: { ...values.server, text: server } }
    : values;
}

function conflictValue(value, macros) {
  return value.note || !value.text
    ? [element("span", "editor-control-hint d-block mt-1", value.note || "Not set")]
    : settingValueElements(value, macros);
}

function settingValue(text) {
  const entry = text && indexYamlSource(text).entries[0];
  const readable = entry && !entry.container && !entry.collectionItems && (entry.blockScalar || !text.includes("\n"));

  return readable ? readSettingValue(entry.source) : { text };
}

function renderProgress() {
  const chosen = openConflicts.filter((conflict) => conflict.choice).length;
  progress.textContent = `${chosen} of ${openConflicts.length} chosen`;
  confirm.disabled = chosen < openConflicts.length;
}
