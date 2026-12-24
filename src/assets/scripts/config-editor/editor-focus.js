import { findOptionTarget } from "./yaml-path.js";

const CONTROLS = "input, textarea, select, button, summary";

let uncommittedField = null;
let newRow = null;
let pressedPointer = false;
let openingPicker = true;

export function trackFieldInput(...containers) {
  for (const container of containers) {
    container.addEventListener("input", (event) => {
      uncommittedField = event.target;
    });

    for (const type of ["change", "focusout"]) {
      container.addEventListener(type, () => {
        uncommittedField = null;
      }, { capture: true });
    }
  }

  window.addEventListener("pointerdown", (event) => {
    pressedPointer = event.button === 0;
  }, { capture: true });

  for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, () => {
      pressedPointer = false;
    }, { capture: true });
  }
}

export function hasUncommittedInput(field) {
  return field === uncommittedField;
}

// A new list row is not in the file until it gets a value
export function holdNewRow(row) {
  newRow = row;
}

// Rendering in the middle of typing or a click would throw either away
export function afterFieldInput(render) {
  const editing = uncommittedField?.isConnected ? uncommittedField : newRow;
  const openMenu = document.activeElement.closest(".dropdown:has(> .dropdown-menu.show)");

  if (pressedPointer) {
    const settle = new AbortController();
    const retry = () => {
      settle.abort();
      window.setTimeout(() => afterFieldInput(render));
    };

    window.addEventListener("pointerup", retry, { signal: settle.signal });
    window.addEventListener("pointercancel", retry, { signal: settle.signal });
  } else if (editing?.contains(document.activeElement)) {
    editing.addEventListener("focusout", () => window.setTimeout(() => afterFieldInput(render)), { once: true });
  } else if (openMenu) {
    openMenu.addEventListener("hidden.bs.dropdown", () => window.setTimeout(() => afterFieldInput(render)), { once: true });
  } else {
    render();
  }
}

export function focusOpensPicker() {
  return openingPicker;
}

export function keepFocus(container, render) {
  const active = document.activeElement;

  if (!container.contains(active)) {
    render();
    return;
  }

  const owner = ownerOf(container, active);
  const optionPath = owner === container ? [] : JSON.parse(owner.dataset.optionPath);
  const position = similarControls(container, owner, active).indexOf(active);
  const selection = textSelection(active);
  const pickerOpen = active.getAttribute("aria-expanded") === "true";
  render();

  if (active.isConnected) {
    return;
  }

  // A removed setting hands focus to the group it was in
  const nextOwner = optionPath.length ? findOptionTarget(container, optionPath) : container;

  if (!nextOwner) {
    return;
  }

  const matches = similarControls(container, nextOwner, active);
  const target = matches[position]
    ?? matches.at(-1)
    ?? (optionPath.length ? ownControls(container, nextOwner)[0] : null);

  openingPicker = pickerOpen;
  target?.focus({ preventScroll: true });
  openingPicker = true;

  if (selection && textSelection(target)) {
    target.setSelectionRange(...selection);
  }
}

function ownerOf(container, control) {
  const owner = control.closest("[data-option-path]");

  return owner && container.contains(owner) ? owner : container;
}

function ownControls(container, owner) {
  return [...owner.querySelectorAll(CONTROLS)].filter((control) =>
    ownerOf(container, control) === owner
      && !control.disabled
      && control.tabIndex >= 0
      && !control.closest("[hidden], .invisible")
  );
}

function similarControls(container, owner, control) {
  const sameKind = ownControls(container, owner).filter((candidate) =>
    candidate.tagName === control.tagName && candidate.type === control.type
  );

  if (control.tagName !== "BUTTON") {
    return sameKind;
  }

  const sameName = sameKind.filter((candidate) => controlName(candidate) === controlName(control));

  if (sameName.length || owner === container) {
    return sameName;
  }

  // Buttons like Collapse and Expand change their name when they are used
  return sameKind.filter((candidate) => candidate.className === control.className);
}

function controlName(control) {
  return control.getAttribute("aria-label") ?? control.textContent;
}

function textSelection(control) {
  return control?.matches("textarea, input[type='text']")
    ? [control.selectionStart, control.selectionEnd]
    : null;
}
