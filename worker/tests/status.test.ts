import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchServerStatus } from "../server-directory/status/providers";
import { refreshStatusRows } from "../server-directory/status/refresh";
import { autoHideOfflineStatements, statusRefreshFailureStatements, statusSnapshotStatements } from "../server-directory/status/status-storage";
import { runD1Batch } from "../server-directory/core/d1";
import {
  adminApi,
  api,
  resetDatabase,
  scheduleServerDirectoryRefresh,
  seedOwnedServer,
  seedSubmitter,
  stubFetch,
  stubStatusProvider,
  testEnv
} from "../test-support/directory";

beforeEach(resetDatabase);
afterEach(() => vi.restoreAllMocks());

const offline = {
  online: false,
  playersOnline: null,
  playersMax: null,
  motdText: null,
  versionName: null,
  favicon: null,
  provider: "mcsrvstat.us"
};
const online = { ...offline, online: true, playersOnline: 12, playersMax: 50 };

describe("Server status refreshes", () => {
  it.each([
    ["mcsrvstat.us", 0],
    ["mcstatus.io", 1],
    ["minecraftpinger.com", 2],
    ["mcapi.us", 3]
  ])(
    "uses %s after the earlier status services fail",
    async (expectedProvider, successfulIndex) => {
      let requestIndex = 0;

      stubFetch(() => {
        const index = requestIndex++;

        if (index < successfulIndex) {
          return new Response(null, { status: 503 });
        }

        if (expectedProvider === "mcsrvstat.us") {
          return Response.json({ online: true, players: { online: 1, max: 20 } });
        }

        if (expectedProvider === "mcstatus.io") {
          return Response.json({
            online: true,
            players: { online: 2, max: 30 },
            version: { name_clean: "Paper" },
            motd: { clean: "Hello" }
          });
        }

        if (expectedProvider === "minecraftpinger.com") {
          return Response.json({
            server: { players: { online: 3, max: 40 }, version: "Paper", motd: "Hello" }
          });
        }

        return Response.json({
          status: "success",
          online: true,
          players: { now: 4, max: 50 },
          server: { name: "Paper" }
        });
      });
      const snapshot = await fetchServerStatus("play.example.com:25565");

      expect(snapshot.provider).toBe(expectedProvider);
      expect(snapshot.online).toBe(true);
    }
  );

  it("reports failure after every status service fails", async () => {
    let attempts = 0;

    stubFetch(() => {
      attempts += 1;

      return new Response(null, { status: 503 });
    });
    await expect(fetchServerStatus("play.example.com:25565")).rejects.toThrow("mcapi.us returned 503");
    expect(attempts).toBe(4);
  });

  it("does not hide servers during a directory refresh but allows scheduled checks to do so", async () => {
    const oldTimestamp = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

    await testEnv.DB.batch([
      testEnv.DB.prepare(
        `
        INSERT INTO servers (id, slug, name, description, normalized_host, port, social_links_json, status, approved_at, created_at, updated_at)
        VALUES ('status-policy', 'status-policy', 'Status Policy', 'A sufficiently long status policy description.', 'play.example.com', 25565, '[]', 'approved', ?, ?, ?)
      `
      ).bind(oldTimestamp, oldTimestamp, oldTimestamp),
      testEnv.DB.prepare(
        `
        INSERT INTO server_status (server_id, online, checked_at, provider, failure_count, offline_since, refresh_attempted_at)
        VALUES ('status-policy', 0, ?, 'seed', 20, ?, ?)
      `
      ).bind(oldTimestamp, oldTimestamp, oldTimestamp)
    ]);
    stubStatusProvider(() => Response.json({ online: false }));

    const localRead = await api("/api/servers");

    expect(localRead.status).toBe(200);
    expect(
      await testEnv.DB.prepare("SELECT status FROM servers WHERE id = 'status-policy'").first<{
        status: string;
      }>()
    ).toEqual({ status: "approved" });

    await testEnv.DB.prepare("UPDATE server_status SET refresh_attempted_at = ?, offline_since = ? WHERE server_id = 'status-policy'")
      .bind(oldTimestamp, oldTimestamp)
      .run();
    const ctx = createExecutionContext();

    scheduleServerDirectoryRefresh(testEnv, ctx, Date.now(), "*/5 * * * *");
    await waitOnExecutionContext(ctx);
    expect(
      await testEnv.DB.prepare("SELECT status FROM servers WHERE id = 'status-policy'").first<{
        status: string;
      }>()
    ).toEqual({ status: "hidden_offline" });
  });

  it("allows a manual check to hide an offline server without changing directory refreshes", async () => {
    await seedSubmitter("manual-status");
    await seedOwnedServer("manual-status");
    const oldTimestamp = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

    await testEnv.DB.prepare(
      `
      INSERT INTO server_status (server_id, online, checked_at, provider, failure_count, offline_since, refresh_attempted_at)
      VALUES ('server-manual-status', 0, ?, 'seed', 20, ?, ?)
    `
    )
      .bind(oldTimestamp, oldTimestamp, oldTimestamp)
      .run();
    stubStatusProvider(() => Response.json({ online: false }));

    const response = await adminApi("/api/admin/servers/server-manual-status/refresh-status", {
      notes: "Manual status check."
    });

    expect(response.status).toBe(200);
    expect(
      await testEnv.DB.prepare("SELECT status FROM servers WHERE id = 'server-manual-status'").first<{ status: string }>()
    ).toEqual({ status: "hidden_offline" });
  });

  it("counts each offline check and provider failure once across retries", async () => {
    await seedSubmitter("retry");
    await seedOwnedServer("retry");
    const id = "server-retry";
    const snapshot = statusSnapshotStatements(testEnv, id, offline, "2026-01-02T10:00:00.000Z");
    const failure = statusRefreshFailureStatements(testEnv, id, "2026-01-02T10:15:00.000Z", "Unavailable");

    await runD1Batch(testEnv, snapshot);
    await runD1Batch(testEnv, snapshot);
    await runD1Batch(testEnv, failure);
    await runD1Batch(testEnv, failure);

    expect(await testEnv.DB.prepare("SELECT failure_count FROM server_status WHERE server_id = ?")
      .bind(id).first("failure_count")).toBe(2);
  });

  it("ignores retries after a newer status check or provider failure", async () => {
    await seedSubmitter("retry-order");
    await seedOwnedServer("retry-order");
    const id = "server-retry-order";
    const checkedAt = "2026-01-02T10:00:00.050Z";
    const attemptedAt = "2026-01-02T10:01:00.050Z";
    const retry = statusSnapshotStatements(testEnv, id, offline, "2026-01-02T10:00:00.000Z");

    await runD1Batch(testEnv, retry);
    await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, checkedAt));
    await runD1Batch(testEnv, retry);
    await runD1Batch(testEnv, statusRefreshFailureStatements(testEnv, id, attemptedAt, "Newer failure"));
    await runD1Batch(testEnv, statusRefreshFailureStatements(testEnv, id, "2026-01-02T10:01:00.000Z", "Older failure"));

    expect(await testEnv.DB.prepare(
      "SELECT online, checked_at, failure_count, refresh_attempted_at, refresh_error FROM server_status WHERE server_id = ?"
    ).bind(id).first()).toEqual({
      online: 1,
      checked_at: checkedAt,
      failure_count: 1,
      refresh_attempted_at: attemptedAt,
      refresh_error: "Newer failure"
    });
  });

  it.each(["an address change", "a newer check", "a simultaneous check"])(
    "rejects a manual refresh without changing notes or history after %s",
    async (conflict) => {
      await seedSubmitter("manual");
      await seedOwnedServer("manual");
      const id = "server-manual";
      const start = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(start);
      const original = new Date(start - 1000).toISOString();
      const competing = new Date(conflict === "a newer check" ? start + 1 : start).toISOString();

      await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, original));
      await testEnv.DB.prepare(
        `
        INSERT INTO submissions (
          id, server_id, owner_account_id, contact, verification_method, verification_evidence,
          submitter_ip_hash, user_agent_hash, turnstile_result, moderation_notes, created_at
        )
        VALUES ('sub-manual', ?, 'account-manual', 'Testermanual', 'plugin_callback', 'proof', 'ip', 'ua', '{}', 'Original notes', ?)
      `
      ).bind(id, original).run();

      stubStatusProvider(async () => {
        if (conflict === "an address change") {
          await testEnv.DB.prepare("UPDATE servers SET normalized_host = 'moved.kingdomsx.com' WHERE id = ?").bind(id).run();
        } else {
          await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, competing));
          clock.mockReturnValue(start + 2);
        }

        return Response.json({ online: false });
      });

      const response = await adminApi(`/api/admin/servers/${id}/refresh-status`, { notes: "Stale notes" });

      expect(response.status).toBe(409);
      expect(await testEnv.DB.prepare("SELECT online, checked_at FROM server_status WHERE server_id = ?")
        .bind(id).first()).toEqual({ online: 1, checked_at: conflict === "an address change" ? original : competing });
      expect(await testEnv.DB.prepare("SELECT action FROM moderation_events WHERE server_id = ?").bind(id).first()).toBeNull();
      expect(await testEnv.DB.prepare("SELECT moderation_notes FROM submissions WHERE server_id = ?")
        .bind(id).first("moderation_notes")).toBe("Original notes");
    }
  );

  it("skips the hide and both Discord jobs if the server is back online", async () => {
    await seedSubmitter("hide-race");
    await seedOwnedServer("hide-race");
    const id = "server-hide-race";
    const now = new Date().toISOString();
    const cutoff = new Date(Date.now() - 14 * 86_400_000).toISOString();

    await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, now));
    await runD1Batch(testEnv, autoHideOfflineStatements(testEnv, id, cutoff, now));

    expect(await testEnv.DB.prepare("SELECT status FROM servers WHERE id = ?").bind(id).first("status")).toBe("approved");
    expect(await testEnv.DB.prepare("SELECT action FROM moderation_events WHERE server_id = ?").bind(id).first()).toBeNull();
    expect(await testEnv.DB.prepare("SELECT 1 FROM discord_embed_jobs WHERE server_id = ?").bind(id).first()).toBeNull();
    expect(await testEnv.DB.prepare("SELECT 1 FROM discord_review_notification_jobs WHERE server_id = ?").bind(id).first()).toBeNull();
  });

  it.each(["host", "port", "newer check"])("discards a stale status response (%s)", async (change) => {
    await seedSubmitter("delayed");
    await seedOwnedServer("delayed");
    const id = "server-delayed";
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);
    const original = new Date(start - 1000).toISOString();
    const newer = new Date(start + 1000).toISOString();
    const row = {
      id,
      normalized_host: change === "host" ? "old.kingdomsx.com" : "play-delayed.kingdomsx.com",
      port: change === "port" ? 25566 : 25565,
      checked_at: original,
      refresh_attempted_at: original
    };

    await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, original));
    stubStatusProvider(async () => {
      if (change === "newer check") {
        await runD1Batch(testEnv, statusSnapshotStatements(testEnv, id, online, newer));
      }

      clock.mockReturnValue(start + 2000);
      return Response.json({ online: false });
    });

    const logFailure = vi.fn();
    await refreshStatusRows(testEnv, [row], { failureEvent: "status.test_failed", logFailure });

    expect(logFailure).not.toHaveBeenCalled();
    expect(await testEnv.DB.prepare("SELECT online, checked_at, failure_count FROM server_status WHERE server_id = ?")
      .bind(id).first()).toEqual({ online: 1, checked_at: change === "newer check" ? newer : original, failure_count: 0 });
  });
});
