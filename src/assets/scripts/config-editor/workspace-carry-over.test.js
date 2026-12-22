import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./remote-session-crypto.js";
import {
  applyCarryOver,
  carryOverFileNames,
  carryOverPlanIsEmpty,
  planCarryOver,
  readUnsavedWork,
  rebasePendingCode
} from "./workspace-carry-over.js";
import {
  addWorkspaceSchematic,
  createWorkspaceFile,
  openWorkspaceArtifact,
  removeWorkspaceFile,
  removeWorkspaceSchematic,
  replaceWorkspaceSchematic,
  selectWorkspaceFile,
  workspaceChangeSummary,
  workspaceDownloadArtifact,
  workspaceRecoveryArtifact,
  workspaceSchematicFiles
} from "./workspace-session.js";
import { replaceDocumentSource } from "./yaml-source.js";

const pages = "guis/en/structures/outpost";
const config = "lang: en\nclaims: 10\nprefix: '[K]'\n";

async function openSession(yaml, { schematics = {}, schematicDirectories = [], outpostPageDirectories = [] } = {}) {
  const files = { ...Object.fromEntries(Object.entries(yaml).map(([path, text]) => [path, strToU8(text)])), ...schematics };
  const manifest = strToU8(JSON.stringify({
    protocol: 1,
    pluginVersion: "1.17.27.1",
    files: await Promise.all(Object.entries(files).map(async ([path, bytes]) => ({ path, sha256: await sha256Hex(bytes) }))),
    capabilities: { schematicDirectories, outpostPageDirectories }
  }));

  return openWorkspaceArtifact({
    name: "server-configs.zip",
    bytes: zipSync({ ...files, "kingdomsx-editor.json": manifest }),
    remoteProtocol: 1
  });
}

function edit(workspace, path, change) {
  const { document } = selectWorkspaceFile(workspace, path);
  replaceDocumentSource(document, change(document.currentText));
}

function sourceOf(workspace, path) {
  return workspace.files.find((session) => session.fileName === path)?.document.currentText;
}

async function planFrom(edited, target, pendingCode = null) {
  const { blob } = await workspaceRecoveryArtifact(edited, pendingCode);

  return planCarryOver(target, await readUnsavedWork(new Uint8Array(await blob.arrayBuffer())));
}

describe("carrying unsaved work into another session", () => {
  it("has nothing to offer when the server already holds the edits among newer ones", async () => {
    const edited = await openSession({ "config.yml": config });
    edit(edited, "config.yml", (text) => text.replace("lang: en", "lang: de"));
    const fresh = await openSession({ "config.yml": config.replace("lang: en", "lang: de").replace("claims: 10", "claims: 25") });

    expect(carryOverPlanIsEmpty(await planFrom(edited, fresh))).toBe(true);
  });

  it("adds edits to configs that changed on the server and leaves them ready to save", async () => {
    const edited = await openSession({ "config.yml": config, "claims.yml": "max: 1\r\nmin: 0\r\n" });
    edit(edited, "config.yml", (text) => text.replace("lang: en", "lang: de"));
    edit(edited, "claims.yml", (text) => text.replace("max: 1", "max: 2"));
    const fresh = await openSession({ "config.yml": config.replace("claims: 10", "claims: 25"), "claims.yml": "max: 1\r\nmin: 3\r\n" });

    const plan = await planFrom(edited, fresh);
    expect(plan.conflicts).toEqual([]);
    expect(carryOverFileNames(plan)).toEqual(["claims.yml", "config.yml"]);
    const next = await applyCarryOver(fresh, plan);

    expect(sourceOf(next, "config.yml")).toBe("lang: de\nclaims: 25\nprefix: '[K]'\n");
    expect(sourceOf(next, "claims.yml")).toBe("max: 2\r\nmin: 3\r\n");
    expect(workspaceChangeSummary(next)).toEqual({ files: 2, changes: 2 });
    expect(workspaceChangeSummary(fresh)).toEqual({ files: 0, changes: 0 });
  });

  it("applies the chosen side of a conflict without undoing unrelated edits in that file", async () => {
    const edited = await openSession({ "config.yml": config });
    edit(edited, "config.yml", () => "lang: de\nclaims: 40\nprefix: '[K]'\n");
    const fresh = await openSession({ "config.yml": "lang: en\nclaims: 25\nprefix: '[S]'\n" });

    for (const [choice, claims] of [["yours", 40], ["server", 25]]) {
      const plan = await planFrom(edited, fresh);
      expect(plan.conflicts).toMatchObject([{ path: "config.yml", paths: [["claims"]], choice: null }]);
      plan.conflicts[0].choice = choice;
      expect(sourceOf(await applyCarryOver(fresh, plan), "config.yml")).toBe(`lang: de\nclaims: ${claims}\nprefix: '[S]'\n`);
    }
  });

  it("reports work that has no place in the new session", async () => {
    const edited = await openSession({ "config.yml": config, "claims.yml": "max: 1\n" });
    edit(edited, "config.yml", (text) => text.replace("lang: en", "lang: de"));
    edit(edited, "claims.yml", () => "max: 2\n");
    const plan = await planFrom(edited, await openSession({ "config.yml": config }));

    expect(carryOverFileNames(plan)).toEqual(["config.yml"]);
    expect(plan.skipped).toEqual(["claims.yml"]);
  });

  it("notices when most of the configs belong to a different server", async () => {
    const files = { "a.yml": "a: 1\n", "b.yml": "b: 1\n", "c.yml": "c: 1\n" };
    const edited = await openSession(files);
    edit(edited, "a.yml", () => "a: 2\n");

    expect((await planFrom(edited, await openSession({ ...files, "b.yml": "b: 9\n" }))).unfamiliar).toBe(false);
    expect((await planFrom(edited, await openSession({ ...files, "b.yml": "b: 9\n", "c.yml": "c: 9\n" }))).unfamiliar).toBe(true);
  });

  it("carries page additions and removals and asks when the server edited a removed page", async () => {
    const options = { outpostPageDirectories: [pages] };
    const files = { [`${pages}/1.yml`]: "title: 1\n", [`${pages}/2.yml`]: "title: 2\n" };
    const edited = await openSession(files, options);
    createWorkspaceFile(edited, `${pages}/3.yml`, "title: 3\n");
    removeWorkspaceFile(edited, `${pages}/1.yml`);

    const clean = await openSession(files, options);
    selectWorkspaceFile(clean, `${pages}/1.yml`);
    const next = await applyCarryOver(clean, await planFrom(edited, clean));
    expect(next.activePath).toBe(`${pages}/2.yml`);
    const saved = unzipSync(new Uint8Array(await (await workspaceDownloadArtifact(next)).blob.arrayBuffer()));
    expect(Object.keys(saved).filter((path) => path.startsWith(pages)).sort()).toEqual([`${pages}/2.yml`, `${pages}/3.yml`]);

    const changed = await openSession({ ...files, [`${pages}/1.yml`]: "title: server\n" }, options);
    const plan = await planFrom(edited, changed);
    expect(plan.conflicts).toMatchObject([{ path: `${pages}/1.yml`, wholeFile: true }]);
    plan.conflicts[0].choice = "server";
    expect(sourceOf(await applyCarryOver(changed, plan), `${pages}/1.yml`)).toBe("title: server\n");
  });

  it("keeps the last page when both sides removed different ones and still carries other edits", async () => {
    const options = { outpostPageDirectories: [pages] };
    const files = { "config.yml": config, [`${pages}/1.yml`]: "title: 1\n", [`${pages}/2.yml`]: "title: 2\n" };
    const edited = await openSession(files, options);
    edit(edited, "config.yml", (text) => text.replace("lang: en", "lang: de"));
    removeWorkspaceFile(edited, `${pages}/1.yml`);
    const open = await openSession(files, options);
    removeWorkspaceFile(open, `${pages}/2.yml`);

    const plan = await planFrom(edited, open);
    expect(plan.skipped).toEqual([`${pages}/1.yml`]);
    const next = await applyCarryOver(open, plan);
    expect(next.files.map((session) => session.fileName)).toEqual(["config.yml", `${pages}/1.yml`]);
    expect(sourceOf(next, "config.yml")).toContain("lang: de");
  });

  it("reads back Code text above the size limit of a config", async () => {
    const edited = await openSession({ "config.yml": config });
    const source = `# ${"x".repeat(11 * 1024 * 1024)}\n`;

    expect((await planFrom(edited, edited, { fileName: "config.yml", source })).pendingCode.source).toBe(source);
  });

  it.each(["", "plugins/Kingdoms/"])("carries schematic changes below \"%s\" including a level that switched its file type", async (root) => {
    const arrow = `${root}schematics/turrets/arrow`;
    const options = {
      schematics: { [`${arrow}/1.schematic`]: Uint8Array.of(1), [`${arrow}/2.schematic`]: Uint8Array.of(2) },
      schematicDirectories: [{ path: arrow, config: `${root}Turrets/arrow.yml` }]
    };
    const files = { [`${root}Turrets/arrow.yml`]: "max-level: 3\n" };
    const edited = await openSession(files, options);
    await replaceWorkspaceSchematic(edited, `${arrow}/1.schematic`, new File([Uint8Array.of(9)], "1.schem"), { updateExtension: true });
    removeWorkspaceSchematic(edited, `${arrow}/2.schematic`);
    await addWorkspaceSchematic(edited, arrow, 3, new File([Uint8Array.of(3)], "3.schem"));

    const fresh = await openSession(files, options);
    const next = await applyCarryOver(fresh, await planFrom(edited, fresh));
    expect(workspaceSchematicFiles(next).map((entry) => [entry.path, [...entry.bytes]]).sort()).toEqual([
      [`${arrow}/1.schem`, [9]],
      [`${arrow}/3.schem`, [3]]
    ]);
    await expect(workspaceDownloadArtifact(next)).resolves.toBeTruthy();

    const conflicting = await openSession(files, {
      ...options,
      schematics: { ...options.schematics, [`${arrow}/1.schematic`]: Uint8Array.of(7) }
    });
    const plan = await planFrom(edited, conflicting);
    expect(plan.conflicts).toMatchObject([{ path: `${arrow}/1.schem`, wholeFile: true }]);
    plan.conflicts[0].choice = "server";
    expect(workspaceSchematicFiles(await applyCarryOver(conflicting, plan)).find((entry) => entry.path === `${arrow}/1.schematic`).bytes).toEqual(Uint8Array.of(7));
  });

  it("reopens unapplied Code text on top of the server's newer lines without losing what was typed", async () => {
    const edited = await openSession({ "config.yml": config });
    const fresh = await openSession({ "config.yml": config.replace("lang: en", "lang: de").replace("claims: 10", "claims: 25") });
    const plan = await planFrom(edited, fresh, { fileName: "config.yml", source: config.replace("claims: 10", "claims: [") });

    expect(carryOverFileNames(plan)).toEqual(["config.yml"]);
    const next = await applyCarryOver(fresh, plan);
    expect(rebasePendingCode(plan.pendingCode, next)).toMatchObject({
      session: { fileName: "config.yml" },
      source: "lang: de\nclaims: [\nprefix: '[K]'\n",
      overlapped: true
    });

    const otherLine = await openSession({ "config.yml": config.replace("lang: en", "lang: de") });
    const otherPlan = await planFrom(edited, otherLine, { fileName: "config.yml", source: config.replace("claims: 10", "claims: [") });
    expect(rebasePendingCode(otherPlan.pendingCode, otherLine)).toMatchObject({
      source: "lang: de\nclaims: [\nprefix: '[K]'\n",
      overlapped: false
    });

    const bothInserted = await openSession({ "config.yml": `b: 2\n${config}` });
    const insertPlan = await planFrom(edited, bothInserted, { fileName: "config.yml", source: `a: 1\n${config}` });
    expect(rebasePendingCode(insertPlan.pendingCode, bothInserted)).toMatchObject({
      source: `a: 1\nb: 2\n${config}`,
      overlapped: false
    });
  });

  it("skips removing level 1 when the new session has a higher schematic level", async () => {
    const arrow = "schematics/turrets/arrow";
    const options = {
      schematics: { [`${arrow}/1.schematic`]: Uint8Array.of(1) },
      schematicDirectories: [{ path: arrow, config: "Turrets/arrow.yml" }]
    };
    const files = { "Turrets/arrow.yml": "max-level: 2\n" };
    const edited = await openSession(files, options);
    edit(edited, "Turrets/arrow.yml", () => "max-level: 3\n");
    removeWorkspaceSchematic(edited, `${arrow}/1.schematic`);

    const fresh = await openSession(files, {
      ...options,
      schematics: { ...options.schematics, [`${arrow}/2.schematic`]: Uint8Array.of(2) }
    });
    const plan = await planFrom(edited, fresh);
    expect(plan.skipped).toEqual([`${arrow}/1.schematic`]);

    const next = await applyCarryOver(fresh, plan);
    expect(workspaceSchematicFiles(next).map((entry) => entry.path).sort()).toEqual([
      `${arrow}/1.schematic`,
      `${arrow}/2.schematic`
    ]);
    expect(sourceOf(next, "Turrets/arrow.yml")).toBe("max-level: 3\n");
  });

  it("skips adding a higher schematic level when the new session has no level 1", async () => {
    const arrow = "schematics/turrets/arrow";
    const options = {
      schematics: { [`${arrow}/1.schematic`]: Uint8Array.of(1) },
      schematicDirectories: [{ path: arrow, config: "Turrets/arrow.yml" }]
    };
    const files = { "Turrets/arrow.yml": "max-level: 2\n" };
    const edited = await openSession(files, options);
    edit(edited, "Turrets/arrow.yml", () => "max-level: 3\n");
    await addWorkspaceSchematic(edited, arrow, 2, new File([Uint8Array.of(2)], "2.schematic"));

    const fresh = await openSession(files, {
      schematics: {},
      schematicDirectories: [{ path: arrow, config: "Turrets/arrow.yml" }]
    });
    const plan = await planFrom(edited, fresh);
    expect(plan.skipped).toEqual([`${arrow}/2.schematic`]);

    const next = await applyCarryOver(fresh, plan);
    expect(workspaceSchematicFiles(next)).toEqual([]);
    expect(sourceOf(next, "Turrets/arrow.yml")).toBe("max-level: 3\n");
  });

  it("counts only numbered outpost pages when guarding the last page", async () => {
    const options = { outpostPageDirectories: [pages] };
    const files = {
      "config.yml": config,
      [`${pages}/1.yml`]: "title: 1\n",
      [`${pages}/2.yml`]: "title: 2\n",
      [`${pages}/notes.yml`]: "note: keep\n"
    };
    const edited = await openSession(files, options);
    edit(edited, "config.yml", (text) => text.replace("lang: en", "lang: de"));
    removeWorkspaceFile(edited, `${pages}/1.yml`);

    const fresh = await openSession({
      "config.yml": config,
      [`${pages}/1.yml`]: "title: 1\n",
      [`${pages}/notes.yml`]: "note: keep\n"
    }, options);
    const plan = await planFrom(edited, fresh);
    expect(plan.skipped).toEqual([`${pages}/1.yml`]);

    const next = await applyCarryOver(fresh, plan);
    expect(next.files.map((session) => session.fileName).sort()).toEqual([
      "config.yml",
      `${pages}/1.yml`,
      `${pages}/notes.yml`
    ]);
    expect(sourceOf(next, "config.yml")).toContain("lang: de");
  });

  it("rejects archives that are not editor backups", async () => {
    await expect(readUnsavedWork(zipSync({ "config.yml": strToU8("a: 1\n") }))).rejects.toThrow("not a backup");
  });
});
