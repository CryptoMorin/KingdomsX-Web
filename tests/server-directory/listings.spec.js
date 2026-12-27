import { expect, test } from "@playwright/test";

test.describe("initial server directory toolbar", () => {
  test.use({ javaScriptEnabled: false });

  test("renders Search & Filters immediately without fallback filter controls", async ({ page }) => {
    await page.goto("/servers");
    await expect(page.locator("[data-server-filters-toggle]")).toBeVisible();
    await expect(page.locator("[data-server-sort-form], .servers-noscript-controls")).toHaveCount(0);
  });
});

test("language codes select exact matches and filter links retain the other choices @responsive", async ({ page }) => {
  await page.route("**/api/servers?*", (route) => route.fulfill({
    json: { items: [], totalPages: 1, counts: { all: 1, online: 0, offline: 1 } }
  }));
  // Only the production Worker maps clean URLs to the directory shell
  await page.route("**/servers/region/**", (route) =>
    route.continue({ url: new URL("/servers", route.request().url()).href })
  );
  await page.goto("/servers?q=Kingdoms");
  const trigger = page.locator("[data-server-filters-toggle]");
  await trigger.click();
  const modal = page.getByRole("dialog", { name: "Search and filters" });
  await expect(modal).toBeFocused();
  const query = modal.getByRole("searchbox", { name: "Search", exact: true });
  await expect(query).toHaveValue("Kingdoms");

  const language = modal.locator('[data-filter-picker="language"] > button');
  const search = modal.getByRole("searchbox", { name: "Search languages" });
  await language.click();
  await expect(search).toBeFocused();
  await search.fill("en");
  await search.press("Enter");
  await expect(language).toHaveText("English");
  await expect(language).toBeFocused();

  await modal.getByRole("button", { name: "Cancel" }).click();
  await trigger.click();
  await expect(language).toHaveText("All languages");
  await modal.locator('[data-filter-picker="region"] > button').click();
  await modal.getByRole("button", { name: "EU West" }).click();
  await language.click();
  await search.fill("Deutsch");
  await search.press("ArrowDown");
  await page.keyboard.press("Enter");
  await modal.getByRole("radio", { name: "Most players" }).check();
  await modal.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL("/servers/region/eu-west/language/de/sort/players?q=Kingdoms");
  await expect(page.getByRole("link", { name: "Remove language filter: German" }))
    .toHaveAttribute("href", "/servers/region/eu-west/sort/players?q=Kingdoms");
  await expect(page.locator('[data-server-filter="offline"]'))
    .toHaveAttribute("href", "/servers/offline/region/eu-west/language/de/sort/players?q=Kingdoms");
});

const openOwnerDashboard = async (page, hidden = false) => {
  const item = {
    id: "server-id",
    name: "Survival",
    host: "play.example.org",
    address: "play.example.org",
    port: 25565,
    description: "Build your kingdom with friends on our survival server.",
    regions: ["eu-west"],
    languages: ["en", "zh"],
    reviewStatus: hidden ? "hidden_offline" : "approved",
    canEditPublicDetails: !hidden,
    canRequestReview: hidden,
    reverificationRequired: hidden,
    updatedAt: new Date().toISOString(),
    status: { online: !hidden }
  };
  await page.route("https://challenges.cloudflare.com/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: "window.turnstile = { render() {}, reset() {} }"
  }));
  await page.route("**/api/servers/me", (route) => route.fulfill({
    json: { authenticated: true, user: { id: "owner", username: "Alex" }, item }
  }));
  await page.goto("/servers/submit");
};

test("editing details retains saved languages even when the picker is filtered", async ({ page }) => {
  const edits = [];
  await page.route("**/api/servers/me/details", (route) => {
    edits.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await openOwnerDashboard(page);
  const edit = page.getByRole("button", { name: "Edit Server Details" });
  const save = page.getByRole("button", { name: "Save Changes" });
  await edit.click();
  await save.click();
  await expect(edit).toBeVisible();
  expect(edits).toHaveLength(0);
  await edit.click();
  await page.locator("#server-languages").click();
  const search = page.getByRole("searchbox", { name: "Search languages" });
  await search.fill("de");
  await search.press("Enter");
  await expect(page.getByRole("checkbox", { name: /German/ })).toBeChecked();
  await save.click();
  await expect(edit).toBeVisible();
  expect(edits).toHaveLength(1);
  expect(edits[0].languages.sort()).toEqual(["de", "en", "zh"]);
});

test("hidden listings can restore the verified address or submit a new one for review", async ({ page }) => {
  const challenges = [];
  await page.route("**/api/servers/verification-challenges", (route) => {
    challenges.push(route.request().postDataJSON());
    return route.fulfill({
      json: { id: `proof-${challenges.length}`, status: "verified", expiresAt: new Date(Date.now() + 60000).toISOString() }
    });
  });
  await page.route("**/api/servers/me/{restore,resubmit}", (route) => route.fulfill({ json: {} }));
  await openOwnerDashboard(page, true);
  const restore = page.getByRole("button", { name: "Restore Listing" });
  const verify = page.getByRole("button", { name: "Start Verification" });
  const address = page.locator('[name="address"]');
  await restore.click();
  await expect(address).toHaveCount(0);
  await verify.click();
  const restored = page.waitForRequest("**/api/servers/me/restore");
  await restore.click();
  expect((await restored).postDataJSON()).toEqual({ verificationChallengeId: "proof-1", turnstileToken: "" });
  expect(challenges).toEqual([{ restoreListing: true }]);

  await page.getByRole("button", { name: "Update Details and Resubmit" }).click();
  await address.fill("new.example.org");
  await verify.click();
  const resubmitted = page.waitForRequest("**/api/servers/me/resubmit");
  await page.getByRole("button", { name: "Resubmit for Review" }).click();
  expect((await resubmitted).postDataJSON()).toMatchObject({ address: "new.example.org", verificationChallengeId: "proof-2" });
  expect(challenges[1]).toMatchObject({ address: "new.example.org" });
});

test("a homepage section link stays on its section when the server cards load late @responsive", async ({ page }) => {
  let releaseServers;
  let serversReleased;
  const holdServers = () => {
    serversReleased = new Promise((resolve) => {
      releaseServers = resolve;
    });
  };
  holdServers();
  await page.route("**/api/servers/recent?*", async (route) => {
    await serversReleased;
    await route.fulfill({
      json: {
        items: Array.from({ length: 4 }, (_, index) => ({
          publicId: index + 1,
          name: `Server ${index + 1}`,
          description: "A long description that makes the card taller than its skeleton. ".repeat(8),
          address: "play.example.com",
          regions: [],
          languages: [],
          socialLinks: [],
          status: { online: false }
        }))
      }
    });
  });
  await page.goto("/#comparison");
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");

  const section = page.locator("#comparison");
  const servers = page.locator("#servers");
  const sectionOffset = () => section.evaluate((element) =>
    Math.abs(element.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(element).scrollMarginTop))
  );
  await expect.poll(sectionOffset).toBeLessThan(2);
  const skeletonHeight = (await servers.boundingBox()).height;

  releaseServers();
  await expect(page.locator("html")).toHaveAttribute("data-layout-settled");
  expect((await servers.boundingBox()).height).toBeGreaterThan(skeletonHeight + 100);
  expect(await sectionOffset()).toBeLessThan(2);
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");

  const settledScroll = await page.evaluate(() => window.scrollY);
  holdServers();
  await page.reload();
  await expect(page.locator(".server-card-skeleton")).toHaveCount(4);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(settledScroll, -1);

  releaseServers();
  await expect(page.locator("html")).toHaveAttribute("data-layout-settled");
  expect(await sectionOffset()).toBeLessThan(2);
});
