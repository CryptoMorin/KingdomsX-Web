import { beforeEach, describe, expect, it } from "vitest";
import {
  testEnv,
  resetDatabase,
  seedSubmitter,
  api,
  jsonApi,
  createChallenge,
  requestChallenge,
  verifyPlugin,
  stubSubmissionServices,
  seedOwnedServer,
  updatePublicDetails
} from "../test-support/directory";

beforeEach(resetDatabase);

describe("Offline listing restoration", () => {
  const restorePath = "/api/servers/me/restore";
  const priorApproval = "2026-01-01T00:00:00.000Z";
  const originalDescription = "A previously approved description with an old link. https://kingdomsx.com";

  async function seedHiddenListing(suffix: string) {
    const account = `offline-restore-${suffix}`;
    const serverId = `server-${account}`;
    const cookie = await seedSubmitter(account);
    await seedOwnedServer(account);
    await testEnv.DB.batch([
      testEnv.DB.prepare("UPDATE servers SET status = 'hidden_offline', description = ? WHERE id = ?")
        .bind(originalDescription, serverId),
      testEnv.DB.prepare("INSERT INTO server_status (server_id, online, failure_count, offline_since) VALUES (?, 0, 20, ?)")
        .bind(serverId, priorApproval)
    ]);

    return { serverId, cookie, address: `play-${account}.kingdomsx.com` };
  }

  async function verifyForRestore(cookie: string, address: string) {
    const challenge = await jsonApi("/api/servers/verification-challenges", "POST", {
      restoreListing: true,
      address: "other.kingdomsx.com"
    }, { cookie });
    expect(challenge.status).toBe(201);
    const proof = await challenge.json<{ id: string; code: string; address: string }>();
    expect(proof.address).toBe(address);
    expect((await verifyPlugin(proof.code)).status).toBe(200);

    return { verificationChallengeId: proof.id, turnstileToken: "test-token" };
  }

  it("restores the saved listing with fresh proof and resets its offline status", async () => {
    const { serverId, cookie, address } = await seedHiddenListing("success");
    const payload = await verifyForRestore(cookie, address);
    stubSubmissionServices();

    const response = await jsonApi(restorePath, "POST", { ...payload, address: "other.kingdomsx.com", description: "Changed" }, { cookie });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, status: "approved" });
    expect(await testEnv.DB.prepare("SELECT status, normalized_host, description, approved_at FROM servers WHERE id = ?")
      .bind(serverId).first()).toEqual({
      status: "approved", normalized_host: address, description: originalDescription, approved_at: priorApproval
    });
    expect(await testEnv.DB.prepare("SELECT online, failure_count, offline_since FROM server_status WHERE server_id = ?")
      .bind(serverId).first()).toEqual({ online: 1, failure_count: 0, offline_since: null });
    expect(await testEnv.DB.prepare("SELECT status FROM server_verification_challenges WHERE id = ?")
      .bind(payload.verificationChallengeId).first()).toEqual({ status: "consumed" });
    expect(await testEnv.DB.prepare("SELECT action FROM moderation_events WHERE server_id = ?")
      .bind(serverId).first()).toEqual({ action: "restored" });
    expect(await testEnv.DB.prepare("SELECT desired_action FROM discord_embed_jobs WHERE server_id = ?")
      .bind(serverId).first()).toEqual({ desired_action: "upsert" });
    expect((await jsonApi(restorePath, "POST", payload, { cookie })).status).toBe(409);
  });

  it("leaves the listing hidden and the fresh proof reusable if the status is offline or unavailable", async () => {
    const { serverId, cookie, address } = await seedHiddenListing("unavailable");
    const oldProof = await verifyForRestore(cookie, address);
    // Keep the stale proof at the cutoff even when the test clock doesn't advance
    const cutoff = new Date(Date.now() - 1000).toISOString();
    await testEnv.DB.batch([
      testEnv.DB.prepare("UPDATE server_verification_challenges SET verified_at = ? WHERE id = ?")
        .bind(cutoff, oldProof.verificationChallengeId),
      testEnv.DB.prepare("UPDATE servers SET updated_at = ? WHERE id = ?").bind(cutoff, serverId)
    ]);
    stubSubmissionServices();
    const stale = await jsonApi(restorePath, "POST", oldProof, { cookie });
    expect(stale.status).toBe(400);
    await expect(stale.json()).resolves.toMatchObject({ error: expect.stringContaining("Generate a new code") });

    const payload = await verifyForRestore(cookie, address);
    stubSubmissionServices(() => Response.json({ online: false }));
    const offline = await jsonApi(restorePath, "POST", payload, { cookie });
    expect(offline.status).toBe(400);
    await expect(offline.json()).resolves.toMatchObject({ error: expect.stringContaining("Your server is still offline.") });

    stubSubmissionServices(false);
    const unavailable = await jsonApi(restorePath, "POST", payload, { cookie });
    expect(unavailable.status).toBe(503);
    await expect(unavailable.json()).resolves.toMatchObject({ error: expect.stringContaining("We couldn't confirm that your server is online.") });
    expect(await testEnv.DB.prepare("SELECT status FROM servers WHERE id = ?").bind(serverId).first())
      .toEqual({ status: "hidden_offline" });
    expect(await testEnv.DB.prepare("SELECT status FROM server_verification_challenges WHERE id = ?")
      .bind(payload.verificationChallengeId).first()).toEqual({ status: "verified" });
  });

  it("does not overwrite a concurrent moderation decision", async () => {
    const { serverId, cookie, address } = await seedHiddenListing("race");
    const payload = await verifyForRestore(cookie, address);
    stubSubmissionServices(async () => {
      await testEnv.DB.prepare("UPDATE servers SET status = 'suspended' WHERE id = ?").bind(serverId).run();

      return Response.json({ online: true });
    });

    expect((await jsonApi(restorePath, "POST", payload, { cookie })).status).toBe(409);
    expect(await testEnv.DB.prepare("SELECT status FROM servers WHERE id = ?").bind(serverId).first())
      .toEqual({ status: "suspended" });
    expect(await testEnv.DB.prepare("SELECT status FROM server_verification_challenges WHERE id = ?")
      .bind(payload.verificationChallengeId).first()).toEqual({ status: "verified" });
    expect(await testEnv.DB.prepare("SELECT action FROM moderation_events WHERE server_id = ?")
      .bind(serverId).first()).toBeNull();
  });
});

describe("Resubmission rules", () => {
  it("rejects links in a verified submission without consuming the proof", async () => {
    const cookie = await seedSubmitter("description-link");
    const challenge = await createChallenge(cookie, "play.kingdomsx.com");
    expect((await verifyPlugin(String(challenge.code))).status).toBe(200);

    const response = await jsonApi("/api/servers/submit", "POST", {
      name: "Description Link Test",
      address: "play.kingdomsx.com",
      description: "A survival server with weekly building events. https://kingdomsx.com",
      regions: ["eu-west"],
      verificationChallengeId: challenge.id,
      turnstileToken: "test-token"
    }, { cookie });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining("Website & Socials") });
    expect(await testEnv.DB.prepare("SELECT status FROM server_verification_challenges WHERE id = ?")
      .bind(challenge.id).first()).toEqual({ status: "verified" });
  });

  it("requires removing existing description links before saving other details", async () => {
    const suffix = "existing-description-link";
    const cookie = await seedSubmitter(suffix);
    await seedOwnedServer(suffix);
    const description = "A previously accepted description with a community link. discord.gg/cKsSwtt";
    await testEnv.DB.prepare("UPDATE servers SET description = ? WHERE id = ?")
      .bind(description, `server-${suffix}`).run();

    const rejected = await updatePublicDetails(cookie, { name: "Updated Server Name", description });
    expect(rejected.status).toBe(400);
    await expect(rejected.json()).resolves.toMatchObject({ error: expect.stringContaining("Website & Socials") });
    expect(await testEnv.DB.prepare("SELECT name, description FROM servers WHERE id = ?")
      .bind(`server-${suffix}`).first()).toEqual({ name: `Server ${suffix}`, description });

    const cleanup = await updatePublicDetails(cookie, {
      name: "Updated Server Name",
      description: "A survival server with weekly building events.",
      socialLinks: { discord: "discord.gg/cKsSwtt" }
    });
    expect(cleanup.status).toBe(200);
    await expect(cleanup.json()).resolves.toMatchObject({
      item: { name: "Updated Server Name", socialLinks: [{ key: "discord", url: "https://discord.gg/cKsSwtt" }] }
    });
  });

  it.each([
    { label: "missing", regions: undefined },
    { label: "empty", regions: [] }
  ])("requires supported regions for a new listing ($label)", async ({ label, regions }) => {
    const cookie = await seedSubmitter(`required-regions-${label}`);
    const response = await jsonApi("/api/servers/submit", "POST", {
      name: "Metadata Server",
      address: "mc.hypixel.net",
      port: 25565,
      description: "This server description is long enough for a new listing review.",
      regions,
      turnstileToken: "test-token"
    }, { cookie });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining("region") });
    expect(await testEnv.DB.prepare("SELECT COUNT(*) AS total FROM servers").first()).toEqual({ total: 0 });
  });

  it.each([true, false])("keeps approval and resets status on address changes (metadata supplied: %s)", async (includesMetadata) => {
    const suffix = `approved-address-${includesMetadata}`;
    const cookie = await seedSubmitter(suffix);

    await seedOwnedServer(suffix);
    await testEnv.DB.prepare("UPDATE servers SET regions_json = '[\"eu-west\"]', languages_json = '[\"en\"]' WHERE id = ?")
      .bind(`server-${suffix}`)
      .run();
    // Even a newer check belongs to the old address
    const future = new Date(Date.now() + 60_000).toISOString();
    await testEnv.DB.prepare(
      `
      INSERT INTO server_status (server_id, online, checked_at, provider, failure_count, offline_since, refresh_attempted_at, refresh_error)
      VALUES (?, 0, ?, 'seed', 7, ?, ?, 'Timed out')
    `
    ).bind(`server-${suffix}`, future, "2026-01-01T00:00:00.000Z", future).run();

    const created = await createChallenge(cookie, "mc.hypixel.net", "198.51.100.180");
    const verify = await verifyPlugin(String(created.code), "203.0.113.180");

    expect(verify.status).toBe(200);

    stubSubmissionServices();

    const response = await jsonApi(
      "/api/servers/me/resubmit",
      "POST",
      {
        name: "Renamed Approved Server",
        address: "mc.hypixel.net",
        port: 25565,
        description: "This approved server description remains valid after its address changes.",
        ...(includesMetadata ? { regions: ["na-east", "eu-central"], languages: ["en", "fr"] } : {}),
        verificationChallengeId: created.id,
        turnstileToken: "test-token",
        websiteUrl: "",
        socialLinks: {}
      },
      { cookie, clientIp: "198.51.100.181" }
    );

    expect(response.status).toBe(200);
    expect((await response.json<{ status: string }>()).status).toBe("approved");

    expect(await testEnv.DB.prepare("SELECT online, failure_count, offline_since, refresh_error FROM server_status WHERE server_id = ?")
      .bind(`server-${suffix}`).first()).toEqual({ online: 1, failure_count: 0, offline_since: null, refresh_error: null });

    const server = await testEnv.DB.prepare(
      `
      SELECT name, normalized_host, port, status, approved_at, regions_json, languages_json
      FROM servers
      WHERE id = ?
    `
    ).bind(`server-${suffix}`).first<{
      name: string;
      normalized_host: string;
      port: number;
      status: string;
      approved_at: string | null;
      regions_json: string;
      languages_json: string;
    }>();

    expect(server).toEqual({
      name: "Renamed Approved Server",
      normalized_host: "mc.hypixel.net",
      port: 25565,
      status: "approved",
      approved_at: "2026-01-01T00:00:00.000Z",
      regions_json: includesMetadata ? '["na-east","eu-central"]' : '["eu-west"]',
      languages_json: includesMetadata ? '["en","fr"]' : '["en"]'
    });
  });

  it("stores normalized regions and languages when creating a listing", async () => {
    const cookie = await seedSubmitter("new-metadata");
    const challenge = await createChallenge(cookie);

    expect((await verifyPlugin(String(challenge.code))).status).toBe(200);
    stubSubmissionServices();

    const response = await jsonApi("/api/servers/submit", "POST", {
      name: "Metadata Server",
      address: "mc.hypixel.net",
      port: 25565,
      description: "This server description is long enough for a new listing review.",
      regions: [" EU-CENTRAL ", "na-east", "eu-central"],
      languages: [" EN ", "de", "en", "fil"],
      verificationChallengeId: challenge.id,
      turnstileToken: "test-token"
    }, { cookie, clientIp: "198.51.100.190" });

    expect(response.status).toBe(202);

    const owner = await api("/api/servers/me", { headers: { cookie } });

    await expect(owner.json()).resolves.toMatchObject({
      item: { regions: ["eu-central", "na-east"], languages: ["en", "de", "fil"] }
    });
    const admin = await api("/api/admin/servers?status=pending", {
      headers: { "x-admin-token": "local-admin-token" }
    });

    await expect(admin.json()).resolves.toMatchObject({
      items: [{ regions: ["eu-central", "na-east"], languages: ["en", "de", "fil"] }]
    });
  });

  it("requires rejected listings to verify again after the rejection", async () => {
    const cookie = await seedSubmitter("rejected-cutoff");

    await seedOwnedServer("rejected-cutoff", "rejected");
    const challengeId = crypto.randomUUID();
    const now = Date.now();
    const verifiedAt = new Date(now - 60_000).toISOString();
    const rejectedAt = new Date(now).toISOString();
    const expiresAt = new Date(now + 15 * 60_000).toISOString();
    const address = "play-rejected-cutoff.kingdomsx.com";

    await testEnv.DB.batch([
      testEnv.DB.prepare("UPDATE servers SET updated_at = ? WHERE id = 'server-rejected-cutoff'").bind(rejectedAt),
      testEnv.DB.prepare(
        `
        INSERT INTO moderation_events (id, server_id, actor, action, notes, created_at)
        VALUES ('rejected-cutoff-event', 'server-rejected-cutoff', 'staff@example.com', 'reject', 'Test rejection.', ?)
      `
      ).bind(rejectedAt),
      testEnv.DB.prepare(
        `
        INSERT INTO server_verification_challenges (
          id, owner_account_id, server_name, normalized_host, port, code_hash, status,
          expires_at, verified_at, created_at, updated_at
        )
        VALUES (
          ?, 'account-rejected-cutoff', 'Rejected Server', ?, 25565,
          'rejected-cutoff-code', 'verified', ?, ?, ?, ?
        )
      `
      ).bind(challengeId, address, expiresAt, verifiedAt, verifiedAt, verifiedAt)
    ]);

    const replacement = await requestChallenge(cookie, address, "198.51.100.182");

    expect(replacement.status).toBe(201);
    expect(await replacement.json<Record<string, unknown>>()).toMatchObject({ status: "pending" });

    stubSubmissionServices(false);

    const response = await jsonApi(
      "/api/servers/me/resubmit",
      "POST",
      {
        name: "Rejected Server",
        address,
        port: 25565,
        description: "This rejected server description is long enough for another staff review.",
        verificationChallengeId: challengeId,
        turnstileToken: "test-token",
        websiteUrl: "",
        socialLinks: {}
      },
      { cookie, clientIp: "198.51.100.183" }
    );

    expect(response.status).toBe(400);
    expect((await response.json<{ error: string }>()).error).toContain("after the latest staff rejection");
  });

  it.each(["public_details_incomplete", "inappropriate_or_unsafe"])(
    "retains verification for %s rejections unless the address changes",
    async (reasonCode) => {
      const cookie = await seedSubmitter("content-rejection");

      await seedOwnedServer("content-rejection", "rejected");
      const timestamp = new Date().toISOString();
      const address = "play-content-rejection.kingdomsx.com";
      const verificationEvidence = "Verified plugin callback evidence";

      await testEnv.DB.batch([
        testEnv.DB.prepare("UPDATE servers SET updated_at = ? WHERE id = 'server-content-rejection'").bind(timestamp),
        testEnv.DB.prepare(
          `
          INSERT INTO submissions (
            id, server_id, owner_account_id, contact, verification_method, verification_evidence,
            submitter_ip_hash, user_agent_hash, turnstile_result, created_at
          )
          VALUES ('content-rejection-submission', 'server-content-rejection', 'account-content-rejection',
                  'Tester', 'plugin_callback', ?, 'ip', 'ua', '{}', ?)
        `
        ).bind(verificationEvidence, timestamp),
        testEnv.DB.prepare(
          `
          INSERT INTO moderation_events (id, server_id, actor, action, notes, reason_code, created_at)
          VALUES ('content-rejection-event', 'server-content-rejection', 'staff@example.com', 'reject',
                  'Fix the public details.', ?, ?)
        `
        ).bind(reasonCode, timestamp)
      ]);

      const ownerState = await api("/api/servers/me", { headers: { cookie } });

      expect(
        (await ownerState.json<{ item: { reverificationRequired: boolean } }>()).item
          .reverificationRequired
      ).toBe(false);

      stubSubmissionServices();

      const requestBody = (serverAddress: string) => ({
        name: "Content Rejection Server",
        address: serverAddress,
        port: 25565,
        description: "The corrected public description is complete and accurate for another review.",
        verificationChallengeId: "",
        turnstileToken: "test-token",
        websiteUrl: "",
        socialLinks: {}
      });

      const changedAddress = await jsonApi(
        "/api/servers/me/resubmit",
        "POST",
        requestBody("new-content-rejection.kingdomsx.com"),
        { cookie, clientIp: "198.51.100.184" }
      );

      expect(changedAddress.status).toBe(400);

      const unchangedAddress = await jsonApi(
        "/api/servers/me/resubmit",
        "POST",
        requestBody(address),
        {
          cookie,
          clientIp: "198.51.100.185"
        }
      );

      expect(unchangedAddress.status).toBe(202);

      const latestSubmission = await testEnv.DB.prepare(
        `
        SELECT verification_evidence, verification_challenge_id
        FROM submissions
        WHERE server_id = 'server-content-rejection'
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `
      ).first<{ verification_evidence: string; verification_challenge_id: string | null }>();

      expect(latestSubmission).toEqual({
        verification_evidence: verificationEvidence,
        verification_challenge_id: null
      });
      expect(
        await testEnv.DB.prepare(
          `
        SELECT submission_id, notification_type
        FROM discord_review_notification_jobs
        WHERE server_id = 'server-content-rejection'
      `
        ).first()
      ).toEqual({
        submission_id: expect.any(String),
        notification_type: "resubmitted"
      });
    }
  );

  it("only counts down to auto-hide for approved offline listings", async () => {
    const cookie = await seedSubmitter("check-health");
    await seedOwnedServer("check-health");
    const offlineSince = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const checkedAt = new Date().toISOString();

    async function readListing() {
      const response = await api("/api/servers/me", { headers: { cookie } });
      expect(response.status).toBe(200);

      return (await response.json<{ item: unknown }>()).item;
    }

    await testEnv.DB.prepare(
      `
      INSERT INTO server_status (server_id, online, checked_at, provider, failure_count, offline_since, refresh_attempted_at)
      VALUES ('server-check-health', 0, ?, 'mcsrvstat.us', 4, ?, ?)
    `
    ).bind(checkedAt, offlineSince, checkedAt).run();

    expect(await readListing()).toMatchObject({
      checkHealth: {
        state: "offline",
        failingChecks: 4,
        offlineSince,
        consecutiveOfflineDays: 5,
        daysUntilAutoHide: 9,
        autoHideAfterDays: 14
      }
    });

    await testEnv.DB.prepare("UPDATE servers SET status = 'rejected' WHERE id = 'server-check-health'").run();
    expect(await readListing()).toMatchObject({
      checkHealth: { state: "offline", offlineSince, consecutiveOfflineDays: 5, daysUntilAutoHide: null, autoHideAt: null }
    });

    await testEnv.DB.batch([
      testEnv.DB.prepare("UPDATE servers SET status = 'hidden_offline' WHERE id = 'server-check-health'"),
      testEnv.DB.prepare(
        `
        INSERT INTO submissions (
          id, server_id, owner_account_id, contact, verification_method, verification_evidence,
          submitter_ip_hash, user_agent_hash, turnstile_result, moderation_notes, created_at
        )
        VALUES ('sub-hidden-note', 'server-check-health', 'account-check-health', 'Testercheck-health', 'plugin_callback', 'proof', 'ip', 'ua', '{}', 'Approved after quick review.', ?)
      `
      ).bind(checkedAt)
    ]);

    expect(await readListing()).toMatchObject({
      reviewStatus: "hidden_offline",
      rejectionReason: null,
      canRequestReview: true
    });
  });

  it("reports a failed refresh separately from a confirmed outage", async () => {
    const cookie = await seedSubmitter("degraded");
    await seedOwnedServer("degraded");
    await testEnv.DB.prepare(
      `
      INSERT INTO server_status (server_id, online, checked_at, failure_count, refresh_error)
      VALUES ('server-degraded', 1, ?, 2, 'All providers failed')
    `
    ).bind(new Date().toISOString()).run();

    const response = await api("/api/servers/me", { headers: { cookie } });
    await expect(response.json()).resolves.toMatchObject({
      item: {
        checkHealth: {
          state: "degraded",
          failingChecks: 2,
          refreshError: "All providers failed",
          offlineSince: null,
          daysUntilAutoHide: null
        }
      }
    });
  });

  it("clears previous status when resubmitting to a suspended address", async () => {
    const cookie = await seedSubmitter("suspend-clear");
    await seedOwnedServer("suspend-clear");
    const now = new Date().toISOString();

    await testEnv.DB.batch([
      testEnv.DB.prepare(
        `
        INSERT INTO server_status (server_id, online, checked_at, provider, failure_count, offline_since, refresh_attempted_at)
        VALUES ('server-suspend-clear', 0, ?, 'seed', 4, ?, ?)
      `
      ).bind(now, now, now),
      testEnv.DB.prepare(
        `
        INSERT INTO suspended_server_addresses (normalized_host, port, server_id, reason, suspended_at, created_at, updated_at)
        VALUES ('suspended.example.net', 25565, NULL, 'Suspended for abuse.', ?, ?, ?)
      `
      ).bind(now, now, now)
    ]);

    const challenge = await createChallenge(cookie, "suspended.example.net", "198.51.100.220");
    expect((await verifyPlugin(String(challenge.code), "203.0.113.220")).status).toBe(200);
    stubSubmissionServices();

    const resubmit = await jsonApi(
      "/api/servers/me/resubmit",
      "POST",
      {
        name: "Server suspend-clear",
        address: "suspended.example.net",
        port: 25565,
        description: "A sufficiently long server description targeting a suspended host.",
        verificationChallengeId: challenge.id,
        turnstileToken: "test-token",
        websiteUrl: "",
        socialLinks: {}
      },
      { cookie, clientIp: "198.51.100.221" }
    );

    expect(resubmit.status).toBe(202);
    await expect(resubmit.json()).resolves.toMatchObject({ status: "suspended" });
    expect(
      await testEnv.DB.prepare("SELECT COUNT(*) AS count FROM server_status WHERE server_id = 'server-suspend-clear'")
        .first()
    ).toEqual({ count: 0 });
  });
});
