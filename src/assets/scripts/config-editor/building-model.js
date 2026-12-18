import { buildingCoreMaterial } from "./building-hologram.js";
import { normalizeMaterialId } from "./minecraft-assets.js";
import { resolveMessageMacros } from "./message-macros.js";
import { parseSimpleLiteral, pathKey } from "./yaml-source.js";

export function buildingBlockModel(index, schemaId, level, macros = null) {
  const value = (...path) => {
    const entry = index?.byPath.get(pathKey(path));
    return entry && !entry.container ? String(parseSimpleLiteral(entry.source).value) : "";
  };

  const turret = schemaId === "Turrets/turret";
  const mine = turret && value("type").toLowerCase() === "pressure_mine";
  const configured = configuredMaterial(index, level, mine, value, macros);
  const id = configured || defaultBlockId(turret, mine);
  const skull = value("building", String(level), "block", "skull")
    || value("(import)", "turret", "parameters", `<skull-${level}>`);
  const blocks = [{
    namespace: "minecraft",
    id,
    properties: blockProperties(id),
    pos: [0, 0, 0]
  }];

  if (turret && !mine) {
    blocks.push({
      namespace: "minecraft",
      id: "oak_fence",
      properties: { north: "false", east: "false", south: "false", west: "false", waterlogged: "false" },
      pos: [0, -1, 0]
    });
  }

  return {
    blocks,
    mine,
    skinTexture: id === "player_head" ? resolveMessageMacros(skull, macros) : "",
    warnings: configured || (turret && !mine) ? [] : [
      `No block material was resolved for this level. Showing ${id.replaceAll("_", " ")}.`
    ]
  };
}

function configuredMaterial(index, level, mine, value, macros) {
  const imported = mine
    ? value("(import)", "mine", "parameters", "<material>")
    : value("(import)", "structure", "parameters", `<material-${level}>`);
  const material = buildingCoreMaterial(index, level)
    || value("building", String(level), "material")
    || imported;
  const resolved = resolveMessageMacros(material, macros);

  return /[<>]/.test(resolved) ? "" : normalizeMaterialId(resolved);
}

function defaultBlockId(turret, mine) {
  if (mine) {
    return "stone_pressure_plate";
  }

  return turret ? "player_head" : "stone";
}

function blockProperties(id) {
  if (id === "player_head") {
    return { rotation: "8" };
  }

  if (id.endsWith("_weighted_pressure_plate")) {
    return { power: "0" };
  }

  if (id.endsWith("_pressure_plate")) {
    return { powered: "false" };
  }

  return {};
}
