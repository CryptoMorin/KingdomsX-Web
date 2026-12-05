import {
  materialTextureCandidates,
  normalizeMaterialId,
  playerHeadTextureUrl
} from "./minecraft-assets.js";
import {
  MINECRAFT_MODEL_ICON_SIZE,
  renderedMinecraftModelIconUrl
} from "./minecraft-model-icon.js";
import { canRenderMinecraftModels } from "./minecraft-renderer.js";

let renderSequence = 0;
const pendingVisibleRenders = new WeakMap();
let visibilityObserver = null;

function ensureVisibilityObserver() {
  if (visibilityObserver || typeof IntersectionObserver !== "function") {
    return visibilityObserver;
  }

  visibilityObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) {
        continue;
      }

      const task = pendingVisibleRenders.get(entry.target);

      if (!task) {
        visibilityObserver.unobserve(entry.target);
        continue;
      }

      pendingVisibleRenders.delete(entry.target);
      visibilityObserver.unobserve(entry.target);
      task();
    }
  }, { rootMargin: "400px 0px" });

  return visibilityObserver;
}

export function materialIconElement(material, {
  className = "",
  skull = "",
  components = {}
} = {}) {
  const root = document.createElement("span");
  root.className = `editor-material-icon d-inline-grid overflow-hidden ${className}`.trim();
  root.setAttribute("aria-hidden", "true");
  updateMaterialIcon(root, material, { skull, components });
  return root;
}

export function updateMaterialIcon(root, material, {
  skull = "",
  components = {}
} = {}) {
  const id = normalizeMaterialId(material);
  const renderId = String(++renderSequence);
  root.dataset.materialRender = renderId;
  pendingVisibleRenders.delete(root);
  visibilityObserver?.unobserve(root);
  root.replaceChildren();
  root.classList.remove("is-loading", "is-missing", "is-model");

  if (!id) {
    renderFallback(root);
    return;
  }

  if (!canRenderMinecraftModels()) {
    renderImageCandidates(root, materialTextureCandidates(material), renderId);
    return;
  }

  root.classList.add("is-loading");
  root.append(loadingIcon());

  const start = () => {
    if (root.dataset.materialRender !== renderId) {
      return;
    }

    renderModel(root, id, renderId, {
      skinUrl: id === "player_head" ? playerHeadTextureUrl(skull) : "",
      components
    }).catch(() => {
      if (root.dataset.materialRender !== renderId) {
        return;
      }

      renderImageCandidates(root, materialTextureCandidates(material), renderId);
    });
  };

  const observer = ensureVisibilityObserver();

  if (observer) {
    pendingVisibleRenders.set(root, start);
    observer.observe(root);
  } else {
    start();
  }
}

export function clearMaterialIcon(root) {
  root.dataset.materialRender = String(++renderSequence);
  pendingVisibleRenders.delete(root);
  visibilityObserver?.unobserve(root);
  root.replaceChildren();
  root.classList.remove("is-loading", "is-missing", "is-model");
}

async function renderModel(root, material, renderId, options) {
  const url = await renderedMinecraftModelIconUrl(material, options);

  if (root.dataset.materialRender !== renderId) {
    return;
  }

  const image = document.createElement("img");
  image.className = "editor-material-icon-model d-block w-100 h-100 object-fit-contain";
  image.width = MINECRAFT_MODEL_ICON_SIZE;
  image.height = MINECRAFT_MODEL_ICON_SIZE;
  image.alt = "";
  image.decoding = "async";
  image.src = url;

  root.classList.remove("is-loading");
  root.classList.add("is-model");
  root.replaceChildren(image);
}

function renderImageCandidates(root, candidates, renderId) {
  root.classList.remove("is-loading", "is-model");

  if (!candidates.length) {
    renderFallback(root);
    return;
  }

  const image = document.createElement("img");
  let candidateIndex = 0;
  configureImage(image, candidates[candidateIndex]);
  image.addEventListener("error", () => {
    if (root.dataset.materialRender !== renderId) {
      return;
    }

    candidateIndex += 1;

    if (candidateIndex < candidates.length) {
      image.src = candidates[candidateIndex];
      return;
    }

    renderFallback(root);
  });
  root.replaceChildren(image);
}

function renderFallback(root) {
  root.classList.remove("is-loading", "is-model");
  root.classList.add("is-missing");

  const icon = document.createElement("i");
  icon.className = "fa-solid fa-cube";
  root.replaceChildren(icon);
}

function configureImage(image, source) {
  image.className = "w-100 h-100 object-fit-contain";
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  image.src = source;
}

function loadingIcon() {
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-cube";
  return icon;
}
