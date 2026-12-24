let floatingControlId = 0;

export function nextControlId(prefix = "editor-control") {
  return `${prefix}-${++floatingControlId}`;
}

export function pluralize(count, word) {
  return `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
}

export function element(tagName, className = "", content = "") {
  const node = document.createElement(tagName);

  if (className) {
    node.className = className;
  }

  if (Array.isArray(content)) {
    node.append(...content);
  } else if (content) {
    node.textContent = content;
  }

  return node;
}

export function selectOption(label, value, selected) {
  const node = element("option", "", label);
  node.value = value;
  if (selected !== undefined) {
    node.selected = selected;
  }
  return node;
}

export function actionButton(label, iconClass, className) {
  const node = element("button", className);
  node.type = "button";
  const icon = element("i", iconClass);
  icon.setAttribute("aria-hidden", "true");
  node.append(icon, document.createTextNode(label));
  return node;
}

export function iconButton(label, iconClass, className) {
  const node = element("button", className);
  node.type = "button";
  node.title = label;
  node.setAttribute("aria-label", label);
  const icon = element("i", iconClass);
  icon.setAttribute("aria-hidden", "true");
  node.append(icon);
  return node;
}

export function controlWithHint(control, text) {
  const root = element("div", "d-grid gap-2");
  root.append(control, element("small", "editor-control-hint", text));
  return root;
}

export function controlFields(root) {
  const controls = root.matches("input, textarea, select") ? [root] : [];
  controls.push(...root.querySelectorAll("input, textarea, select"));
  return controls;
}

export function floatingLabelField(control) {
  if (control.matches("textarea.editor-input--custom")) {
    return null;
  }

  if (control.matches("input.form-control, textarea.form-control, select.form-select")) {
    return control;
  }

  if (control.matches(".editor-search-select")) {
    return control.querySelector("input.form-control");
  }

  return null;
}

export function supportsFloatingLabel(control) {
  return Boolean(floatingLabelField(control));
}

export function labelControl(root, label) {
  const controls = controlFields(root).filter(
    (control) =>
      control.getAttribute("aria-hidden") !== "true" &&
      !control.getAttribute("aria-label") &&
      !control.getAttribute("aria-labelledby") &&
      !control.closest("label")
  );
  controls.forEach((control, index) => {
    control.setAttribute("aria-label", controls.length === 1 ? label : `${label}, value ${index + 1}`);
  });
}

export function createFloatingControl(
  label,
  control,
  { idPrefix = "editor-control", floatingField = control, setAriaLabel = false, requirePlaceholder = true } = {}
) {
  if (!floatingField) {
    if (setAriaLabel) {
      const accessibleField = control.matches("input, textarea, select")
        ? control
        : control.querySelector("input, textarea, select");

      if (accessibleField && !accessibleField.getAttribute("aria-label")) {
        accessibleField.setAttribute("aria-label", label);
      }
    }

    const root = element("div", "d-grid gap-1");
    root.append(element("span", "editor-subfield-label fw-bold", label), control);
    return root;
  }

  if (setAriaLabel && !floatingField.getAttribute("aria-label")) {
    floatingField.setAttribute("aria-label", label);
  }

  const root = element("div", "form-floating editor-floating");
  const id = floatingField.id || nextControlId(idPrefix);
  floatingField.id = id;

  if (!requirePlaceholder || (floatingField.matches("input, textarea") && !floatingField.placeholder)) {
    floatingField.placeholder = label;
  }

  const fieldLabel = element("label", "", label);
  fieldLabel.htmlFor = id;
  root.append(control, fieldLabel);
  return root;
}

export function moreActionsMenu(items, label) {
  const menu = element("div", "editor-more-actions dropdown");
  const toggle = element("button", "editor-icon-button editor-interactive-surface d-grid");
  toggle.type = "button";
  toggle.title = label;
  toggle.setAttribute("aria-label", label);
  toggle.setAttribute("aria-expanded", "false");
  toggle.dataset.bsToggle = "dropdown";
  toggle.dataset.bsAutoClose = "true";
  const toggleIcon = element("i", "fa-solid fa-ellipsis-vertical");
  toggleIcon.setAttribute("aria-hidden", "true");
  toggle.append(toggleIcon);
  const list = element("div", "dropdown-menu dropdown-menu-end editor-more-actions-menu");
  // Large sections have thousands of these menus so their items wait for the first open
  toggle.addEventListener("show.bs.dropdown", () => list.append(...moreActionItems(items)), { once: true });
  menu.append(toggle, list);
  return menu;
}

function moreActionItems(items) {
  const nodes = [];
  let previousDanger = false;

  for (const item of items) {
    const { label: itemLabel, icon: iconClass, action, description, danger = false } = item;

    if (danger && nodes.length && !previousDanger) {
      const divider = element("div", "editor-more-actions-divider");
      divider.setAttribute("role", "separator");
      nodes.push(divider);
    }

    const button = element("button", "dropdown-item editor-more-actions-item d-grid w-100 border-0 text-start");
    button.classList.toggle("editor-more-actions-item--danger", danger);
    button.type = "button";
    const icon = element("span", "editor-more-actions-icon d-inline-grid flex-shrink-0");
    icon.setAttribute("aria-hidden", "true");
    icon.append(element("i", iconClass));
    const copy = element("span", "editor-more-actions-copy d-grid min-w-0");
    copy.append(element("span", "editor-more-actions-title fw-semibold", itemLabel));
    if (description) {
      copy.append(element("span", "editor-more-actions-help", description));
    }

    button.append(icon, copy);
    button.addEventListener("click", action);
    nodes.push(button);
    previousDanger = danger;
  }

  return nodes;
}
