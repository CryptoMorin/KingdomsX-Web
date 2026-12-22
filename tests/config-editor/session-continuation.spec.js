import { expect, test } from "@playwright/test";
import {
  acknowledgeExperimentalEditor,
  capturePageErrors,
  openWorkspaceFile,
  switchEditorMode
} from "./editor-test-support.js";
import { editCode, linkSeed, mockRemoteWorkspace, persistedDrafts } from "./remote-workspace-support.js";

const HOUR = 60 * 60 * 1_000;
const now = Date.UTC(2026, 11, 18, 12);
const configs = {
  "config.yml": "lang: en\nprefix: '[K]'\nworld-guard: true\n",
  "claims.yml": "max-claims: 10\nclaim-buffer: 1\nclaim-distance: 2\n"
};
const edits = {
  "config.yml": "lang: de\nprefix: '[K]'\nworld-guard: true\n",
  "claims.yml": "max-claims: 40\nclaim-buffer: 1\nclaim-distance: 2\n"
};
const nextSeed = linkSeed(32);

async function openSession(page, link) {
  await page.goto(link);
  await acknowledgeExperimentalEditor(page);
}

async function editConfigs(page, sources) {
  await expect(page.locator("[data-editor-workspace]")).toBeVisible();

  for (const [path, source] of Object.entries(sources)) {
    await openWorkspaceFile(page, path);
    await editCode(page, source);
    await switchEditorMode(page, "visual");
  }
}

async function leaveUnsavedWork(context, page, { files = configs, sources = edits } = {}) {
  await page.clock.setFixedTime(now);
  const session = await mockRemoteWorkspace(context, { now, files });
  await openSession(page, session.link);
  await editConfigs(page, sources);
  await page.clock.setFixedTime(now + HOUR);
  await expect(page.locator("[data-session-ended-dialog]")).toBeVisible();
  await expect.poll(async () => (await persistedDrafts(page)).length).toBe(1);
  return session;
}

async function openTab(context, time) {
  const page = await context.newPage();
  await page.clock.setFixedTime(time);
  return page;
}

async function expectCode(page, path, source) {
  await openWorkspaceFile(page, path);
  await switchEditorMode(page, "source");
  await expect(page.locator("[data-source-editor] .cm-content .cm-line")).toHaveText([...source.trimEnd().split("\n"), ""]);
  await switchEditorMode(page, "visual");
}

test("a new link picks up unsaved work and asks only about settings changed on both sides", async ({ context, page }) => {
  const first = await leaveUnsavedWork(context, page);
  const second = await mockRemoteWorkspace(context, {
    seed: nextSeed,
    now: now + HOUR,
    files: {
      "config.yml": "lang: en\nprefix: '[K]'\nworld-guard: false\n",
      "claims.yml": "max-claims: 25\nclaim-buffer: 1\nclaim-distance: 2\n"
    }
  });
  const next = await openTab(context, now + HOUR);
  const pageErrors = [capturePageErrors(page), capturePageErrors(next)];
  await openSession(next, second.link);

  const offer = next.getByRole("dialog", { name: "Bring over your unsaved changes?" });
  await expect(offer).toContainText(/claims\.yml.*config\.yml/);
  await offer.getByRole("button", { name: "Bring them over" }).click();

  const conflicts = next.getByRole("dialog", { name: "Which version do you want to keep?" });
  const proceed = conflicts.getByRole("button", { name: "Continue" });
  await expect(conflicts.getByRole("group")).toHaveCount(1);
  await expect(conflicts.getByRole("group")).toHaveAccessibleName(/claims\.yml.*max/i);
  await expect(conflicts.locator("[data-carry-over-bulk]")).toBeHidden();
  await expect(proceed).toBeDisabled();

  await conflicts.getByRole("button", { name: "Back" }).click();
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Bring them over" }).click();
  await conflicts.getByRole("radio", { name: /Your change/ }).check();
  await next.setViewportSize({ width: 390, height: 844 });
  await expect(proceed).toBeInViewport();
  await next.setViewportSize({ width: 1280, height: 720 });
  await proceed.click();

  await expect(next.locator("[data-change-status]")).toHaveText("2 changes in 2 files ready to save");
  await expectCode(next, "config.yml", "lang: de\nprefix: '[K]'\nworld-guard: false\n");
  await expectCode(next, "claims.yml", edits["claims.yml"]);
  await expect(next.locator("[data-editor-primary-action]")).toBeEnabled();

  await expect(page.getByRole("dialog", { name: "Your changes moved to another tab" })).toBeVisible();
  await expect(page.locator("[data-session-ended-copy]")).toBeHidden();
  await expect.poll(async () => (await persistedDrafts(next)).length).toBe(1);

  expect([...first.mutations, ...second.mutations]).toEqual([]);
  expect(pageErrors.flat()).toEqual([]);
});

test("conflicting messages preview with the colors of their own side and keep their source", async ({ context, page }) => {
  const config = (brand, none, empty) => `placeholders:\n  variables:\n    brand: '${brand}'\nnone: '${none}'\nempty: ${empty}\n`;
  await leaveUnsavedWork(context, page, {
    files: { "config.yml": config("&6", "&4None", "~") },
    sources: { "config.yml": config("&b", "{$brand}Mine", "null") }
  });
  const second = await mockRemoteWorkspace(context, {
    seed: nextSeed,
    now: now + HOUR,
    files: { "config.yml": config("&6", "{$brand}Theirs", "'null'") }
  });
  const next = await openTab(context, now + HOUR);
  await openSession(next, second.link);
  await next.locator("[data-editor-confirmation-confirm]").click();

  const setting = (name) => next.locator("[data-carry-over-dialog]").getByRole("group", { name: `config.yml → ${name}`, exact: true });
  const previews = setting("None").locator(".editor-message-preview");
  await expect(previews.getByText("Mine")).toHaveCSS("color", "rgb(85, 255, 255)");
  await expect(previews.getByText("Theirs")).toHaveCSS("color", "rgb(255, 170, 0)");
  await expect(setting("None").locator("code")).toHaveText(["{$brand}Mine", "{$brand}Theirs"]);
  // Both read as null and only differ in their source
  await expect(setting("Empty").locator("code")).toHaveText(["empty: null", "empty: 'null'"]);
});

test("unsaved work survives closing the tab and is gone once it was discarded", async ({ context, page }) => {
  await leaveUnsavedWork(context, page);
  await page.close({ runBeforeUnload: false });
  const second = await mockRemoteWorkspace(context, { seed: nextSeed, now: now + 3 * HOUR, files: configs });
  const next = await openTab(context, now + 3 * HOUR);

  await next.goto("/editor");
  await expect(next.locator(".toast-body").filter({ hasText: "/k admin editor" })).toBeVisible();
  await next.goto("about:blank");
  await openSession(next, second.link);
  const offer = next.getByRole("dialog", { name: "Bring over your unsaved changes?" });
  await offer.getByRole("button", { name: "Discard changes" }).click();
  await expect(next.locator("[data-change-status]")).toHaveText("No changes yet");
  await expect.poll(async () => (await persistedDrafts(next)).length).toBe(0);
});

test("opening the editor without a link deletes unsaved work past its retention time", async ({ context, page }) => {
  await leaveUnsavedWork(context, page);
  await page.close({ runBeforeUnload: false });
  const next = await openTab(context, now + 5 * HOUR + 60_000);

  await next.goto("/editor");
  await expect.poll(async () => (await persistedDrafts(next)).length).toBe(0);
});

test("keeps unsaved work for its own server when an unrelated link is opened", async ({ context, page }) => {
  await leaveUnsavedWork(context, page);
  const unrelated = await mockRemoteWorkspace(context, {
    seed: nextSeed,
    now: now + HOUR,
    files: { "config.yml": "lang: fr\nprefix: '[X]'\nworld-guard: false\n", "claims.yml": "max-claims: 1\nclaim-buffer: 9\nclaim-distance: 9\n" }
  });
  const next = await openTab(context, now + HOUR);
  await openSession(next, unrelated.link);

  const offer = next.getByRole("dialog", { name: "Bring over your unsaved changes?" });
  await offer.getByRole("button", { name: "Keep for later" }).click();
  await expect(next.locator("[data-change-status]")).toHaveText("No changes yet");
  expect(await persistedDrafts(next)).toHaveLength(1);

  await next.reload();
  await acknowledgeExperimentalEditor(next);
  await expect(next.locator("[data-editor-workspace]")).toBeVisible();
  await expect(offer).toBeHidden();
});

test("a server that already has the same values does not use up unsaved work", async ({ context, page }) => {
  await leaveUnsavedWork(context, page);
  const lookalike = await mockRemoteWorkspace(context, { seed: nextSeed, now: now + HOUR, files: edits });
  const next = await openTab(context, now + HOUR);
  await openSession(next, lookalike.link);
  await expect(next.locator("[data-change-status]")).toHaveText("No changes yet");
  expect(await persistedDrafts(next)).toHaveLength(1);
});

for (const way of ["the dialog", "the address bar"]) {
  test(`a new link opened through ${way} of the ended tab continues there without asking again`, async ({ context, page }) => {
    const first = await leaveUnsavedWork(context, page);
    const second = await mockRemoteWorkspace(context, { seed: nextSeed, now: now + HOUR, files: configs });
    const pageErrors = capturePageErrors(page);
    const dialog = page.locator("[data-session-ended-dialog]");

    if (way === "the dialog") {
      const input = dialog.getByRole("textbox", { name: "New editor link" });
      await dialog.locator("summary").click();
      await input.fill(`https://editor.kingdomsx.com/${first.link.slice(first.link.indexOf("#"))}`);
      await input.press("Enter");
      await expect(dialog.getByRole("alert")).toBeVisible();
      await input.fill(`https://editor.kingdomsx.com/${second.link.slice(second.link.indexOf("#"))}`);
      await input.press("Enter");
    } else {
      await dialog.getByRole("button", { name: "Keep browsing" }).click();
      await page.evaluate((hash) => {
        window.location.hash = hash;
      }, second.link.slice(second.link.indexOf("#")));
    }

    await acknowledgeExperimentalEditor(page);
    await expect(page.locator("[data-change-status]")).toHaveText("2 changes in 2 files ready to save");
    await expect(page).toHaveURL(/\/editor$/);
    await expectCode(page, "config.yml", edits["config.yml"]);
    expect([...first.mutations, ...second.mutations]).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
}

test("loading a newer save merges the work of that tab and not newer work of another one", async ({ context, page }) => {
  await page.clock.setFixedTime(now);
  const session = await mockRemoteWorkspace(context, {
    now,
    files: configs,
    result: { ...configs, "claims.yml": "max-claims: 10\nclaim-buffer: 1\nclaim-distance: 6\n" }
  });
  await openSession(page, session.link);
  await editConfigs(page, { "claims.yml": edits["claims.yml"] });
  await expect.poll(async () => (await persistedDrafts(page)).length).toBe(1);

  const other = await openTab(context, now + 60_000);
  await openSession(other, session.link);
  const restore = other.getByRole("button", { name: "Restore draft" });
  await expect(restore).toBeVisible();

  // Accepting the older copy must not delete what this tab saved in the meantime
  await page.clock.setFixedTime(now + 30_000);
  await page.bringToFront();
  await editConfigs(page, { "claims.yml": edits["claims.yml"].replace("40", "41") });
  await expect.poll(async () => (await persistedDrafts(page)).map((record) => record.updatedAt)).toEqual([now + 30_000]);
  await other.bringToFront();
  await restore.click();
  await editConfigs(other, { "config.yml": edits["config.yml"] });
  await expect.poll(async () => (await persistedDrafts(page)).length).toBe(2);

  await page.bringToFront();
  session.notify({ resultRevision: 1, state: "applied" });
  const action = page.locator("[data-editor-primary-action]");
  await expect(action).toHaveAccessibleName("Load newer save");
  await action.click();
  await acknowledgeExperimentalEditor(page);
  await expect(page.locator("[data-change-status]")).toHaveText("1 change in 1 file ready to save");
  await expectCode(page, "claims.yml", "max-claims: 41\nclaim-buffer: 1\nclaim-distance: 6\n");
});

test("restores a downloaded backup into the open session", async ({ context, page }, testInfo) => {
  await leaveUnsavedWork(context, page);
  await page.getByRole("button", { name: "Keep browsing" }).click();
  await page.locator("[data-editor-save-menu-toggle]").click();
  await expect(page.locator("[data-restore-backup]")).toBeHidden();
  const download = page.waitForEvent("download");
  await page.locator(".dropdown-menu [data-download-recovery]").click();
  const backupPath = testInfo.outputPath("backup.zip");
  await (await download).saveAs(backupPath);

  const second = await mockRemoteWorkspace(context, {
    seed: nextSeed,
    now: now + HOUR,
    files: { ...configs, "claims.yml": "max-claims: 10\nclaim-buffer: 1\nclaim-distance: 4\n" }
  });
  const next = await openTab(context, now + HOUR);
  const pageErrors = capturePageErrors(next);
  await openSession(next, second.link);
  await next.getByRole("button", { name: "Discard changes" }).click();
  await expect(next.locator("[data-editor-workspace]")).toBeVisible();
  await next.locator("[data-editor-save-menu-toggle]").click();
  const chooser = next.waitForEvent("filechooser");
  await next.locator("[data-restore-backup]").click();
  await (await chooser).setFiles(backupPath);

  await expect(next.locator("[data-change-status]")).toHaveText("2 changes in 2 files ready to save");
  await expect(next.locator("[data-editor-session-time]:visible")).not.toBeEmpty();
  await expectCode(next, "claims.yml", "max-claims: 40\nclaim-buffer: 1\nclaim-distance: 4\n");
  expect(second.mutations).toEqual([]);
  expect(pageErrors).toEqual([]);
});
