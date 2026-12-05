import { renderMinecraftModel } from "./minecraft-renderer.js";

export const MINECRAFT_MODEL_ICON_SIZE = 48;
const modelIcons = new Map();
const modelIconUrls = new Map();
let scratchCanvas = null;

export async function drawMinecraftModelIcon(canvas, material, {
  skinUrl = "",
  components = {}
} = {}) {
  const source = await renderedModel(material, skinUrl, components);
  canvas.width = MINECRAFT_MODEL_ICON_SIZE;
  canvas.height = MINECRAFT_MODEL_ICON_SIZE;

  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, MINECRAFT_MODEL_ICON_SIZE, MINECRAFT_MODEL_ICON_SIZE);
  context.drawImage(source, 0, 0, MINECRAFT_MODEL_ICON_SIZE, MINECRAFT_MODEL_ICON_SIZE);
}

export async function renderedMinecraftModelIconUrl(material, {
  skinUrl = "",
  components = {}
} = {}) {
  const key = modelKey(material, skinUrl, components);
  let pending = modelIconUrls.get(key);

  if (!pending) {
    pending = renderModelUrl(material, skinUrl, components);
    modelIconUrls.set(key, pending);
    pending.catch(() => {
      if (modelIconUrls.get(key) === pending) {
        modelIconUrls.delete(key);
      }
    });
  }

  return pending;
}

async function renderModelUrl(material, skinUrl, components) {
  const source = await renderedModel(material, skinUrl, components);

  if (!scratchCanvas) {
    scratchCanvas = document.createElement("canvas");
    scratchCanvas.width = MINECRAFT_MODEL_ICON_SIZE;
    scratchCanvas.height = MINECRAFT_MODEL_ICON_SIZE;
  }

  const context = scratchCanvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, MINECRAFT_MODEL_ICON_SIZE, MINECRAFT_MODEL_ICON_SIZE);
  context.drawImage(source, 0, 0, MINECRAFT_MODEL_ICON_SIZE, MINECRAFT_MODEL_ICON_SIZE);
  return scratchCanvas.toDataURL("image/png");
}

function modelKey(material, skinUrl, components) {
  return `${material}\u0000${skinUrl}\u0000${JSON.stringify(components)}`;
}

async function renderedModel(material, skinUrl, components) {
  const key = modelKey(material, skinUrl, components);
  let icon = modelIcons.get(key);

  if (!icon) {
    icon = renderModel(material, skinUrl, components);
    modelIcons.set(key, icon);
    icon.catch(() => {
      if (modelIcons.get(key) === icon) {
        modelIcons.delete(key);
      }
    });
  }

  return icon;
}

async function renderModel(material, skinUrl, components) {
  return renderMinecraftModel({
    material,
    skinUrl,
    components,
    width: MINECRAFT_MODEL_ICON_SIZE,
    height: MINECRAFT_MODEL_ICON_SIZE
  });
}
