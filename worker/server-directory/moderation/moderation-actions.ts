import { isRejectionReasonCode, NO_STORE_JSON_HEADERS, OFFLINE_HIDE_AFTER_DAYS } from "../config";
import type {
  AdminServerRow,
  AdminSort,
  DirectoryEnv,
  ServerState
} from "../contracts";
import { discordAvatarUrl } from "../auth/submitter-sessions";
import { runD1Batch } from "../core/d1";
import { clampInt, json, readJsonObject, stringField } from "../core/http";
import { logError, nextMonotonicIso, nowIso } from "../core/runtime";
import { handleAdminDiscordAction } from "../discord/public-listings";
import { discordEmbedJobStatement, discordReviewStatusJobStatement, getDiscordReviewDeletionSnapshot } from "../discord/outbox";
import { scheduleDiscordDeliveryProcessing } from "../discord/delivery";
import {
  fetchServerStatus,
  maybeHideOffline,
  refreshLocalApprovedStatuses
} from "../status/refresh";
import type { StatusSnapshot } from "../status/providers";
import { toServerListing } from "../public-directory/listings";
import { publicDetailsUpdateStatement } from "../submissions/submission-storage";
import { parsePublicDetailsInput, publicDetailsMatch } from "../submissions/validation";
import {
  deletionStatements,
  getAdminServer,
  getDeletionTarget,
  getModerationTarget,
  getStatusRefreshTarget,
  hasModerationEvent,
  listAdminServers,
  manualRefreshStatements,
  moderationTransitionStatements
} from "./moderation-storage";

export async function handleAdmin(
  request: Request,
  url: URL,
  env: DirectoryEnv,
  actor: string,
  ctx?: ExecutionContext
): Promise<Response> {
  if (request.method === "GET" && url.pathname === "/api/admin/servers") {
    await refreshLocalApprovedStatuses(env);

    const status = parseServerState(url.searchParams.get("status") ?? "pending");
    const page = clampInt(Number(url.searchParams.get("page") ?? "1"), 1, 10000, 1);
    const limit = clampInt(Number(url.searchParams.get("limit") ?? "8"), 1, 50, 8);
    const sort = parseAdminSort(url.searchParams.get("sort"));
    const offset = (page - 1) * limit;
    const result = await listAdminServers(env, status, sort, limit, offset);
    const total = result.total;

    return json(
      {
        items: result.rows.map(toAdminServer),
        page,
        limit,
        sort,
        total,
        counts: adminCounts(result.counts),
        totalPages: Math.max(1, Math.ceil(total / limit))
      },
      200,
      NO_STORE_JSON_HEADERS
    );
  }

  const deleteMatch = url.pathname.match(/^\/api\/admin\/servers\/([^/]+)$/);
  if (deleteMatch && request.method === "DELETE") {
    return deleteServer(deleteMatch[1], env, actor, ctx);
  }

  const detailsMatch = url.pathname.match(/^\/api\/admin\/servers\/([^/]+)\/details$/);
  if (detailsMatch && request.method === "PATCH") {
    return updateListingDetails(request, detailsMatch[1], env, ctx);
  }

  const discordMatch = url.pathname.match(/^\/api\/admin\/servers\/([^/]+)\/discord\/sync$/);
  if (discordMatch && request.method === "POST") {
    return handleAdminDiscordAction(discordMatch[1], env, actor, ctx);
  }

  const match = url.pathname.match(
    /^\/api\/admin\/servers\/([^/]+)\/(approve|reject|suspend|refresh-status)$/
  );
  if (!match || request.method !== "POST") {
    return json({ error: "Not found." }, 404, NO_STORE_JSON_HEADERS);
  }

  const [, id, action] = match;
  const body = await readJsonObject(request, true);
  const notes = stringField(body, "notes", 1000);
  const reasonCode = stringField(body, "reasonCode", 64);

  if ((action === "reject" || action === "suspend") && notes.length < 3) {
    return json(
      { error: "A feedback reason is required and will be shown to the submitter." },
      400,
      NO_STORE_JSON_HEADERS
    );
  }

  if (action === "reject" && !isRejectionReasonCode(reasonCode)) {
    return json(
      { error: "Choose a valid rejection reason before continuing." },
      400,
      NO_STORE_JSON_HEADERS
    );
  }

  if (action === "refresh-status") {
    return refreshOneServer(id, env, actor, notes);
  }

  const existing = await getModerationTarget(env, id);

  if (!existing) {
    return json({ error: "Server not found." }, 404, NO_STORE_JSON_HEADERS);
  }

  const status: ServerState = action === "approve" ? "approved" : action === "reject" ? "rejected" : "suspended";
  const timestamp = nowIso();

  await runD1Batch(
    env,
    moderationTransitionStatements(env, {
      id,
      actor,
      action,
      status,
      notes,
      reasonCode,
      timestamp,
      host: existing.normalized_host,
      port: existing.port
    })
  );
  scheduleDiscordDeliveryProcessing(env, ctx);

  return json({ ok: true, id, status }, 200, NO_STORE_JSON_HEADERS);
}

async function deleteServer(
  id: string,
  env: DirectoryEnv,
  actor: string,
  ctx?: ExecutionContext
): Promise<Response> {
  const existing = await getDeletionTarget(env, id);

  if (!existing) {
    return json({ error: "Server not found." }, 404, NO_STORE_JSON_HEADERS);
  }

  const timestamp = nowIso();
  const reviewSnapshot = await getDiscordReviewDeletionSnapshot(env, id);
  await runD1Batch(
    env,
    deletionStatements(env, { id, actor, timestamp, server: existing, reviewSnapshot })
  );
  scheduleDiscordDeliveryProcessing(env, ctx);

  return json({ ok: true, id, deleted: true }, 200, NO_STORE_JSON_HEADERS);
}

async function refreshOneServer(
  id: string,
  env: DirectoryEnv,
  actor: string,
  notes: string
): Promise<Response> {
  const row = await getStatusRefreshTarget(env, id);

  if (!row) {
    return json({ error: "Server not found." }, 404, NO_STORE_JSON_HEADERS);
  }

  const timestamp = nextMonotonicIso(row.checked_at, row.refresh_attempted_at);
  let snapshot: StatusSnapshot;

  try {
    snapshot = await fetchServerStatus(`${row.normalized_host}:${row.port}`);
  } catch (error) {
    logError("status.manual_refresh_failed", error, { id });

    return json(
      { error: "We couldn’t check the server’s status. Try again in a bit." },
      503,
      NO_STORE_JSON_HEADERS
    );
  }

  const eventId = crypto.randomUUID();
  const guard = { serverId: id, host: row.normalized_host, port: row.port };

  const results = await runD1Batch(
    env,
    manualRefreshStatements(env, id, actor, notes, snapshot, timestamp, eventId, guard)
  );

  if (!results[0]?.meta.changes && !(await hasModerationEvent(env, eventId))) {
    const current = await getAdminServer(env, id);

    if (!current) {
      return json({ error: "Server not found." }, 404, NO_STORE_JSON_HEADERS);
    }

    return json(
      { error: "The listing changed during the status check. Reload and try again." },
      409,
      NO_STORE_JSON_HEADERS
    );
  }

  await maybeHideOffline(env, id);

  const refreshed = await getAdminServer(env, id);

  return json(
    { ok: true, id, item: refreshed ? toAdminServer(refreshed) : null },
    200,
    NO_STORE_JSON_HEADERS
  );
}

async function updateListingDetails(
  request: Request,
  id: string,
  env: DirectoryEnv,
  ctx?: ExecutionContext
): Promise<Response> {
  const body = await readJsonObject(request);
  const expectedVersion = stringField(body, "updatedAt", 32);
  const existing = await getAdminServer(env, id);

  if (!existing) {
    return json({ error: "Server not found." }, 404, NO_STORE_JSON_HEADERS);
  }

  const { status, updated_at: updatedAt } = existing;
  if (status !== "pending" && status !== "approved") {
    return json({ error: "Only pending and approved listings can be edited." }, 409, NO_STORE_JSON_HEADERS);
  }

  const conflict = "This listing changed while you were editing. Refresh the list before trying again.";
  if (expectedVersion !== updatedAt) {
    return json({ error: conflict }, 409, NO_STORE_JSON_HEADERS);
  }

  const details = parsePublicDetailsInput(body, existing);
  if (publicDetailsMatch(existing, details)) {
    return json({ ok: true, unchanged: true, item: toAdminServer(existing) }, 200, NO_STORE_JSON_HEADERS);
  }

  const timestamp = new Date(Math.max(Date.now(), Date.parse(updatedAt) + 1)).toISOString();

  // Queue against the same original revision so a concurrent change skips the entire batch
  const statements = [discordReviewStatusJobStatement(env, id, status, timestamp, { expectedVersion: updatedAt })];
  if (status === "approved") {
    statements.push(discordEmbedJobStatement(env, id, "upsert", timestamp, updatedAt));
  }

  statements.push(publicDetailsUpdateStatement(env, id, details, timestamp, { status, updatedAt }));
  const results = await runD1Batch(env, statements);
  if (!results.at(-1)?.meta.changes) {
    return json({ error: conflict }, 409, NO_STORE_JSON_HEADERS);
  }

  scheduleDiscordDeliveryProcessing(env, ctx);
  const refreshed = await getAdminServer(env, id);

  return json({ ok: true, item: refreshed ? toAdminServer(refreshed) : null }, 200, NO_STORE_JSON_HEADERS);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function buildCheckHealth(row: AdminServerRow) {
  const failingChecks = row.failure_count ?? 0;
  const refreshError = row.refresh_error ?? null;
  const offlineSince = row.offline_since ?? null;

  if (row.online === 1) {
    return {
      state: refreshError || failingChecks > 0 ? ("degraded" as const) : ("healthy" as const),
      failingChecks,
      refreshError,
      offlineSince: null,
      consecutiveOfflineDays: null,
      daysUntilAutoHide: null,
      autoHideAt: null,
      autoHideAfterDays: OFFLINE_HIDE_AFTER_DAYS
    };
  }

  if (!row.checked_at) {
    return {
      state: refreshError || failingChecks > 0 ? ("degraded" as const) : ("unchecked" as const),
      failingChecks,
      refreshError,
      offlineSince,
      consecutiveOfflineDays: null,
      daysUntilAutoHide: null,
      autoHideAt: null,
      autoHideAfterDays: OFFLINE_HIDE_AFTER_DAYS
    };
  }

  const offlineMs = offlineSince ? Date.parse(offlineSince) : NaN;
  const cutoffMs = OFFLINE_HIDE_AFTER_DAYS * MS_PER_DAY;
  const tracksAutoHide = row.status === "approved";
  let consecutiveOfflineDays: number | null = 0;
  let daysUntilAutoHide: number | null = tracksAutoHide ? OFFLINE_HIDE_AFTER_DAYS : null;
  let autoHideAt: string | null = null;

  if (offlineSince && Number.isFinite(offlineMs)) {
    const elapsedMs = Math.max(0, Date.now() - offlineMs);
    const remainingMs = Math.max(0, cutoffMs - elapsedMs);

    consecutiveOfflineDays = Math.floor(elapsedMs / MS_PER_DAY);
    daysUntilAutoHide = tracksAutoHide ? Math.ceil(remainingMs / MS_PER_DAY) : null;
    autoHideAt = tracksAutoHide ? new Date(offlineMs + cutoffMs).toISOString() : null;
  } else if (offlineSince) {
    consecutiveOfflineDays = null;
    daysUntilAutoHide = null;
  }

  return {
    state: "offline" as const,
    failingChecks,
    refreshError,
    offlineSince,
    consecutiveOfflineDays,
    daysUntilAutoHide,
    autoHideAt,
    autoHideAfterDays: OFFLINE_HIDE_AFTER_DAYS
  };
}

export function toAdminServer(row: AdminServerRow) {
  const discordEmbedState = row.discord_job_last_error_code
    ? "failed"
    : row.discord_job_action === "delete"
      ? "deleting"
      : row.discord_job_action
        ? "pending"
        : row.status === "approved" && row.discord_message_id
          ? "synced"
          : "not_applicable";

  return {
    ...toServerListing(row),
    id: row.id,
    reviewStatus: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    suspendedAt: row.suspended_at,
    provider: row.provider,
    failureCount: row.failure_count,
    offlineSince: row.offline_since,
    refreshAttemptedAt: row.refresh_attempted_at,
    refreshError: row.refresh_error,
    checkHealth: buildCheckHealth(row),
    submission: {
      contact: row.submission_contact,
      verificationEvidence: row.submission_verification_evidence,
      moderationNotes: row.submission_moderation_notes,
      createdAt: row.submission_created_at
    },
    owner: row.owner_discord_user_id
      ? {
        id: row.owner_discord_user_id,
        username: row.owner_username,
        displayName: row.owner_global_name || row.owner_username,
        avatarUrl: discordAvatarUrl({
          id: row.owner_discord_user_id,
          discord_user_id: row.owner_discord_user_id,
          username: row.owner_username ?? "Discord user",
          global_name: row.owner_global_name,
          avatar_hash: row.owner_avatar_hash
        })
      }
      : null,
    review: {
      action: row.review_event_action,
      createdAt: row.review_event_created_at,
      reasonCode: row.review_event_reason_code
    },
    discordEmbed: {
      state: discordEmbedState,
      syncedAt: row.discord_synced_at,
      attemptCount: row.discord_job_attempt_count ?? 0,
      lastError: row.discord_job_last_error
    }
  };
}

function parseServerState(value: string): ServerState {
  const states: ServerState[] = ["pending", "approved", "rejected", "suspended", "hidden_offline"];

  return states.includes(value as ServerState) ? (value as ServerState) : "pending";
}

function parseAdminSort(value: string | null): AdminSort {
  const sorts: AdminSort[] = ["newest", "oldest", "name", "online", "updated"];

  return sorts.includes(value as AdminSort) ? (value as AdminSort) : "newest";
}

function adminCounts(
  rows: Array<{ status: ServerState; total: number }>
): Record<ServerState, number> {
  const counts: Record<ServerState, number> = {
    pending: 0,
    approved: 0,
    rejected: 0,
    suspended: 0,
    hidden_offline: 0
  };

  rows.forEach((row) => {
    counts[row.status] = row.total;
  });

  return counts;
}
