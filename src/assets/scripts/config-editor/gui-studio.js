import { actionButton, element, iconButton, pluralize, selectOption } from "./dom.js";
import { openExpressionEditorDialog } from "./expression-assist.js";
import {
  addGuiConditionalStateTransaction,
  applyGuiMultiSlotFiller,
  canEditLocalOptionPlacement,
  guiBorderSlots,
  guiEmptySlots,
  guiSwapTarget,
  moveGuiOptionTransaction,
  placeUnplacedGuiOptionTransaction,
  setGuiOptionSlotsTransaction,
  supportsGuiBorderFill,
  swapGuiOptionsTransaction,
  uniqueGuiStateKey,
  updateGuiMenuLayoutTransaction
} from "./gui-authoring.js";
import { buildGuiPreview, plainGuiText, previewGuiMessage } from "./gui-preview.js";
import { createGuiStudioStage } from "./gui-studio-stage.js";
import { canMaterializeEffectiveEntry } from "./inherited-settings.js";
import { materialIconElement } from "./material-icon.js";
import { messagePreviewElement, readableCondition, renderMessageTitle } from "./message-preview.js";
import { richExpressionPreview, richValueTrigger } from "./rich-value-dialog.js";
import { labelForKey } from "./schema-options.js";
import { openMessageEditor, suggestionInput, toggleControl } from "./setting-controls.js";
import { findSectionOwner } from "./settings-form.js";
import { attachRegistry, registryForType } from "./spigot-registry.js";
import { directChildren, samePath } from "./yaml-path.js";
import { moveDocumentMappingEntryToIndex, parseSimpleLiteral, pathKey } from "./yaml-source.js";

const POSITION_KEYS = new Set(["slot", "slots", "posx", "posy"]);
const PLACEMENT_ACTION_KEYS = new Set([
  ...POSITION_KEYS,
  "sound",
  "commands",
  "message",
  "perform-action",
  "refresh",
  "condition",
  "interaction",
  "context-start-row"
]);
const ITEM_QUICK_FIELDS = ["name", "material", "lore", "glow", "skull", "amount", "enchants", "flags"];
const ACTION_QUICK_FIELDS = ["sound", "commands", "message", "perform-action", "condition", "refresh"];
const STATE_QUICK_FIELDS = ["condition", "name", "material", "lore", "glow", "sound", "commands"];
const INVENTORY_TYPE_CHOICES = [
  "CHEST",
  "HOPPER",
  "DISPENSER",
  "DROPPER",
  "ANVIL",
  "BARREL",
  "ENDER_CHEST",
  "SHULKER_BOX",
  "FURNACE",
  "BLAST_FURNACE",
  "SMOKER",
  "WORKBENCH",
  "CRAFTING",
  "CRAFTER"
];

export function createGuiStudioController(elements, callbacks) {
  const studio = {
    fileName: "",
    selectedSlot: null,
    selectedOptionPathKey: "",
    selectedSwitchValue: "",
    inspectorTab: "item",
    explicitTab: false,
    activeStateKey: "",
    pinnedStates: new Map(),
    toolMode: "select",
    paintSlots: new Set(),
    fillerMaterial: "BLACK_STAINED_GLASS_PANE",
    editingSlotsPathKey: "",
    placementMode: "edit",
    editingSlotsDraft: new Set(),
    addingStateOpen: false,
    unplacedQuery: "",
    unplacedCollapsed: false
  };

  let activePreview = null;
  let activeDocument = null;
  let activeEffectiveIndex = null;
  let activeSections = [];
  let activeMessageMacros = null;
  let activeMessageTokens = [];
  let activeEditable = true;
  let activeModalMode = false;
  let brushInput = null;
  let attachedTypeSignature = "";
  let attachedRowsSignature = "";

  const stage = createGuiStudioStage(elements.guiPreviewGrid, {
    onSelectSlot(slotNumber, option) {
      if (studio.toolMode === "paint") {
        studio.toolMode = "select";
        studio.paintSlots.clear();
        renderAuthoringBar(activePreview);
      }

      selectSlotAndInspect(slotNumber, option);
    },
    onInspectSlot(slotNumber, option) {
      selectSlotAndInspect(slotNumber, option);
      window.requestAnimationFrame(() => {
        const target = elements.guiSlotPane.querySelector(".editor-gui-slot-pane-title, h2, button, input, select")
          ?? elements.guiSlotPane;
        target.focus?.({ preventScroll: true });
      });
    },
    onTogglePaintSlot(slotNumber) {
      if (studio.paintSlots.has(slotNumber)) {
        studio.paintSlots.delete(slotNumber);
      } else {
        studio.paintSlots.add(slotNumber);
      }

      renderAuthoringBar(activePreview);
      stage.updateSelectionClasses(studio, findEditingSlotsOption(activePreview));
    },
    onToggleEditSlot(slotNumber) {
      if (studio.placementMode === "move") {
        studio.editingSlotsDraft.clear();
        studio.editingSlotsDraft.add(slotNumber);
      } else if (studio.editingSlotsDraft.has(slotNumber)) {
        studio.editingSlotsDraft.delete(slotNumber);
      } else {
        studio.editingSlotsDraft.add(slotNumber);
      }

      renderAuthoringBar(activePreview);
      stage.updateSelectionClasses(studio, findEditingSlotsOption(activePreview));
    },
    onEscapeMode() {
      resetModes();
      renderAuthoringBar(activePreview);
      renderGridStage(activePreview);
    },
    onDropPlace(dragged, slotNumber) {
      executePlacementTransaction(() => {
        placeUnplacedGuiOptionTransaction(activeDocument, dragged, slotNumber, activePreview);
        focusOption(dragged.path, { slot: slotNumber });
        return {
          path: dragged.path,
          message: `Placed ${dragged.label} in slot ${slotNumber}.`,
          title: "Button placed"
        };
      });
    },
    onDropMove(dragged, slotNumber) {
      executePlacementTransaction(() => {
        if (!moveGuiOptionTransaction(activeDocument, dragged, slotNumber, activePreview)) {
          return null;
        }

        focusOption(dragged.path, { slot: slotNumber });
        return {
          path: dragged.path,
          message: `Moved ${dragged.label} to slot ${slotNumber}.`,
          title: "Button moved"
        };
      });
    },
    onDropSwap(dragged, target, slotNumber) {
      executePlacementTransaction(() => {
        swapGuiOptionsTransaction(activeDocument, dragged, target, activePreview, slotNumber);
        focusOption(dragged.path, { slot: slotNumber });
        return {
          path: dragged.path,
          message: `Swapped ${dragged.label} and ${target.label}.`,
          title: "Buttons swapped"
        };
      });
    },
    onAnnounce: callbacks.onAnnounce
  });

  const resetForFile = (fileName = "") => {
    studio.fileName = fileName;
    studio.selectedSlot = null;
    studio.selectedOptionPathKey = "";
    studio.selectedSwitchValue = "";
    studio.inspectorTab = "item";
    studio.explicitTab = false;
    studio.activeStateKey = "";
    studio.pinnedStates.clear();
    studio.toolMode = "select";
    studio.paintSlots.clear();
    studio.editingSlotsPathKey = "";
    studio.editingSlotsDraft.clear();
    studio.addingStateOpen = false;
    studio.unplacedQuery = "";
    attachedTypeSignature = "";
    attachedRowsSignature = "";
    stage.reset();
  };

  const resetModes = () => {
    studio.toolMode = "select";
    studio.paintSlots.clear();
    studio.editingSlotsPathKey = "";
    studio.editingSlotsDraft.clear();
    studio.addingStateOpen = false;
  };

  const focusOption = (optionPath, { slot = null } = {}) => {
    studio.selectedOptionPathKey = pathKey(optionPath);
    studio.selectedSwitchValue = "";
    studio.explicitTab = false;
    studio.activeStateKey = "";
    studio.addingStateOpen = false;

    if (Number.isInteger(slot)) {
      studio.selectedSlot = slot;
    } else if (activePreview) {
      const matched = activePreview.options.find((candidate) => samePath(candidate.path, optionPath));
      studio.selectedSlot = matched?.slots.length ? matched.slots[0] : null;
    }
  };

  const setSelectedSlot = (slot) => {
    studio.selectedSlot = slot;
    studio.selectedOptionPathKey = "";
    studio.selectedSwitchValue = "";
    studio.explicitTab = false;
    studio.activeStateKey = "";
    studio.addingStateOpen = false;
  };

  const handleRenamePath = (previousPath, nextPath) => {
    const prevKey = pathKey(previousPath);
    const nextKey = pathKey(nextPath);

    if (studio.selectedOptionPathKey === prevKey) {
      studio.selectedOptionPathKey = nextKey;
    }

    if (studio.editingSlotsPathKey === prevKey) {
      studio.editingSlotsPathKey = nextKey;
    }

    if (studio.pinnedStates.has(prevKey)) {
      const pinned = studio.pinnedStates.get(prevKey);
      studio.pinnedStates.delete(prevKey);
      studio.pinnedStates.set(nextKey, pinned);
    }

    if (previousPath.length === 3 && studio.activeStateKey === previousPath[2]) {
      studio.activeStateKey = nextPath[2];
    }
  };

  const ensureBrushControls = () => {
    if (brushInput) {
      return;
    }

    brushInput = element("input", "form-control form-control-sm editor-input");
    brushInput.type = "text";
    brushInput.value = studio.fillerMaterial;
    brushInput.placeholder = "Search filler material";
    brushInput.setAttribute("aria-label", "Filler material");

    const registry = registryForType({ typeName: "Material" }, "material");
    const picker = registry ? attachRegistry(brushInput, registry) : brushInput;
    const updateFiller = () => {
      studio.fillerMaterial = brushInput.value.trim() || "BLACK_STAINED_GLASS_PANE";
    };

    brushInput.addEventListener("input", updateFiller);
    brushInput.addEventListener("change", updateFiller);
    elements.guiBrushHost.replaceChildren(picker);
  };

  const renderMenuBar = (preview, { outpostPage = null, outpostPages = [], editableOutpost = false, modalMode = false } = {}) => {
    renderMessageTitle(elements.guiStudioTitle, preview.title, activeMessageMacros);
    elements.guiEditTitle.disabled = !activeEditable;

    const currentType = String(preview.type || "CHEST").toLocaleUpperCase("en-US");
    const typeOptions = INVENTORY_TYPE_CHOICES.includes(currentType)
      ? INVENTORY_TYPE_CHOICES
      : [currentType, ...INVENTORY_TYPE_CHOICES];
    const nextTypeSignature = `${typeOptions.join(",")}:${currentType}`;

    if (nextTypeSignature !== attachedTypeSignature) {
      attachedTypeSignature = nextTypeSignature;
      elements.guiTypeSelect.value = currentType;
      attachRegistry(elements.guiTypeSelect, {
        id: "inventory-type",
        values: typeOptions,
        selected: currentType,
        onChoose: changeInventoryType
      });
    }

    elements.guiRowsControl.hidden = preview.type.toUpperCase() !== "CHEST";
    const nextRowsSignature = String(preview.rows);

    if (nextRowsSignature !== attachedRowsSignature) {
      attachedRowsSignature = nextRowsSignature;
      elements.guiRowsSelect.value = nextRowsSignature;
      attachRegistry(elements.guiRowsSelect, {
        id: "inventory-rows",
        showIdentifier: false,
        values: ["1", "2", "3", "4", "5", "6"],
        selected: nextRowsSignature,
        displayName: (rows) => `${pluralize(Number(rows), "row")} (${Number(rows) * 9} slots)`,
        onChoose: (rows) => changeInventoryRows(Number(rows))
      });
    }

    const hasSound = Boolean(activeDocument?.index?.byPath?.has("sound"));
    const soundLabel = elements.guiOpenSound.querySelector("span");

    if (soundLabel) {
      soundLabel.textContent = hasSound ? "Edit sound" : "Add sound";
    }

    elements.guiOpenSound.disabled = !activeEditable && !hasSound;
    elements.guiMenuSettings.hidden = modalMode;

    const previewMeta = [
      element("span", "editor-pill fw-bold text-nowrap d-inline-flex align-items-center", `${preview.columns} × ${preview.rows}`),
      element("span", "editor-pill fw-bold text-nowrap d-inline-flex align-items-center", pluralize(preview.options.length, "button")),
      element("span", "editor-pill fw-bold text-nowrap d-inline-flex align-items-center", preview.type)
    ];

    if (outpostPage) {
      previewMeta.unshift(element(
        "span",
        "editor-pill fw-bold text-nowrap d-inline-flex align-items-center",
        `Page ${outpostPage.page} of ${outpostPages.length}`
      ));
    }

    elements.guiPreviewMeta.replaceChildren(...previewMeta);
    elements.outpostPageActions.hidden = !outpostPage || !editableOutpost;
    elements.deleteOutpostPage.disabled = !activeEditable || outpostPages.length <= 1;
    elements.addOutpostPage.disabled = !activeEditable;
    elements.deleteOutpostPage.title = outpostPages.length <= 1
      ? "An outpost needs at least one page"
      : `Delete outpost page ${outpostPage?.page}`;

    const notices = [];

    if (preview.inheritedCount) {
      notices.push(
        `${pluralize(preview.inheritedCount, "button")} ${preview.inheritedCount === 1 ? "comes" : "come"} from a shared template. Select one to customize it only for this file.`
      );
    }

    if (preview.collisions.length) {
      notices.push(
        `${pluralize(preview.collisions.length, "slot")} ${preview.collisions.length === 1 ? "contains" : "contain"} more than one button.`
      );
    }

    if (preview.invalid.length) {
      notices.push(
        `${pluralize(preview.invalid.length, "button position")} ${preview.invalid.length === 1 ? "falls" : "fall"} outside this inventory.`
      );
    }

    elements.guiPreviewNotice.textContent = notices.join(" ");
    elements.guiPreviewNotice.hidden = notices.length === 0;
  };

  const renderAuthoringBar = (preview) => {
    ensureBrushControls();

    const editingSlotsOption = findEditingSlotsOption(preview);

    if (studio.editingSlotsPathKey && !editingSlotsOption) {
      studio.editingSlotsPathKey = "";
      studio.editingSlotsDraft.clear();
    }

    const editingSlots = Boolean(editingSlotsOption);
    elements.guiSlotPane.inert = editingSlots;
    elements.guiPreviewUnplaced.inert = editingSlots;
    elements.guiTypeSelect.disabled = !activeEditable || editingSlots;
    elements.guiRowsSelect.disabled = !activeEditable || editingSlots;

    const borderAllowed = supportsGuiBorderFill(preview);
    elements.guiAuthoringBar.hidden = editingSlots;
    elements.guiEditSlotsBar.hidden = !editingSlots;

    if (editingSlots && editingSlotsOption) {
      const original = editingSlotsOption.slots;
      const draft = studio.editingSlotsDraft;
      const changed = original.length !== draft.size || original.some((slot) => !draft.has(slot));
      const moving = studio.placementMode === "move";
      const adding = studio.placementMode === "add";
      const destination = [...draft][0];
      const swap = moving && guiSwapTarget(editingSlotsOption, destination, preview);
      const label = editingSlotsOption.label;
      let instruction;

      if (swap) {
        instruction = `Swap ${label} (slot ${original[0]}) with ${swap.label} (slot ${destination}).`;

        if (swap.slots.length > 1) {
          instruction += ` Other slots for ${swap.label} stay unchanged.`;
        }
      } else if (moving) {
        instruction = changed
          ? `Move ${label} from slot ${original[0]} to slot ${destination}.`
          : `Move ${label} from slot ${original[0]} to an empty slot, or select another button to swap.`;
      } else if (adding) {
        instruction = `Slot ${original[0]} stays assigned. Select more slots for the same button (${draft.size} selected).`;
      } else {
        instruction = `Select or clear slots for ${label} (${draft.size} selected).`;
      }

      elements.guiEditSlotsLabel.textContent = instruction;
      elements.guiEditSlotsDone.textContent = swap ? "Swap buttons" : moving ? "Move button" : "Apply slots";
      elements.guiEditSlotsDone.disabled = !activeEditable || !changed;
      return;
    }

    elements.guiToolSwitch.dataset.editorModeCurrent = studio.toolMode;
    elements.guiToolSwitch.style.setProperty("--editor-segment-index", studio.toolMode === "paint" ? "1" : "0");

    elements.guiToolButtons.forEach((button) => {
      const active = button.dataset.guiTool === studio.toolMode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
      button.disabled = !activeEditable && button.dataset.guiTool === "paint";
    });

    const painting = studio.toolMode === "paint";
    const paintCount = studio.paintSlots.size;

    elements.guiBrushHost.hidden = !painting;
    brushInput.disabled = !activeEditable;
    elements.guiFillBorder.hidden = !painting;
    elements.guiFillBorder.disabled = !activeEditable || !borderAllowed;
    elements.guiFillBorder.title = borderAllowed
      ? "Fill empty outer border slots with the chosen material"
      : `${preview.type} inventories do not have a multi-row border`;
    elements.guiFillEmpty.hidden = !painting;
    elements.guiFillEmpty.disabled = !activeEditable || guiEmptySlots(preview).length === 0;
    elements.guiPaintApply.hidden = !painting || paintCount === 0;
    elements.guiPaintApply.disabled = !activeEditable;
    elements.guiPaintCount.textContent = `Apply ${pluralize(paintCount, "slot")}`;
    elements.guiPaintCancel.hidden = !painting;
  };

  const renderGridStage = (preview) => {
    stage.render({
      preview,
      studio,
      editingOption: findEditingSlotsOption(preview),
      editable: activeEditable,
      messageMacros: activeMessageMacros
    });
  };

  const renderUnplacedTray = (preview) => {
    const query = studio.unplacedQuery.trim().toLocaleLowerCase("en-US");
    elements.guiPreviewUnplacedSearch.value = studio.unplacedQuery;

    const options = preview.unplaced.filter((option) => !query || [
      option.key,
      option.label,
      option.material,
      option.name,
      option.lore,
      ...option.states.flatMap((item) => [item.label, item.material, item.name, item.lore])
    ].join(" ").toLocaleLowerCase("en-US").includes(query));

    elements.guiPreviewUnplacedList.replaceChildren(...options.map((option) => unplacedCard(option, preview)));

    if (query && !options.length) {
      elements.guiPreviewUnplacedList.append(
        element("p", "editor-form-empty mb-0", "No other or unplaced buttons match this filter.")
      );
    }

    elements.guiPreviewUnplaced.hidden = preview.unplaced.length === 0;
    updateUnplacedCollapse();
  };

  const unplacedCard = (option, preview) => {
    const isSelected = studio.selectedSlot === null && studio.selectedOptionPathKey === pathKey(option.path);
    const card = element("article", `editor-gui-unplaced editor-surface-card rounded-3 p-3${isSelected ? " is-selected" : ""}`);
    const canDragPlace = activeEditable && !option.inherited && !option.generated && !option.switchShared;
    card.draggable = canDragPlace;

    if (canDragPlace) {
      card.addEventListener("dragstart", (event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", JSON.stringify({
          kind: "place",
          path: option.path
        }));
      });
    }

    const row = element("div", "d-flex align-items-center justify-content-between gap-2");
    const info = element("div", "d-flex align-items-center gap-2 min-w-0");
    const material = option.previewMaterial || option.material || "STONE";
    info.append(
      materialIconElement(material, {
        className: "editor-material-control-icon flex-shrink-0",
        skull: option.previewSkull || option.representativeSkull || option.skull,
        components: option.components
      }),
      element("strong", "text-truncate", option.label)
    );

    const actions = element("div", "d-inline-flex align-items-center gap-1 flex-shrink-0");
    const inspectBtn = element("button", "btn btn-sm btn-site-secondary", "Inspect");
    inspectBtn.type = "button";
    inspectBtn.addEventListener("click", () => {
      studio.selectedSlot = null;
      focusOption(option.path);
      renderInspector(preview);
    });
    actions.append(inspectBtn);

    row.append(info, actions);
    card.append(row);
    return card;
  };

  const updateUnplacedCollapse = () => {
    const collapsed = studio.unplacedCollapsed;
    elements.guiPreviewUnplacedList.hidden = collapsed;
    elements.guiPreviewUnplacedSearch.hidden = collapsed;
    elements.guiPreviewUnplacedToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    elements.guiPreviewUnplacedToggleIcon.className = collapsed ? "fa-solid fa-chevron-down" : "fa-solid fa-chevron-up";
    elements.guiPreviewUnplacedToggleLabel.textContent = collapsed ? "Expand" : "Collapse";
  };

  const selectSlotAndInspect = (slotNumber, option = null) => {
    setSelectedSlot(slotNumber);

    if (option) {
      studio.selectedOptionPathKey = pathKey(option.path);
      studio.selectedSwitchValue = option.switchValue ?? "";
    }

    stage.updateSelectionClasses(studio, findEditingSlotsOption(activePreview));
    renderInspector(activePreview);
  };

  const renderInspector = (preview) => {
    stage.updateSharedSlots();

    if (!preview || (activeModalMode && studio.selectedSlot === null && !studio.selectedOptionPathKey)) {
      elements.guiPreviewWorkspace.classList.remove("has-selected-slot");
      elements.guiSlotPane.hidden = true;
      elements.guiSlotPane.replaceChildren();
      return;
    }

    const activeElement = document.activeElement;
    const focusedTabId = activeElement instanceof Element
      && activeElement.getAttribute("role") === "tab"
      && elements.guiSlotPane.contains(activeElement)
      ? activeElement.id
      : "";

    elements.guiPreviewWorkspace.classList.add("has-selected-slot");
    elements.guiSlotPane.hidden = false;

    const slot = studio.selectedSlot !== null ? preview.slots[studio.selectedSlot] ?? null : null;

    if (slot) {
      renderSlotInspector(slot, preview);
    } else {
      const unplacedOption = studio.selectedOptionPathKey
        ? preview.options.find((candidate) => pathKey(candidate.path) === studio.selectedOptionPathKey)
          ?? buildSwitchParentOption(studio.selectedOptionPathKey, preview)
        : null;

      if (unplacedOption) {
        renderOptionInspector(unplacedOption, preview, { slot: null, collisions: [] });
      } else {
        renderMenuOverviewInspector(preview);
      }
    }

    if (focusedTabId) {
      document.getElementById(focusedTabId)?.focus({ preventScroll: true });
    }
  };

  const renderMenuOverviewInspector = (preview) => {
    const filledCount = preview.slots.filter((slot) => slot.options.length > 0).length;
    const emptyCount = preview.slotCount - filledCount;

    const header = element("div", "d-flex align-items-start justify-content-between gap-2");
    const copy = element("div", "min-w-0");
    copy.append(
      element("span", "editor-eyebrow", "Menu overview"),
      element("h2", "editor-gui-slot-pane-title mb-1 mt-1", "Select a slot to edit")
    );
    header.append(copy);

    const body = element("div", "d-grid gap-3 mt-3");
    const stats = element("div", "d-flex flex-wrap gap-2");
    stats.append(
      element("span", "editor-pill fw-bold", `${filledCount}/${preview.slotCount} slots used`),
      element("span", "editor-pill fw-bold", `${emptyCount} empty`),
      ...(preview.unplaced.length
        ? [element("span", "editor-pill fw-bold", `${preview.unplaced.length} unplaced`)]
        : [])
    );
    body.append(
      stats,
      element("p", "editor-preview-copy mb-0", "Select a slot to add or edit a button. Drag single-slot buttons to move or swap them.")
    );

    if (preview.collisions.length) {
      const collisionCard = element("div", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
      collisionCard.append(element("strong", "small text-warning", pluralize(preview.collisions.length, "slot collision")));
      const row = element("div", "d-flex flex-wrap gap-2");

      for (const collided of preview.collisions) {
        const jump = element("button", "btn btn-sm btn-site-secondary", `Inspect slot ${collided.slot}`);
        jump.type = "button";
        jump.addEventListener("click", () => selectSlotAndInspect(collided.slot, collided.options.at(-1)));
        row.append(jump);
      }

      collisionCard.append(row);
      body.append(collisionCard);
    }

    if (preview.invalid.length) {
      const invalidCard = element("div", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
      invalidCard.append(element("strong", "small text-warning", pluralize(preview.invalid.length, "out-of-bounds button")));
      const row = element("div", "d-flex flex-wrap gap-2");

      for (const item of preview.invalid) {
        const jump = element("button", "btn btn-sm btn-site-secondary", `${item.option.label} (slot ${item.slot})`);
        jump.type = "button";
        jump.addEventListener("click", () => {
          studio.selectedSlot = null;
          focusOption(item.option.path);
          renderInspector(preview);
        });
        row.append(jump);
      }

      invalidCard.append(row);
      body.append(invalidCard);
    }

    elements.guiSlotPane.replaceChildren(header, body);
  };

  const renderSlotInspector = (slot, preview) => {
    if (!slot.options.length) {
      renderEmptySlotInspector(slot, preview);
      return;
    }

    const collisions = slot.options;
    const selectedOption = collisions.find((candidate) =>
      pathKey(candidate.path) === studio.selectedOptionPathKey
        && (!candidate.switchShared || (candidate.switchValue ?? "") === studio.selectedSwitchValue)
    ) ?? collisions.at(-1);

    studio.selectedOptionPathKey = pathKey(selectedOption.path);
    studio.selectedSwitchValue = selectedOption.switchValue ?? "";
    renderOptionInspector(selectedOption, preview, { slot, collisions });
  };

  const renderEmptySlotInspector = (slot, preview) => {
    const cols = Math.max(1, preview.columns || 9);
    const coordText = supportsGuiBorderFill(preview)
      ? ` · Col ${slot.slot % cols + 1}, Row ${Math.floor(slot.slot / cols) + 1}`
      : "";

    const header = inspectorHeader(`Inventory slot${coordText}`, `Slot ${slot.slot}`, () => {
      setSelectedSlot(null);
      stage.updateSelectionClasses(studio, findEditingSlotsOption(preview));
      renderInspector(preview);
    });

    const body = element("div", "d-grid gap-3 mt-3");
    body.append(element("p", "editor-preview-copy mb-0", "This slot is empty and available for a new button."));

    const addBtn = actionButton(
      "Add button here",
      "fa-solid fa-plus",
      "btn btn-site btn-site-primary d-inline-flex align-items-center justify-content-center gap-2 fw-bold"
    );
    addBtn.disabled = !activeEditable;
    addBtn.addEventListener("click", () => callbacks.onAddButtonAtSlot(slot.slot));
    body.append(addBtn);

    const quickFiller = actionButton(
      `Place ${studio.fillerMaterial} filler here`,
      "fa-solid fa-fill-drip",
      "btn btn-sm btn-site-secondary d-inline-flex align-items-center justify-content-center gap-2"
    );
    quickFiller.disabled = !activeEditable;
    quickFiller.addEventListener("click", () => fillSlotsWithFiller([slot.slot], `slot ${slot.slot}`, preview));
    body.append(quickFiller);

    const localUnplaced = preview.unplaced.filter((candidate) => !candidate.inherited && !candidate.generated && !candidate.switchShared);

    if (localUnplaced.length) {
      const placeBox = element("div", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
      placeBox.append(element("strong", "small", "Place an existing unplaced button here"));

      const row = element("div", "d-flex gap-2");
      const select = element("select", "form-select form-select-sm editor-input dark-select flex-grow-1");
      select.setAttribute("aria-label", "Choose unplaced button to place here");
      select.disabled = !activeEditable;

      for (const candidate of localUnplaced) {
        select.append(selectOption(candidate.label, pathKey(candidate.path)));
      }

      const placeBtn = element("button", "btn btn-sm btn-site-secondary flex-shrink-0", "Place");
      placeBtn.type = "button";
      placeBtn.disabled = !activeEditable;
      placeBtn.addEventListener("click", () => {
        const chosen = localUnplaced.find((candidate) => pathKey(candidate.path) === select.value);

        if (!chosen) {
          return;
        }

        executePlacementTransaction(() => {
          placeUnplacedGuiOptionTransaction(activeDocument, chosen, slot.slot, preview);
          focusOption(chosen.path, { slot: slot.slot });
          return {
            path: chosen.path,
            message: `Placed ${chosen.label} in slot ${slot.slot}.`,
            title: "Button placed"
          };
        });
      });

      row.append(select, placeBtn);
      placeBox.append(row);
      body.append(placeBox);
    }

    elements.guiSlotPane.replaceChildren(header, body);
  };

  const renderOptionInspector = (option, preview, { slot = null, collisions = [] } = {}) => {
    if (slot && option.slots.length > 1 && !studio.editingSlotsPathKey && studio.toolMode === "select") {
      stage.updateSharedSlots(option.slots, slot.slot);
    }

    const slotText = slot !== null
      ? `Slot ${slot.slot}`
      : option.slots.length
        ? `${option.slots.length} assigned slots`
        : "Unplaced button";
    const header = inspectorHeader(slotText, option.label, () => {
      setSelectedSlot(null);
      stage.updateSelectionClasses(studio, findEditingSlotsOption(preview));
      renderInspector(preview);
    });

    const body = element("div", "d-grid gap-3 mt-3");

    if (collisions.length > 1) {
      const notice = element("div", "editor-gui-slot-option rounded-3 p-2 d-grid gap-2");
      notice.append(element(
        "p",
        "editor-gui-slot-pane-warning editor-preview-notice mb-0",
        `${collisions.length} buttons share slot ${slot.slot}. Choose which button to inspect:`
      ));

      const switcher = element("div", "d-flex flex-wrap gap-1");

      for (const candidate of collisions) {
        const isCurrent = pathKey(candidate.path) === pathKey(option.path)
          && (!candidate.switchShared || (candidate.switchValue ?? "") === (option.switchValue ?? ""));
        const pill = element(
          "button",
          `btn btn-sm ${isCurrent ? "btn-site-primary fw-bold" : "btn-site-secondary"}`,
          candidate.label
        );
        pill.type = "button";
        pill.setAttribute("aria-pressed", isCurrent ? "true" : "false");
        pill.addEventListener("click", () => {
          studio.selectedOptionPathKey = pathKey(candidate.path);
          studio.selectedSwitchValue = candidate.switchValue ?? "";
          studio.activeStateKey = "";
          studio.explicitTab = false;
          renderInspector(preview);
        });
        switcher.append(pill);
      }

      notice.append(switcher);
      body.append(notice);
    }

    body.append(buildOptionSummaryCard(option, preview));

    if (option.switchShared) {
      const switchCard = element("div", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
      switchCard.append(element(
        "p",
        "editor-preview-copy mb-0",
        `This slot displays variant “${option.switchValue}” from shared switch [${option.switchName}]. Placement is controlled by the parent button.`
      ));

      if (option.parentPath) {
        const parentBtn = actionButton(
          "Edit parent switch layout",
          "fa-solid fa-diagram-project",
          "btn btn-sm btn-site-secondary d-inline-flex align-items-center justify-content-center gap-2"
        );
        parentBtn.addEventListener("click", () => {
          studio.selectedSlot = null;
          focusOption(option.parentPath);
          renderInspector(preview);
        });
        switchCard.append(parentBtn);
      }

      body.append(switchCard);
    }

    if (option.inherited || option.generated) {
      body.append(buildReadOnlyOriginCard(option));
      elements.guiSlotPane.replaceChildren(header, body);
      return;
    }

    const owner = findSectionOwner(activeSections, option.path);
    const effectiveDefaultTab = option.switchName && !option.switchShared
      ? "actions"
      : option.states.length > 0 && !option.name && !option.material
        ? "states"
        : "item";
    const activeTab = studio.explicitTab ? studio.inspectorTab : effectiveDefaultTab;
    studio.inspectorTab = activeTab;

    const tabEntries = [
      ["item", "Item"],
      ["actions", "Placement & Actions"],
      ["states", `Conditional appearances (${option.states.length})`]
    ];
    const tabs = element("div", "d-flex flex-wrap gap-1");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Button settings sections");

    const activateTab = (tabId, { focus = false } = {}) => {
      studio.inspectorTab = tabId;
      studio.explicitTab = true;
      renderInspector(preview);

      if (focus) {
        document.getElementById(`editor-gui-tab-${tabId}`)?.focus({ preventScroll: true });
      }
    };

    for (const [index, [id, label]] of tabEntries.entries()) {
      const selected = activeTab === id;
      const tabBtn = element(
        "button",
        `btn btn-sm btn-site-secondary editor-chip-button${selected ? " is-active" : ""}`,
        label
      );
      tabBtn.type = "button";
      tabBtn.id = `editor-gui-tab-${id}`;
      tabBtn.role = "tab";
      tabBtn.tabIndex = selected ? 0 : -1;
      tabBtn.setAttribute("aria-selected", selected ? "true" : "false");
      tabBtn.setAttribute("aria-controls", "editor-gui-tabpanel");
      tabBtn.addEventListener("click", () => activateTab(id));
      tabBtn.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          return;
        }

        event.preventDefault();
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? tabEntries.length - 1
            : (index + (event.key === "ArrowLeft" ? -1 : 1) + tabEntries.length) % tabEntries.length;
        activateTab(tabEntries[nextIndex][0], { focus: true });
      });
      tabs.append(tabBtn);
    }

    body.append(tabs);

    const tabPanel = element("div", "d-grid gap-3");
    tabPanel.id = "editor-gui-tabpanel";
    tabPanel.setAttribute("role", "tabpanel");
    tabPanel.setAttribute("aria-labelledby", `editor-gui-tab-${activeTab}`);

    if (activeTab === "item") {
      renderOwnerFieldsSubset(tabPanel, owner, {
        quickFields: ITEM_QUICK_FIELDS,
        includeField: (key) => !PLACEMENT_ACTION_KEYS.has(key),
        includeGroup: (group) => !PLACEMENT_ACTION_KEYS.has(group.key) && !isStateGroup(option, group),
        addTitle: "Add item field"
      });
    } else if (activeTab === "actions") {
      renderOwnerFieldsSubset(tabPanel, owner, {
        quickFields: ACTION_QUICK_FIELDS,
        includeField: (key) => PLACEMENT_ACTION_KEYS.has(key)
          && (!POSITION_KEYS.has(key) || activeDocument.index.byPath.has(pathKey([...option.path, key]))),
        includeGroup: (group) => PLACEMENT_ACTION_KEYS.has(group.key) && !isStateGroup(option, group),
        addTitle: "Add action field"
      });

      if (option.slots.length && canEditLocalOptionPlacement(option)) {
        tabPanel.append(buildUnplaceButton(option, preview));
      }
    } else {
      renderStatesTab(tabPanel, option, owner, preview);
    }

    body.append(tabPanel);
    elements.guiSlotPane.replaceChildren(header, body);
  };

  const buildOptionSummaryCard = (option, preview) => {
    const card = element("section", "editor-gui-slot-option rounded-3 p-3 d-grid gap-3");
    const details = element("div", "d-grid gap-2 min-w-0");
    const titleRow = element("div", "d-flex flex-wrap align-items-center justify-content-between gap-2");
    titleRow.append(
      element("strong", "text-truncate", option.label),
      element("code", "editor-setting-key", option.key)
    );
    details.append(titleRow);

    if (option.slots.length > 1) {
      details.append(element(
        "p",
        "editor-preview-notice editor-preview-copy mb-0",
        `This button occupies ${option.slots.length} slots. Any edits will apply to all of them. Slots: ${option.slots.join(", ")}.`
      ));
    }

    const appearances = option.states.length ? option.states : [option];
    details.append(...appearances.map((appearance) => renderAppearanceRow(option, appearance)));

    if (option.inherited || option.generated || option.switchShared) {
      const originLabel = option.switchShared
        ? `Shared switch · ${option.switchName}`
        : option.generated
          ? `Shared: ${option.generatedBy}`
          : `Inherited: ${option.origin}`;
      details.append(element(
        "span",
        "editor-pill fw-bold text-nowrap d-inline-flex align-items-center justify-self-start",
        originLabel
      ));
    }

    const actions = element("div", "d-flex flex-wrap gap-2");
    const removals = element("div", "d-flex flex-wrap gap-2");

    if (!option.inherited && !option.generated && !option.switchShared) {
      if (canEditLocalOptionPlacement(option)) {
        const modes = option.slots.length === 1
          ? [["move", "Move button", "fa-arrows-up-down-left-right"], ["add", "Add slots", "fa-plus"]]
          : [["edit", option.slots.length ? "Edit slots" : "Assign slots", "fa-table-cells"]];

        for (const [mode, label, icon] of modes) {
          const button = actionButton(label, `fa-solid ${icon}`, "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2");
          button.disabled = !activeEditable;
          button.addEventListener("click", () => {
            studio.toolMode = "select";
            studio.paintSlots.clear();
            studio.placementMode = mode;
            studio.editingSlotsPathKey = pathKey(option.path);
            studio.editingSlotsDraft = new Set(option.slots);
            renderAuthoringBar(preview);
            renderGridStage(preview);
            elements.guiEditSlotsBar.scrollIntoView({ block: "center" });
            stage.focusFirstAvailableSlot();
          });
          actions.append(button);
        }

        const selected = studio.selectedSlot;

        if (option.slots.length > 1 && option.slots.includes(selected)) {
          const clear = element("button", "btn btn-sm btn-site-secondary", `Remove from slot ${selected} only`);
          clear.type = "button";
          clear.disabled = !activeEditable;
          clear.addEventListener("click", () => {
            executePlacementTransaction(() => {
              const remaining = option.slots.filter((slot) => slot !== selected);
              setGuiOptionSlotsTransaction(activeDocument, option, remaining, preview);
              setSelectedSlot(selected);
              return {
                path: option.path,
                message: `Removed ${option.label} from slot ${selected} only.`,
                title: "Slot cleared"
              };
            });
          });
          removals.append(clear);
        }
      }

      const settingsBtn = actionButton("Show in config", "fa-solid fa-sliders", "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2");
      settingsBtn.addEventListener("click", () => callbacks.onOpenOptionInSettings(option));
      actions.append(settingsBtn);

      const removeBtn = actionButton(
        option.slots.length > 1 ? `Delete from all ${option.slots.length} slots` : "Delete button",
        "fa-solid fa-trash",
        "btn btn-sm btn-site-danger d-inline-flex align-items-center gap-2"
      );
      removeBtn.disabled = !activeEditable;
      removeBtn.addEventListener("click", () => callbacks.onRemoveOption(option.path, option.slots.length));
      removals.append(removeBtn);
    }

    card.append(details);

    if (actions.childElementCount) {
      card.append(actions, removals);
    }

    return card;
  };

  const buildReadOnlyOriginCard = (option) => {
    const card = element("section", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
    const effectiveEntry = activeEffectiveIndex?.byPath?.get(pathKey(option.path));
    const canCustomize = canMaterializeEffectiveEntry(effectiveEntry);

    card.append(element(
      "p",
      "editor-preview-copy mb-0",
      canCustomize
        ? "This button comes from a template or generator. Customize it here to copy its settings into this file for editing."
        : "This button is generated or inherited. Open its template to edit shared settings."
    ));

    const actionBtn = actionButton(
      canCustomize ? "Customize here" : option.generated ? "Open shared settings" : "Open template",
      canCustomize ? "fa-solid fa-copy" : "fa-solid fa-arrow-up-right-from-square",
      "btn btn-sm btn-site btn-site-primary fw-bold d-inline-flex align-items-center justify-content-center gap-2"
    );
    actionBtn.disabled = canCustomize && !activeEditable;
    actionBtn.addEventListener("click", () => callbacks.onMaterializeOrOpen(option, { inStudio: true }));
    card.append(actionBtn);
    return card;
  };

  const buildUnplaceButton = (option, preview) => {
    const unplaceBtn = actionButton(
      "Clear all assigned slots",
      "fa-solid fa-box-archive",
      "btn btn-sm btn-site-secondary d-inline-flex align-items-center justify-content-center gap-2"
    );
    unplaceBtn.disabled = !activeEditable;
    unplaceBtn.addEventListener("click", async () => {
      if (!await callbacks.onConfirm({
        title: "Unplace this button?",
        message: `Clear all ${option.slots.length} slots assigned to ${option.label}? The button remains in your config under Unplaced buttons.`,
        confirmLabel: "Unplace button"
      })) {
        return;
      }

      executePlacementTransaction(() => {
        setGuiOptionSlotsTransaction(activeDocument, option, [], preview);
        studio.selectedSlot = null;
        studio.selectedOptionPathKey = pathKey(option.path);
        return {
          path: option.path,
          message: `Unplaced ${option.label}.`,
          title: "Button unplaced"
        };
      });
    });
    return unplaceBtn;
  };

  const renderStatesTab = (container, option, owner, preview) => {
    const toolbar = element("div", "d-flex flex-wrap align-items-center justify-content-between gap-2");
    toolbar.append(element(
      "span",
      "editor-control-hint",
      option.states.length
        ? "Conditions are checked from top to bottom. Pin an appearance to preview it in the inventory."
        : "No conditional appearances configured yet."
    ));

    const addStateToggle = actionButton("Add appearance", "fa-solid fa-plus", "btn btn-sm btn-site-secondary d-inline-flex align-items-center gap-2");
    addStateToggle.disabled = !activeEditable;
    addStateToggle.addEventListener("click", () => {
      studio.addingStateOpen = !studio.addingStateOpen;
      renderInspector(preview);
    });
    toolbar.append(addStateToggle);
    container.append(toolbar);

    if (studio.addingStateOpen && activeEditable) {
      container.append(buildAddStateForm(option, preview));
    }

    if (!option.states.length) {
      return;
    }

    if (!studio.activeStateKey || !option.states.some((candidate) => candidate.key === studio.activeStateKey)) {
      studio.activeStateKey = option.states[0].key;
    }

    const optionKey = pathKey(option.path);
    const pinnedKey = studio.pinnedStates.get(optionKey) ?? "";
    const stateList = element("div", "d-grid gap-2");

    option.states.forEach((stateEntry, index) => {
      const selected = stateEntry.key === studio.activeStateKey;
      const pinned = stateEntry.key === pinnedKey;
      const row = element(
        "div",
        `editor-gui-state-row rounded-3 p-2 d-flex align-items-center justify-content-between gap-2${selected ? " is-selected" : ""}`
      );
      const selectBtn = element("button", "btn btn-sm btn-link text-decoration-none text-start d-flex align-items-center gap-2 flex-grow-1 min-w-0 p-1");
      selectBtn.type = "button";
      selectBtn.setAttribute("aria-pressed", selected ? "true" : "false");

      const copy = element("span", "d-grid min-w-0");
      copy.append(
        element("strong", "text-truncate text-light", stateEntry.label),
        element("small", "text-truncate editor-control-hint", stateEntry.conditionLabel)
      );
      selectBtn.append(
        materialIconElement(stateEntry.material || option.material || "STONE", {
          className: "editor-material-control-icon flex-shrink-0",
          skull: stateEntry.skull || option.skull,
          components: stateEntry.components
        }),
        copy
      );
      selectBtn.addEventListener("click", () => {
        studio.activeStateKey = stateEntry.key;
        renderInspector(preview);
      });

      const controls = element("div", "d-inline-flex align-items-center gap-1 flex-shrink-0");
      const pinBtn = element("button", `btn btn-sm ${pinned ? "btn-site-primary fw-bold" : "btn-site-secondary"}`);
      pinBtn.type = "button";
      pinBtn.title = pinned ? "Unpin grid preview" : "Pin this appearance on the grid";
      pinBtn.setAttribute("aria-pressed", pinned ? "true" : "false");
      pinBtn.textContent = pinned ? "Pinned" : "Pin";
      pinBtn.addEventListener("click", () => {
        if (pinned) {
          studio.pinnedStates.delete(optionKey);
        } else {
          studio.pinnedStates.set(optionKey, stateEntry.key);
        }

        const refreshed = rebuildActivePreview();
        renderGridStage(refreshed);
        renderInspector(refreshed);
      });
      controls.append(pinBtn);

      if (activeEditable && !stateEntry.isFallback) {
        const up = iconButton(`Move ${stateEntry.label} up`, "fa-solid fa-arrow-up", "editor-icon-button editor-interactive-surface d-inline-grid");
        up.disabled = index === 0;
        up.addEventListener("click", () => moveStateEntry(stateEntry.path, option.states[index - 1]?.path, -1));

        const nextIsFallback = option.states[index + 1]?.isFallback;
        const down = iconButton(`Move ${stateEntry.label} down`, "fa-solid fa-arrow-down", "editor-icon-button editor-interactive-surface d-inline-grid");
        down.disabled = index === option.states.length - 1 || nextIsFallback;
        down.addEventListener("click", () => moveStateEntry(stateEntry.path, option.states[index + 1]?.path, 1));
        controls.append(up, down);
      }

      if (activeEditable) {
        const del = iconButton(
          `Remove appearance ${stateEntry.label}`,
          "fa-solid fa-trash",
          "editor-icon-button editor-interactive-surface editor-icon-button--danger d-inline-grid"
        );
        del.addEventListener("click", () => callbacks.onRemoveOption(stateEntry.path));
        controls.append(del);
      }

      row.append(selectBtn, controls);
      stateList.append(row);
    });

    container.append(stateList);

    const activeState = option.states.find((candidate) => candidate.key === studio.activeStateKey);

    if (activeState) {
      const stateOwner = findSectionOwner(activeSections, activeState.path)
        ?? owner?.groups?.find((group) => samePath(group.path, activeState.path));

      if (stateOwner) {
        container.append(element("h3", "editor-eyebrow mb-0 mt-1", `${activeState.label} fields`));
        renderOwnerFieldsSubset(container, stateOwner, {
          quickFields: STATE_QUICK_FIELDS,
          includeField: () => true,
          includeGroup: () => true,
          addTitle: `Add field to ${activeState.label}`
        });
      }
    }
  };

  const buildAddStateForm = (option, preview) => {
    const form = element("form", "editor-gui-slot-option rounded-3 p-3 d-grid gap-2");
    form.append(element("strong", "small", "New conditional appearance"));

    const fallback = toggleControl("Use when no other condition matches", false);

    if (!option.states.some((state) => state.isFallback)) {
      form.append(fallback.root);
    }

    let condition = "";
    let name = "";
    const conditionButton = richValueTrigger("Edit appearance condition", richExpressionPreview("Show when…", "condition"));
    const namePreview = () => messagePreviewElement(name || "Set item name", {
      macros: activeMessageMacros,
      showHeading: false,
      showDetails: false,
      interactive: false
    });
    const nameButton = richValueTrigger("Edit formatted item name", namePreview());
    const material = suggestionInput({ typeName: "Material" }, "material");
    material.input.setAttribute("aria-label", "Appearance material");

    const updateSubmit = () => {
      submit.disabled = (!fallback.input.checked && !condition) || (!name.trim() && !material.input.value.trim());
    };

    fallback.input.addEventListener("change", () => {
      conditionButton.hidden = fallback.input.checked;
      updateSubmit();
    });
    material.input.addEventListener("input", updateSubmit);
    conditionButton.addEventListener("click", () => openExpressionEditorDialog({
      language: "condition",
      title: "Show appearance when",
      value: condition,
      onSave: (value) => {
        condition = value.trim();
        conditionButton.replaceChildren(richExpressionPreview(condition ? `When ${readableCondition(condition)}` : "Show when…", "condition"));
        updateSubmit();
        return true;
      }
    }));
    nameButton.addEventListener("click", () => openMessageEditor({
      entry: { messageMacros: activeMessageMacros, messageTokens: activeMessageTokens, defaultSource: "" },
      source: name,
      title: "Edit item name",
      eyebrow: "Formatted message",
      onSave: (value) => {
        name = value;
        nameButton.replaceChildren(namePreview());
        updateSubmit();
      }
    }));

    const actions = element("div", "d-flex flex-wrap justify-content-end gap-2 mt-1");
    const cancel = element("button", "btn btn-sm btn-site-secondary", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      studio.addingStateOpen = false;
      renderInspector(preview);
    });

    const submit = element("button", "btn btn-sm btn-site btn-site-primary fw-bold", "Create appearance");
    submit.type = "submit";
    actions.append(cancel, submit);

    form.append(conditionButton, nameButton, material.root, actions);
    updateSubmit();
    form.addEventListener("submit", (event) => {
      event.preventDefault();

      if (submit.disabled) {
        return;
      }

      try {
        const materialId = material.input.value.trim();
        const stateKey = fallback.input.checked
          ? uniqueGuiStateKey(activeDocument.index, option.path, "else")
          : uniqueGuiStateKey(activeDocument.index, option.path, plainGuiText(name) || materialId);
        const nextPath = addGuiConditionalStateTransaction(activeDocument, option.path, {
          stateKey,
          condition: fallback.input.checked ? "" : condition,
          name,
          material: materialId
        });
        studio.addingStateOpen = false;
        studio.activeStateKey = nextPath.at(-1);
        callbacks.onCommitTransaction(nextPath, {
          message: `Added appearance ${labelForKey(nextPath.at(-1))}.`,
          title: "Appearance added"
        });
      } catch (error) {
        callbacks.onAnnounce(error.message, true);
      }
    });

    return form;
  };

  const renderSubGroup = (subGroup) => {
    const details = element("details", "editor-gui-subobject rounded-3 p-2");
    details.open = true;
    const summary = element("summary", "fw-semibold small cursor-pointer", subGroup.label || labelForKey(subGroup.key));
    const inner = element("div", "d-grid gap-2 mt-2");
    const subFields = subGroup.fields ?? [];

    subFields.forEach((field, index) => inner.append(callbacks.renderField(field, index, subFields, subGroup)));

    for (const nestedGroup of subGroup.groups ?? []) {
      inner.append(renderSubGroup(nestedGroup));
    }

    if (activeEditable && (subGroup.availableFields?.length || subGroup.dynamicMapping)) {
      inner.append(buildAddFieldRow(subGroup, `Add to ${subGroup.label}`, []));
    }

    details.append(summary, inner);
    return details;
  };

  const renderOwnerFieldsSubset = (container, owner, { quickFields, includeField, includeGroup, addTitle }) => {
    if (!owner) {
      return;
    }

    const matchingFields = (owner.fields ?? []).filter((field) => includeField(field.entry.key));
    const fieldsHost = element("div", "editor-gui-inspector d-grid gap-2");
    fieldsHost.inert = !activeEditable;

    matchingFields.forEach((field, index) => {
      fieldsHost.append(callbacks.renderField(field, index, matchingFields, owner));
    });

    for (const subGroup of (owner.groups ?? []).filter((group) => includeGroup(group))) {
      fieldsHost.append(renderSubGroup(subGroup));
    }

    if (!activeEditable) {
      callbacks.onLockControls?.(fieldsHost);
    }

    container.append(fieldsHost);

    if (activeEditable && owner.availableFields?.length) {
      const allowedAvailable = owner.availableFields.filter((candidate) => includeField(candidate.key));

      if (allowedAvailable.length) {
        container.append(buildAddFieldRow({ ...owner, availableFields: allowedAvailable }, addTitle, quickFields));
      }
    }
  };

  const buildAddFieldRow = (owner, title, quickKeys) => {
    const box = element("div", "editor-gui-slot-option rounded-3 p-2 d-grid gap-2");
    box.append(element("span", "editor-eyebrow", title));

    const available = owner.availableFields ?? [];
    const quick = quickKeys
      .map((key) => available.find((candidate) => candidate.key === key))
      .filter(Boolean);

    if (quick.length) {
      const chips = element("div", "d-flex flex-wrap gap-1");

      for (const item of quick) {
        const chip = element("button", "editor-pill fw-bold text-nowrap editor-chip-button", `+ ${item.label}`);
        chip.type = "button";
        chip.addEventListener("click", () => callbacks.onAddAvailableSetting(owner, item.key));
        chips.append(chip);
      }

      box.append(chips);
    }

    if (available.length) {
      const row = element("div", "d-flex gap-2");
      const select = element("select", "form-select form-select-sm editor-input dark-select flex-grow-1");
      select.setAttribute("aria-label", title);
      select.append(selectOption("Choose another field…", ""));

      for (const candidate of available) {
        select.append(selectOption(candidate.label, candidate.key));
      }

      const add = element("button", "btn btn-sm btn-site-secondary flex-shrink-0", "Add");
      add.type = "button";
      add.disabled = true;
      select.addEventListener("change", () => {
        add.disabled = !select.value;
      });
      add.addEventListener("click", () => {
        if (select.value) {
          callbacks.onAddAvailableSetting(owner, select.value);
        }
      });

      row.append(select, add);
      box.append(row);
    }

    return box;
  };

  const renderAppearanceRow = (option, appearance) => {
    const item = element("div", "editor-gui-slot-appearance d-grid gap-1 min-w-0");

    if (option.states.length > 0) {
      item.append(element(
        "span",
        "editor-condition-label d-block fw-bold",
        `${appearance.conditionLabel}:`
      ));
    }

    const material = appearance.previewMaterial
      || appearance.material
      || option.previewMaterial
      || option.material
      || "Unspecified";
    const row = element("div", "editor-gui-item d-flex align-items-start gap-3 min-w-0");
    const tooltip = element("span", "editor-minecraft-tooltip editor-gui-item-tooltip mw-100");
    const name = previewGuiMessage(
      appearance.previewName ?? appearance.name ?? option.previewName ?? option.name,
      activeMessageMacros
    );
    tooltip.append(messagePreviewElement(name, {
      compact: true,
      macros: activeMessageMacros,
      showHeading: false
    }));
    row.append(
      materialIconElement(material, {
        className: "editor-gui-item-icon flex-shrink-0",
        skull: appearance.previewSkull
          || appearance.skull
          || option.previewSkull
          || option.representativeSkull
          || option.skull,
        components: appearance.components || option.components
      }),
      tooltip
    );
    item.append(row);
    return item;
  };

  const executePlacementTransaction = (fn) => {
    if (!activeEditable || !activeDocument) {
      return;
    }

    try {
      const outcome = fn();

      if (!outcome) {
        return;
      }

      callbacks.onCommitTransaction(outcome.path, {
        message: outcome.message,
        title: outcome.title
      });
    } catch (error) {
      callbacks.onAnnounce(error.message, true);
    }
  };

  const moveStateEntry = (statePath, targetStatePath, direction) => {
    if (!activeEditable || !activeDocument || !targetStatePath) {
      return;
    }

    const siblings = directChildren(activeDocument.index, statePath.slice(0, -1));
    const targetIndex = siblings.findIndex((entry) => samePath(entry.path, targetStatePath));

    if (targetIndex < 0) {
      return;
    }

    try {
      moveDocumentMappingEntryToIndex(activeDocument, statePath, targetIndex);
      callbacks.onCommitTransaction(statePath, {
        message: direction < 0 ? "Moved appearance up." : "Moved appearance down.",
        title: "Appearance reordered"
      });
    } catch (error) {
      callbacks.onAnnounce(error.message, true);
    }
  };

  const fillSlotsWithFiller = (slots, label, preview) => {
    const available = new Set(guiEmptySlots(preview));
    const emptyTargetSlots = [...new Set(slots)].filter((slot) => available.has(slot));

    if (!emptyTargetSlots.length) {
      callbacks.onAnnounce(`No empty ${label} slots are available to fill.`, true, "No empty slots");
      return;
    }

    executePlacementTransaction(() => {
      const material = studio.fillerMaterial || "BLACK_STAINED_GLASS_PANE";
      const targetPath = applyGuiMultiSlotFiller(activeDocument, {
        material,
        slots: emptyTargetSlots,
        preview
      });
      studio.toolMode = "select";
      studio.paintSlots.clear();
      focusOption(targetPath, { slot: emptyTargetSlots[0] });
      return {
        path: targetPath,
        message: `Added filler ${material} to ${pluralize(emptyTargetSlots.length, "slot")}.`,
        title: "Filler added"
      };
    });
  };

  const findEditingSlotsOption = (preview) => {
    if (!studio.editingSlotsPathKey || !preview) {
      return null;
    }

    return preview.options.find((candidate) => pathKey(candidate.path) === studio.editingSlotsPathKey) ?? null;
  };

  const rebuildActivePreview = () => {
    activePreview = buildGuiPreview(activeEffectiveIndex ?? activeDocument.index, {
      macros: activeMessageMacros,
      pinnedStates: studio.pinnedStates
    });
    return activePreview;
  };

  const inspectorHeader = (eyebrow, titleText, onClose) => {
    const header = element("div", "d-flex align-items-start justify-content-between gap-2");
    const copy = element("div", "min-w-0");
    const heading = element("h2", "editor-gui-slot-pane-title mb-0 mt-1 text-truncate", titleText);
    heading.tabIndex = -1;
    copy.append(element("span", "editor-eyebrow", eyebrow), heading);

    const controls = element("div", "d-inline-flex align-items-center gap-1 flex-shrink-0");
    const backBtn = actionButton("Grid", "fa-solid fa-arrow-up", "btn btn-sm btn-site-secondary editor-gui-back-btn align-items-center gap-1");
    backBtn.addEventListener("click", () => {
      elements.guiPreviewGrid.scrollIntoView({ behavior: "smooth", block: "nearest" });
      stage.focusSlot(studio.selectedSlot ?? 0);
    });

    const closeBtn = iconButton("Close slot inspector", "fa-solid fa-xmark", "editor-icon-button editor-interactive-surface d-inline-grid");
    closeBtn.addEventListener("click", onClose);
    controls.append(backBtn, closeBtn);

    header.append(copy, controls);
    return header;
  };

  const changeInventoryType = (nextType) => {
    if (!activeEditable || !activeDocument || nextType === activePreview?.type) {
      return;
    }

    executePlacementTransaction(() => {
      updateGuiMenuLayoutTransaction(activeDocument, {
        type: nextType,
        rows: activePreview?.rows
      });
      return {
        path: ["type"],
        message: `Changed inventory type to ${labelForKey(nextType)}.`,
        title: "Layout updated"
      };
    });
  };

  const changeInventoryRows = (nextRows) => {
    if (!activeEditable || !activeDocument || nextRows === activePreview?.rows) {
      return;
    }

    executePlacementTransaction(() => {
      updateGuiMenuLayoutTransaction(activeDocument, { rows: nextRows });
      return {
        path: ["rows"],
        message: `Set inventory height to ${pluralize(nextRows, "row")}.`,
        title: "Layout updated"
      };
    });
  };

  const render = ({
    fileName,
    document,
    effectiveIndex,
    sections,
    messageMacros,
    messageTokens,
    outpostPage = null,
    outpostPages = [],
    editableOutpost = false,
    editable = true,
    modalMode = false
  }) => {
    if (fileName !== studio.fileName) {
      resetForFile(fileName);
    }

    activeDocument = document;
    activeEffectiveIndex = effectiveIndex;
    activeSections = sections ?? [];
    activeMessageMacros = messageMacros ?? null;
    activeMessageTokens = messageTokens ?? [];
    activeEditable = editable;
    activeModalMode = modalMode;

    const previous = activePreview;
    const preview = rebuildActivePreview();

    // Follow the button when a placement field moves it away from the selected slot
    if (studio.selectedOptionPathKey && studio.inspectorTab === "actions") {
      const selected = preview.options.find((option) => pathKey(option.path) === studio.selectedOptionPathKey);

      if (selected && !selected.switchShared && !selected.slots.includes(studio.selectedSlot)) {
        const oldSlots = previous?.options.find((option) => samePath(option.path, selected.path))?.slots ?? [];
        const visibleSlots = selected.slots.filter((slot) => preview.slots[slot]);
        studio.selectedSlot = visibleSlots.find((slot) => !oldSlots.includes(slot)) ?? visibleSlots[0] ?? null;
      }
    }

    renderMenuBar(preview, { outpostPage, outpostPages, editableOutpost, modalMode });
    renderAuthoringBar(preview);
    renderGridStage(preview);
    renderUnplacedTray(preview);
    renderInspector(preview);
    return preview;
  };

  elements.guiEditTitle.addEventListener("click", () => {
    if (!activeEditable || !activeDocument) {
      return;
    }

    const titleEntry = activeDocument.index.byPath.get("title");
    const currentValue = titleEntry
      ? String(parseSimpleLiteral(titleEntry.source).value ?? activePreview?.title ?? "")
      : String(activePreview?.title ?? "");

    openMessageEditor({
      entry: {
        key: "title",
        source: titleEntry?.source ?? '""',
        messageMacros: activeMessageMacros,
        messageTokens: activeMessageTokens,
        defaultSource: ""
      },
      source: currentValue,
      eyebrow: "GUI menu title",
      title: "Edit inventory title",
      onSave: (nextTitle) => {
        executePlacementTransaction(() => {
          updateGuiMenuLayoutTransaction(activeDocument, { title: nextTitle });
          return {
            path: ["title"],
            message: "Updated menu title.",
            title: "Title updated"
          };
        });
      }
    });
  });

  elements.guiOpenSound.addEventListener("click", () => callbacks.onOpenSoundSetting());
  elements.guiMenuSettings.addEventListener("click", () => callbacks.onOpenMenuSettings());

  elements.guiToolButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextTool = button.dataset.guiTool;

      if (!["select", "paint"].includes(nextTool) || !activePreview) {
        return;
      }

      if (nextTool === "paint" && !activeEditable) {
        return;
      }

      studio.toolMode = nextTool;

      if (nextTool === "select") {
        studio.paintSlots.clear();
      }

      renderAuthoringBar(activePreview);
      renderGridStage(activePreview);
      renderInspector(activePreview);
    });
  });

  elements.guiFillBorder.addEventListener("click", () => {
    if (activePreview && activeEditable) {
      fillSlotsWithFiller(guiBorderSlots(activePreview), "border", activePreview);
    }
  });

  elements.guiFillEmpty.addEventListener("click", () => {
    if (activePreview && activeEditable) {
      fillSlotsWithFiller(guiEmptySlots(activePreview), "empty", activePreview);
    }
  });

  elements.guiPaintApply.addEventListener("click", () => {
    if (activePreview && activeEditable && studio.paintSlots.size) {
      fillSlotsWithFiller([...studio.paintSlots], "selected", activePreview);
    }
  });

  elements.guiPaintCancel.addEventListener("click", () => {
    studio.toolMode = "select";
    studio.paintSlots.clear();

    if (activePreview) {
      renderAuthoringBar(activePreview);
      renderGridStage(activePreview);
      renderInspector(activePreview);
    }
  });

  elements.guiEditSlotsDone.addEventListener("click", () => {
    const targetOption = findEditingSlotsOption(activePreview);

    if (!targetOption || !activeEditable) {
      return;
    }

    const nextSlots = [...studio.editingSlotsDraft].sort((a, b) => a - b);

    if (nextSlots.length === 0) {
      callbacks.onConfirm({
        title: "Unplace this button?",
        message: `No slots remain selected for ${targetOption.label}. Keep it as an unplaced button?`,
        confirmLabel: "Unplace button"
      }).then((confirmed) => {
        if (!confirmed) {
          return;
        }

        executePlacementTransaction(() => {
          setGuiOptionSlotsTransaction(activeDocument, targetOption, [], activePreview);
          studio.editingSlotsPathKey = "";
          studio.editingSlotsDraft.clear();
          studio.selectedSlot = null;
          return {
            path: targetOption.path,
            message: `Unplaced ${targetOption.label}.`,
            title: "Button unplaced"
          };
        });
      });
      return;
    }

    executePlacementTransaction(() => {
      const swap = studio.placementMode === "move" && guiSwapTarget(targetOption, nextSlots[0], activePreview);

      if (swap) {
        swapGuiOptionsTransaction(activeDocument, targetOption, swap, activePreview, nextSlots[0]);
      } else {
        setGuiOptionSlotsTransaction(activeDocument, targetOption, nextSlots, activePreview);
      }

      studio.editingSlotsPathKey = "";
      studio.editingSlotsDraft.clear();
      studio.selectedSlot = nextSlots[0];
      return {
        path: targetOption.path,
        message: swap ? `Swapped ${targetOption.label} and ${swap.label}.` : `Updated slots for ${targetOption.label}.`,
        title: swap ? "Buttons swapped" : "Slots updated"
      };
    });
  });

  elements.guiEditSlotsCancel.addEventListener("click", () => {
    studio.editingSlotsPathKey = "";
    studio.editingSlotsDraft.clear();

    if (activePreview) {
      renderAuthoringBar(activePreview);
      renderGridStage(activePreview);
      renderInspector(activePreview);
    }
  });

  elements.guiPreviewUnplacedSearch.addEventListener("input", () => {
    studio.unplacedQuery = elements.guiPreviewUnplacedSearch.value;

    if (activePreview) {
      renderUnplacedTray(activePreview);
    }
  });

  elements.guiPreviewUnplacedToggle.addEventListener("click", () => {
    studio.unplacedCollapsed = !studio.unplacedCollapsed;
    updateUnplacedCollapse();
  });

  return {
    render,
    focusOption,
    handleRenamePath,
    resetForFile
  };
}

function isStateGroup(option, group) {
  return option?.states?.some((state) => samePath(state.path, group.path)) ?? false;
}

function buildSwitchParentOption(optionKeyText, preview) {
  const variant = preview?.options?.find((candidate) =>
    candidate.parentPath && pathKey(candidate.parentPath) === optionKeyText
  );

  if (!variant?.parentPath) {
    return null;
  }

  return {
    key: variant.parentPath.at(-1),
    label: labelForKey(variant.parentPath.at(-1)),
    path: variant.parentPath,
    slots: variant.parentSlots ?? variant.slots ?? [],
    position: variant.parentPosition ?? null,
    states: [],
    switchName: variant.switchName ?? "",
    inherited: false,
    generated: false,
    switchShared: false
  };
}
