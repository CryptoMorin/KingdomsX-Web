import { expect, test } from "@playwright/test";
import {
  acknowledgeExperimentalEditor,
  capturePageErrors,
  openEditorNavigation,
  openEditorWorkspace,
  openWorkspaceFile,
  switchEditorMode
} from "./editor-test-support.js";

const resourcePoints = [
  "custom: {}",
  "custom-items:",
  "  sample:",
  "    name: Sample",
  "    material: STONE",
  "    resource-points: 1",
  ""
].join("\n");

test("Customized compares the open file with plugin defaults independently of Changed @responsive", async ({ page }) => {
  const claims = [
    "distance: 5",
    "connection-radius: 0.0",
    "disabled-worlds:",
    "  - 'world_nether'",
    "  - world_the_end",
    "unknown-setting: true",
    "biomes:",
    "  default:",
    "    cost-factor:",
    "      BADLANDS: 100",
    ""
  ].join("\n");
  await openEditorWorkspace(page, [
    { name: "claims.yml", mimeType: "text/yaml", buffer: Buffer.from(claims) },
    { name: "custom-settings.yml", mimeType: "text/yaml", buffer: Buffer.from("custom-key: 1\n") }
  ]);

  const menu = page.getByRole("button", { name: "More view actions" });
  const customized = page.getByRole("button", { name: /^Customized settings/ });
  const distance = page.locator(`[data-option-path='["distance"]']`);
  await menu.click();
  await customized.click();
  await expect(page.locator("[data-editor-section-key]")).toHaveCount(1);
  await expect(page.locator(".editor-setting")).toHaveCount(1);
  await expect(distance.locator("input")).toHaveValue("5");
  await expect(distance.locator(".editor-setting-default")).toContainText("Default: 0");
  await expect(page.locator("[data-change-status]")).toHaveText("No changes yet");

  await distance.getByRole("button", { name: /More actions/ }).click();
  await distance.getByRole("button", { name: /Reset to default value/ }).click();
  await expect(page.locator("[data-current-section]")).toHaveText("No customized settings");
  await page.getByRole("button", { name: "Undo last edit" }).click();
  await expect(distance.locator("input")).toHaveValue("5");
  await page.getByRole("button", { name: "Redo last edit" }).click();
  await menu.click();
  await expect(customized).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Changed settings/ }).click();
  await expect(distance.locator("input")).toHaveValue("0");

  await openWorkspaceFile(page, "custom-settings.yml");
  await menu.click();
  await expect(customized).toBeHidden();
});

test("Customized finds a commented list and preserves the following setting on reset", async ({ page }) => {
  const claims = "disabled-worlds:\n  - creative # custom\n# Keep this\nunknown-setting: true\n";
  await openEditorWorkspace(page, [
    { name: "claims.yml", mimeType: "text/yaml", buffer: Buffer.from(claims) }
  ]);
  await page.getByRole("button", { name: "More view actions" }).click();
  await page.getByRole("button", { name: /^Customized settings/ }).click();
  const worlds = page.locator(`[data-option-path='["disabled-worlds"]']`);
  await expect(worlds).toBeVisible();
  await worlds.getByRole("button", { name: /More actions/ }).click();
  await page.getByRole("button", { name: /Reset to default value/ }).click();
  await expect(page.locator("[data-current-section]")).toHaveText("No customized settings");
  await switchEditorMode(page, "source");
  await expect(page.locator(".cm-line")).toHaveText([
    "disabled-worlds: [ world_nether, world_the_end ]", "# Keep this", "unknown-setting: true", ""
  ]);
});

test("Customized shows messages that switched between text and a group of effects", async ({ page }) => {
  const messages = [
    "tags:",
    "  tagged: Hi",
    "  others:",
    "    message: Hello",
    "    sound: ENTITY_EXPERIENCE_ORB_PICKUP",
    ""
  ].join("\n");
  await openEditorWorkspace(page, { name: "en.yml", mimeType: "text/yaml", buffer: Buffer.from(messages) });
  await page.getByRole("button", { name: "More view actions" }).click();
  await page.getByRole("button", { name: /^Customized settings/ }).click();
  await expect(page.locator(`.editor-setting[data-option-path='["tags","tagged"]']`)).toBeVisible();
  await expect(page.locator(`.editor-setting[data-option-path='["tags","others","message"]']`)).toBeVisible();
  await expect(page.locator(`.editor-setting[data-option-path='["tags","others","sound"]']`)).toBeVisible();
});

test("Visual history follows the open file and shares keyboard edits @responsive", async ({ page }) => {
  await openEditorWorkspace(page, [
    { name: "claims.yml", mimeType: "text/yaml", buffer: Buffer.from("distance: 1\n") },
    { name: "turrets.yml", mimeType: "text/yaml", buffer: Buffer.from("effects: {}\n") }
  ]);

  const undo = page.getByRole("button", { name: "Undo last edit" });
  const redo = page.getByRole("button", { name: "Redo last edit" });
  const distance = page.locator(`[data-option-path='["distance"]'] input`);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await distance.fill("3");
  await distance.press("Enter");
  await undo.click();
  await expect(distance).toHaveValue("1");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeFocused();

  await openWorkspaceFile(page, "turrets.yml");
  await expect(redo).toBeDisabled();
  await openWorkspaceFile(page, "claims.yml");
  await redo.click();
  await expect(distance).toHaveValue("3");
  await expect(redo).toBeDisabled();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(distance).toHaveValue("1");
  await expect(redo).toBeEnabled();
  await distance.fill("4");
  await distance.press("Enter");
  await expect(redo).toBeDisabled();
  await expect(undo).toBeEnabled();

  // Activate Undo without moving focus out of the input first
  await distance.fill("5");
  await undo.evaluate((button) => button.click());
  await expect(distance).toHaveValue("4");
  await undo.focus();
  await page.keyboard.down("Enter");
  await expect(redo).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(distance).toHaveValue("1");
});

test("navigation works as an accessible drawer and desktop sidebar", async ({ page }) => {
  const pageErrors = capturePageErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditorWorkspace(page, [
    {
      name: "resource-points.yml",
      mimeType: "text/yaml",
      buffer: Buffer.from(resourcePoints)
    },
    {
      name: "turrets.yml",
      mimeType: "text/yaml",
      buffer: Buffer.from("effects: {}\n")
    }
  ]);

  const toggle = page.locator("[data-toggle-editor-navigation]");
  const navigation = page.locator("[data-editor-navigation]");
  const tabs = page.locator("[data-editor-navigation-tabs]");
  const filesTab = page.locator('[data-editor-navigation-tab="files"]');
  const sectionsTab = page.locator('[data-editor-navigation-tab="sections"]');
  const filesPanel = page.locator("[data-workspace-files-panel]");
  const sectionsPanel = page.locator("[data-editor-sidebar]");

  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(navigation).toHaveAttribute("inert", "");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(navigation).toHaveAttribute("role", "dialog");
  await expect(navigation).toHaveAttribute("aria-modal", "true");
  await expect(navigation).toBeInViewport();
  await expect(page.locator("[data-close-editor-navigation]")).toBeFocused();

  await expect(tabs).toHaveAttribute("role", "tablist");
  await expect(sectionsTab).toHaveAttribute("aria-selected", "true");
  await expect(sectionsTab).toHaveAttribute("tabindex", "0");
  await expect(filesTab).toHaveAttribute("aria-selected", "false");
  await expect(filesTab).toHaveAttribute("tabindex", "-1");
  await expect(sectionsPanel).toHaveAttribute("role", "tabpanel");
  await expect(sectionsPanel).toHaveAttribute("aria-labelledby", "editor-navigation-sections-tab");
  await expect(sectionsPanel).toBeVisible();
  await expect(filesPanel).toBeHidden();

  await sectionsTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(filesTab).toBeFocused();
  await expect(filesTab).toHaveAttribute("aria-selected", "true");
  await expect(filesPanel).toBeVisible();
  await expect(sectionsPanel).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(sectionsTab).toBeFocused();
  await expect(sectionsTab).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(navigation).toHaveAttribute("inert", "");
  await expect(toggle).toBeFocused();

  await openEditorNavigation(page, { panel: "files" });
  await page.locator('[data-workspace-file="turrets.yml"]').click();
  await expect(page.locator("[data-current-file]")).toHaveText("turrets.yml");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(navigation).toHaveAttribute("inert", "");
  await expect(page.locator("[data-current-section]")).toHaveText("General");
  await expect(page.locator("[data-current-section]")).toBeFocused();

  await openEditorNavigation(page);
  await expect(sectionsPanel).toBeVisible();

  await page.locator("[data-editor-section-key]").filter({ hasText: /^Effects\d*$/ }).click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("[data-current-section]")).toHaveText("Effects");
  await expect(page.locator("[data-current-section]")).toBeFocused();

  await openWorkspaceFile(page, "resource-points.yml");
  await openWorkspaceFile(page, "turrets.yml");
  await expect(page.locator("[data-current-section]")).toHaveText("General");

  await switchEditorMode(page, "source");
  await expect(page.locator("[data-source-workspace]")).toBeVisible();
  await openWorkspaceFile(page, "resource-points.yml");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".cm-content")).toBeFocused();
  await openEditorNavigation(page);
  await expect(navigation).toHaveAttribute("aria-modal", "true");
  await expect(tabs).toBeHidden();
  await expect(filesPanel).toBeVisible();
  await expect(sectionsPanel).toBeHidden();
  await page.keyboard.press("Escape");

  await switchEditorMode(page, "visual");
  await expect(page.locator("[data-visual-workspace]")).toBeVisible();
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(toggle).toBeHidden();
  await expect(navigation).toHaveAttribute("role", "navigation");
  await expect(navigation).toHaveAttribute("aria-hidden", "false");
  await expect(navigation).not.toHaveAttribute("inert", "");
  await expect(tabs).toBeHidden();
  await expect(filesPanel).toBeVisible();
  await expect(sectionsPanel).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("mobile sidebar controls remain usable for a single file and relocate on desktop", async ({ page }, testInfo) => {
  const pageErrors = capturePageErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditorWorkspace(page, [{
    name: "resource-points.yml",
    mimeType: "text/yaml",
    buffer: Buffer.from(resourcePoints)
  }]);

  const visualMode = page.locator('[data-editor-mode="visual"]');
  const sourceMode = page.locator('[data-editor-mode="source"]');
  const toggle = page.locator("[data-toggle-editor-navigation]");
  const navigation = page.locator("[data-editor-navigation]");
  const sidebarControls = page.locator("[data-editor-sidebar-controls]");
  const settingsButton = page.locator("[data-open-editor-settings]");
  const settingsDialog = page.locator("[data-editor-settings-dialog]");

  await expect(sidebarControls.locator("[data-editor-controls]")).toHaveCount(1);
  await expect(page.locator("[data-editor-header-controls] [data-editor-controls]")).toHaveCount(0);
  await openEditorNavigation(page);
  await expect(visualMode).toHaveText("Visual");
  await expect(sourceMode).toHaveText("Code");
  await page.screenshot({ path: testInfo.outputPath("mobile-sidebar-controls.png"), animations: "disabled" });

  await settingsButton.focus();
  await page.keyboard.press("Enter");
  await expect(settingsDialog).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(settingsDialog.locator('[name="editor-input-font"]:checked')).toBeFocused();
  await settingsDialog.getByRole("button", { name: "Save settings" }).focus();
  await page.keyboard.press("Tab");
  await expect.poll(() => navigation.evaluate((drawer) => drawer.contains(document.activeElement))).toBe(false);
  // Native dialogs can visit browser chrome before wrapping to the first control
  await page.keyboard.press("Tab");
  await expect.poll(() => settingsDialog.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(settingsDialog).toBeHidden();
  await expect(settingsButton).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-close-editor-navigation]")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(settingsButton).toBeFocused();

  await sourceMode.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-source-workspace]")).toBeVisible();
  await expect(page.locator(".cm-content")).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeVisible();
  await page.evaluate(async () => {
    document.querySelector("[data-toggle-editor-navigation]").click();
    document.querySelector('[data-editor-mode="visual"]').focus();
    await new Promise(requestAnimationFrame);
  });
  await expect(visualMode).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-visual-workspace]")).toBeVisible();
  await expect(page.locator("[data-current-section]")).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await page.setViewportSize({ width: 997, height: 844 });
  await expect(page.locator("[data-editor-header-controls] [data-editor-controls]")).toHaveCount(1);
  await expect(sidebarControls.locator("[data-editor-controls]")).toHaveCount(0);
  await expect(toggle).toBeHidden();
  await expect(settingsButton).toBeVisible();
  await sourceMode.click();
  await expect(page.locator(".cm-content")).toBeFocused();

  await page.setViewportSize({ width: 996, height: 844 });
  await expect(sidebarControls.locator("[data-editor-controls]")).toHaveCount(1);
  await expect(toggle).toBeVisible();
  await openEditorNavigation(page);
  await expect(navigation).toHaveAttribute("role", "dialog");
  await visualMode.click();
  await expect(page.locator("[data-current-section]")).toBeFocused();
  await expect(page.locator("[data-editor-controls]")).toHaveCount(1);
  expect(pageErrors).toEqual([]);
});

test("mobile sidebar footer stays visible while files scroll", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto("/editor");
  await page.locator("[data-example]").click();
  await acknowledgeExperimentalEditor(page);
  await expect(page.locator("[data-editor-workspace]")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile-toolbar.png"), animations: "disabled" });
  await openEditorNavigation(page, { panel: "files" });

  const footer = page.locator("[data-editor-sidebar-controls]");
  const files = page.locator("[data-workspace-files]");
  const before = await footer.boundingBox();
  expect(before.y + before.height).toBeLessThanOrEqual(480);
  expect(before.y + before.height).toBeGreaterThanOrEqual(478);
  await expect.poll(() => files.evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true);
  await files.locator("[data-workspace-file]").last().scrollIntoViewIfNeeded();
  await expect.poll(() => files.evaluate((list) => list.scrollTop)).toBeGreaterThan(0);
  const after = await footer.boundingBox();
  expect(after.y).toBeCloseTo(before.y, 1);
  expect(after.height).toBeCloseTo(before.height, 1);
  await expect(footer.locator('[data-editor-mode="visual"]')).toBeInViewport();
  await expect(footer.locator('[data-editor-mode="source"]')).toBeInViewport();
  await expect(footer.locator("[data-open-editor-settings]")).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("mobile-sidebar-scrolled.png"), animations: "disabled" });
});

test.describe("editor touch scrolling", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 724 } });

  test("keeps the navbar visible during touch scrolling", async ({ page, context }) => {
    await page.goto("/editor");
    await page.locator("[data-example]").click();
    await acknowledgeExperimentalEditor(page);
    await expect(page.locator("[data-editor-workspace]")).toBeVisible();

    // Model Safari keeping vh at the larger viewport height while browser controls reduce dvh
    await page.addStyleTag({ content: ".min-vh-100 { min-height: 844px !important; }" });
    const shell = page.locator("[data-editor-shell]");
    const header = page.locator(".editor-header");
    const content = page.locator("[data-editor-scroll]");
    await expect.poll(() => shell.evaluate((element) => element.getBoundingClientRect().height)).toBe(724);
    await expect.poll(() => header.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);

    const cdp = await context.newCDPSession(page);
    const swipe = async (startY, endY) => {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: 195, y: startY }]
      });

      for (let step = 1; step <= 12; step++) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: 195, y: startY + (endY - startY) * step / 12 }]
        });
        await page.waitForTimeout(25);
      }

      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };

    await swipe(75, 5);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await header.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);
    expect(await content.evaluate((element) => element.scrollTop)).toBe(0);

    await swipe(550, 250);
    await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await header.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);

    await cdp.detach();
  });
});
