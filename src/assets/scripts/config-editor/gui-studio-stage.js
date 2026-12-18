import { element, pluralize } from "./dom.js";
import { canMoveSingleSlotOption, guiSwapTarget } from "./gui-authoring.js";
import { guiTooltipMessage, plainGuiText, previewGuiMessage, previewGuiText } from "./gui-preview.js";
import { clearMaterialIcon, materialIconElement, updateMaterialIcon } from "./material-icon.js";
import { messagePreviewElement } from "./message-preview.js";
import { minecraftGuiLayout, minecraftGuiRenderScale, renderMinecraftGui } from "./minecraft-gui-renderer.js";
import { samePath } from "./yaml-path.js";

const GUI_CONDITION_PREVIEW_INTERVAL = 3500;

export function createGuiStudioStage(container, callbacks) {
  let renderSequence = 0;
  let stageRef = null;
  let canvasRef = null;
  let overlayRef = null;
  let loadingRef = null;
  let stageSignature = "";

  const reset = () => {
    renderSequence += 1;
    stageSignature = "";
    stageRef = null;
    canvasRef = null;
    overlayRef = null;
    loadingRef = null;
  };

  const render = ({ preview, studio, editingOption, editable, messageMacros }) => {
    const typeName = preview.type.toLocaleUpperCase("en-US");
    container.dataset.inventoryType = typeName;

    const layout = minecraftGuiLayout(preview.type, preview.rows);
    const nextSignature = `${layout.width}x${layout.height}:${typeName}:${preview.rows}`;
    const reuseStage = Boolean(
      stageRef?.isConnected && canvasRef?.isConnected && overlayRef?.isConnected && stageSignature === nextSignature
    );

    if (!reuseStage) {
      stageSignature = nextSignature;
      stageRef = element("div", "editor-inventory-stage position-relative w-100");
      stageRef.style.aspectRatio = `${layout.width} / ${layout.height}`;
      canvasRef = element("canvas", "editor-inventory-canvas d-block w-100 h-100");
      canvasRef.setAttribute("aria-hidden", "true");
      overlayRef = element("div", "editor-inventory-overlay position-absolute");
      loadingRef = element("span", "editor-inventory-loading position-absolute fw-bold text-center", "Rendering Minecraft GUI…");
      stageRef.append(canvasRef, loadingRef, overlayRef);
      container.replaceChildren(stageRef);
    }

    const slotNodes = preview.slots.map((slot, index) =>
      buildGridSlot(slot, layout.slots[index], layout, {
        preview,
        studio,
        editingOption,
        editable,
        messageMacros
      })
    );
    overlayRef.replaceChildren(...slotNodes);

    const request = ++renderSequence;
    const targetStage = stageRef;
    const frame = document.createElement("canvas");

    renderMinecraftGui(frame, preview, {
      title: previewGuiMessage(preview.title, messageMacros),
      scale: minecraftGuiRenderScale(layout.width, canvasRef.clientWidth, window.devicePixelRatio)
    }).then(() => {
      if (request !== renderSequence || !targetStage.isConnected) {
        return;
      }

      canvasRef.width = frame.width;
      canvasRef.height = frame.height;
      canvasRef.dataset.minecraftGuiScale = frame.dataset.minecraftGuiScale;
      canvasRef.getContext("2d").drawImage(frame, 0, 0);
      targetStage.classList.add("is-ready");
      targetStage.classList.remove("has-render-error");
      loadingRef.hidden = true;
    }).catch(() => {
      if (request !== renderSequence || !targetStage.isConnected) {
        return;
      }

      targetStage.classList.remove("is-ready");
      targetStage.classList.add("has-render-error");
      loadingRef.hidden = false;
      loadingRef.textContent = "The Minecraft GUI could not be rendered. Slot editing is still available.";
    });
  };

  const buildGridSlot = (slot, geometry, layout, { preview, studio, editingOption, editable, messageMacros }) => {
    const button = element("button", "editor-inventory-slot position-absolute");
    button.type = "button";
    button.dataset.slot = String(slot.slot);

    const isEditingTarget = Boolean(editingOption);
    const inEditingDraft = isEditingTarget && studio.editingSlotsDraft.has(slot.slot);
    const selected = !isEditingTarget && studio.selectedSlot === slot.slot;
    const paintSelected = studio.toolMode === "paint" && studio.paintSlots.has(slot.slot);

    button.classList.toggle("is-selected", selected);
    button.classList.toggle("is-paint-selected", paintSelected);
    button.classList.toggle("is-edit-slot-member", inEditingDraft);
    button.setAttribute("aria-pressed", selected || paintSelected || inEditingDraft ? "true" : "false");
    positionGuiSlot(button, geometry, layout);
    button.append(element("span", "editor-inventory-number position-absolute", String(slot.slot)));
    button.addEventListener("keydown", (event) => handleGridSlotKeydown(event, slot.slot, preview, studio));

    // Build conditional thumbnails before the editing-mode branch so occupied buttons stay visible while editing slots
    const option = slot.options.at(-1);

    if (option && !option.previewMaterial && option.stateMaterials.length && !option.pinnedStateKey) {
      button.append(conditionalMaterialPreview(option));
    }

    if (isEditingTarget) {
      const occupiedElsewhere = slot.options.some((candidate) => !samePath(candidate.path, editingOption.path));
      const swap = studio.placementMode === "move" && guiSwapTarget(editingOption, slot.slot, preview);
      const keepOriginal = studio.placementMode === "add" && editingOption.slots.includes(slot.slot);

      button.disabled = (occupiedElsewhere && !swap) || keepOriginal || !editable;

      if (swap) {
        button.classList.add("is-swap-target");
        button.title = `Swap ${editingOption.label} with ${swap.label} in slot ${slot.slot}`;

        const swapIcon = element("i", "fa-solid fa-right-left position-absolute top-0 end-0 z-3");
        swapIcon.setAttribute("aria-hidden", "true");
        button.append(swapIcon);
      }

      button.setAttribute(
        "aria-label",
        swap
          ? button.title
          : occupiedElsewhere
            ? `Slot ${slot.slot} is occupied by another button`
            : keepOriginal
              ? `Slot ${slot.slot} stays assigned to ${editingOption.label}`
              : `Slot ${slot.slot} for ${editingOption.label}`
      );
      button.addEventListener("click", () => {
        if (editable && !button.disabled) {
          callbacks.onToggleEditSlot(slot.slot);
        }
      });

      return button;
    }

    if (!slot.options.length) {
      button.setAttribute(
        "aria-label",
        studio.toolMode === "paint"
          ? `${paintSelected ? "Selected for filler" : "Paint filler in"} empty slot ${slot.slot}`
          : `Empty inventory slot ${slot.slot}. Add a button.`
      );
      button.addEventListener("click", () => {
        if (studio.toolMode === "paint" && editable) {
          callbacks.onTogglePaintSlot(slot.slot);
          return;
        }

        callbacks.onSelectSlot(slot.slot, null);
      });
      configureGridDropTarget(button, slot, preview, editable);
      return button;
    }

    const displayName = previewGuiText(option.previewName || option.name, messageMacros)
      || option.displayName
      || plainGuiText(option.previewName || option.name)
      || option.label;

    button.classList.add("has-button");
    button.classList.toggle("is-inherited", option.inherited);
    button.classList.toggle("has-collision", slot.options.length > 1);
    button.classList.toggle("is-pinned-state", Boolean(option.pinnedStateKey));
    button.classList.toggle("has-stack-count", option.amount > 1);

    const description = slot.options.length > 1
      ? `Slot ${slot.slot}: ${slot.options.map((candidate) => candidate.label).join(", ")}`
      : option.inherited
        ? `${option.label} · ${guiMaterialDescription(option)} · inherited from ${option.origin}`
        : `${option.label} · ${guiMaterialDescription(option)} · ${displayName}`;
    button.setAttribute("aria-label", description);

    const activeAppearance = option.pinnedStateKey
      ? option.states.find((state) => state.key === option.pinnedStateKey) ?? option
      : option;
    const tooltip = element("span", "editor-minecraft-tooltip");
    tooltip.role = "tooltip";
    tooltip.id = `editor-gui-tooltip-${slot.slot}`;
    renderGuiItemTooltip(tooltip, activeAppearance, messageMacros);
    button.setAttribute("aria-describedby", tooltip.id);
    button.append(tooltip);

    if (option.states.length) {
      const appearancePreview = element("span", "editor-material-icon editor-inventory-condition-preview overflow-hidden");
      const count = element(
        "span",
        "editor-pill fw-bold text-nowrap editor-inventory-state-count position-absolute align-items-center text-center",
        option.pinnedStateKey ? "Pinned" : String(option.states.length)
      );
      count.setAttribute(
        "aria-label",
        option.pinnedStateKey
          ? `Pinned appearance ${option.pinnedStateKey}`
          : `${pluralize(option.states.length, "conditional appearance")}`
      );
      button.append(appearancePreview, count);

      if (!option.pinnedStateKey) {
        configureConditionalAppearancePreview(button, option, tooltip, appearancePreview, count, messageMacros);
      }
    }

    if (option.inherited) {
      const inherited = element("span", "editor-inventory-inherited position-absolute");
      inherited.setAttribute("aria-label", "Inherited from shared template");

      const linkIcon = element("i", "fa-solid fa-link");
      linkIcon.setAttribute("aria-hidden", "true");
      inherited.append(linkIcon);
      button.append(inherited);
    }

    button.addEventListener("click", () => {
      callbacks.onSelectSlot(slot.slot, option);
    });

    const movable = editable && canMoveSingleSlotOption(option, preview);
    button.draggable = movable;

    if (movable) {
      button.addEventListener("dragstart", (event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", JSON.stringify({
          kind: "move",
          path: option.path
        }));
        button.classList.add("is-dragging");
      });
      button.addEventListener("dragend", () => button.classList.remove("is-dragging"));
    }

    configureGridDropTarget(button, slot, preview, editable);
    return button;
  };

  const handleGridSlotKeydown = (event, slotIndex, preview, studio) => {
    if (event.key === "Escape" && (studio.toolMode === "paint" || studio.editingSlotsPathKey)) {
      event.preventDefault();
      callbacks.onEscapeMode();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (studio.toolMode === "select" && !studio.editingSlotsPathKey) {
        event.preventDefault();
        const slot = preview.slots[slotIndex];
        callbacks.onInspectSlot(slotIndex, slot?.options?.at(-1) ?? null);
      }

      return;
    }

    const cols = Math.max(1, preview.columns || 9);
    let nextSlot = null;

    if (event.key === "ArrowRight") {
      nextSlot = Math.min(preview.slotCount - 1, slotIndex + 1);
    } else if (event.key === "ArrowLeft") {
      nextSlot = Math.max(0, slotIndex - 1);
    } else if (event.key === "ArrowDown") {
      nextSlot = slotIndex + cols < preview.slotCount ? slotIndex + cols : null;
    } else if (event.key === "ArrowUp") {
      nextSlot = slotIndex - cols >= 0 ? slotIndex - cols : null;
    } else if (event.key === "Home") {
      nextSlot = 0;
    } else if (event.key === "End") {
      nextSlot = preview.slotCount - 1;
    }

    if (nextSlot !== null && nextSlot !== slotIndex) {
      event.preventDefault();
      focusSlot(nextSlot);
    }
  };

  const configureGridDropTarget = (node, slot, preview, editable) => {
    if (!editable) {
      return;
    }

    node.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      node.classList.add("is-drop-target");
    });
    node.addEventListener("dragleave", () => node.classList.remove("is-drop-target"));
    node.addEventListener("drop", (event) => {
      event.preventDefault();
      node.classList.remove("is-drop-target");

      const payload = parseDropPayload(event.dataTransfer.getData("text/plain"));

      if (!payload) {
        return;
      }

      const dragged = preview.options.find((candidate) => samePath(candidate.path, payload.path));

      if (!dragged) {
        return;
      }

      if (payload.kind === "place") {
        if (slot.options.length) {
          callbacks.onAnnounce(`Slot ${slot.slot} is already occupied.`, true, "Slot unavailable");
          return;
        }

        callbacks.onDropPlace(dragged, slot.slot);
        return;
      }

      if (!slot.options.length) {
        callbacks.onDropMove(dragged, slot.slot);
        return;
      }

      const swapTarget = guiSwapTarget(dragged, slot.slot, preview);

      if (swapTarget) {
        callbacks.onDropSwap(dragged, swapTarget, slot.slot);
        return;
      }

      callbacks.onAnnounce(`Slot ${slot.slot} cannot be swapped cleanly.`, true, "Slot unavailable");
    });
  };

  const updateSelectionClasses = (studio, editingOption) => {
    const isEditing = Boolean(editingOption);

    overlayRef?.querySelectorAll("[data-slot]").forEach((button) => {
      const slotNumber = Number(button.dataset.slot);
      const selected = !isEditing && studio.selectedSlot === slotNumber;
      const paintSelected = studio.toolMode === "paint" && studio.paintSlots.has(slotNumber);
      const editMember = isEditing && studio.editingSlotsDraft.has(slotNumber);

      button.classList.toggle("is-selected", selected);
      button.classList.toggle("is-paint-selected", paintSelected);
      button.classList.toggle("is-edit-slot-member", editMember);
      button.setAttribute("aria-pressed", selected || paintSelected || editMember ? "true" : "false");
    });
  };

  const updateSharedSlots = (slotNumbers = [], selectedSlot = null) => {
    overlayRef?.querySelectorAll(".is-shared-slot").forEach((button) => button.classList.remove("is-shared-slot"));

    for (const assigned of slotNumbers) {
      if (assigned !== selectedSlot) {
        overlayRef?.querySelector(`[data-slot="${assigned}"]`)?.classList.add("is-shared-slot");
      }
    }
  };

  const focusSlot = (slotNumber) => {
    overlayRef?.querySelector(`[data-slot="${slotNumber}"]`)?.focus();
  };

  const focusFirstAvailableSlot = () => {
    overlayRef?.querySelector("[data-slot]:not(:disabled)")?.focus({ preventScroll: true });
  };

  return {
    render,
    updateSelectionClasses,
    updateSharedSlots,
    focusSlot,
    focusFirstAvailableSlot,
    reset
  };
}

function renderGuiItemTooltip(tooltip, appearance, messageMacros, cycle = null) {
  const contents = [];

  if (cycle) {
    const header = element("span", "editor-condition-label d-grid gap-1");
    const label = element("span", "d-flex align-items-center justify-content-between gap-3");
    label.append(
      element("span", "", `${appearance.conditionLabel}:`),
      element("span", "editor-minecraft-tooltip-position flex-shrink-0", `${cycle.position}/${cycle.total}`)
    );
    header.append(label);

    if (cycle.total > 1) {
      const progress = element("span", "editor-minecraft-tooltip-progress d-block overflow-hidden");
      progress.style.setProperty("--editor-condition-preview-duration", `${GUI_CONDITION_PREVIEW_INTERVAL}ms`);
      header.append(progress);
    }

    contents.push(header);
  }

  contents.push(messagePreviewElement(guiTooltipMessage(appearance, messageMacros), {
    compact: true,
    macros: messageMacros,
    showHeading: false
  }));
  tooltip.replaceChildren(...contents);
}

function configureConditionalAppearancePreview(button, option, tooltip, icon, count, messageMacros) {
  let pointerInside = false;
  let focused = false;
  let activeIndex = 0;
  let switchTimer = 0;

  const stopTimer = () => {
    window.clearTimeout(switchTimer);
    switchTimer = 0;
  };

  const renderAppearance = () => {
    const appearance = option.states[activeIndex];
    updateMaterialIcon(icon, appearance.material || option.previewMaterial || option.material, {
      skull: appearance.skull || option.previewSkull || option.skull,
      components: appearance.components
    });
    count.textContent = `${activeIndex + 1}/${option.states.length}`;
    count.setAttribute(
      "aria-label",
      `${appearance.conditionLabel}, appearance ${activeIndex + 1} of ${option.states.length}`
    );
    renderGuiItemTooltip(tooltip, appearance, messageMacros, {
      position: activeIndex + 1,
      total: option.states.length
    });
  };

  const scheduleSwitch = () => {
    stopTimer();

    if (option.states.length < 2) {
      return;
    }

    switchTimer = window.setTimeout(() => {
      if (!button.isConnected || (!pointerInside && !focused)) {
        stopTimer();
        return;
      }

      activeIndex = (activeIndex + 1) % option.states.length;
      renderAppearance();
      scheduleSwitch();
    }, GUI_CONDITION_PREVIEW_INTERVAL);
  };

  const start = () => {
    if (button.classList.contains("is-previewing-conditions")) {
      return;
    }

    activeIndex = 0;
    button.classList.add("is-previewing-conditions");
    renderAppearance();
    scheduleSwitch();
  };

  const stop = () => {
    if (pointerInside || focused) {
      return;
    }

    stopTimer();
    button.classList.remove("is-previewing-conditions");
    clearMaterialIcon(icon);
    count.textContent = String(option.states.length);
    count.setAttribute("aria-label", pluralize(option.states.length, "conditional appearance"));
    renderGuiItemTooltip(tooltip, option, messageMacros);
  };

  button.addEventListener("mouseenter", () => {
    pointerInside = true;
    start();
  });
  button.addEventListener("mouseleave", () => {
    pointerInside = false;
    stop();
  });
  button.addEventListener("focus", () => {
    focused = true;
    start();
  });
  button.addEventListener("blur", () => {
    focused = false;
    stop();
  });
}

function conditionalMaterialPreview(option) {
  const materials = option.stateMaterials.slice(0, 4);
  const preview = element("span", "editor-inventory-conditional-materials position-absolute");
  preview.dataset.count = String(materials.length);

  for (const material of materials) {
    const appearance = option.states.find((state) => state.material === material);
    preview.append(materialIconElement(material, {
      className: "editor-inventory-conditional-material",
      skull: appearance?.skull || "",
      components: appearance?.components
    }));
  }

  return preview;
}

function guiMaterialDescription(option) {
  if (option.previewMaterial) {
    return option.previewMaterial;
  }

  if (option.material && option.material !== "Unspecified") {
    return option.material;
  }

  if (option.stateMaterials?.length) {
    return `${pluralize(option.stateMaterials.length, "conditional material")}`;
  }

  return "no material";
}

function positionGuiSlot(button, geometry, layout) {
  if (!geometry) {
    button.hidden = true;
    return;
  }

  button.style.left = `${geometry.x / layout.width * 100}%`;
  button.style.top = `${geometry.y / layout.height * 100}%`;
  button.style.width = `${geometry.width / layout.width * 100}%`;
  button.style.height = `${geometry.height / layout.height * 100}%`;
}

function parseDropPayload(raw) {
  try {
    const parsed = JSON.parse(raw);
    return parsed && Array.isArray(parsed.path) ? parsed : null;
  } catch {
    return null;
  }
}
