import type { ServerState } from "../contracts";

export type ListingWriteGuard =
  | { submissionId: string }
  | { eventId: string; listingVersion?: { status: ServerState; updatedAt: string } }
  | { serverId: string; host: string; port: number }
  | { serverId: string; ownerAccountId: string; status: ServerState; updatedAt: string };

export function listingWriteCondition(guard?: ListingWriteGuard): { sql: string; bindings: Array<string | number> } {
  if (!guard) {
    return { sql: "1", bindings: [] };
  }

  if ("submissionId" in guard) {
    return { sql: "EXISTS (SELECT 1 FROM submissions WHERE id = ?)", bindings: [guard.submissionId] };
  }

  if ("eventId" in guard) {
    if (guard.listingVersion) {
      return {
        sql: `EXISTS (
          SELECT 1 FROM moderation_events event JOIN servers s ON s.id = event.server_id
          WHERE event.id = ? AND s.status = ? AND s.updated_at = ?
        )`,
        bindings: [guard.eventId, guard.listingVersion.status, guard.listingVersion.updatedAt]
      };
    }

    return { sql: "EXISTS (SELECT 1 FROM moderation_events WHERE id = ?)", bindings: [guard.eventId] };
  }

  if ("host" in guard) {
    return {
      sql: "EXISTS (SELECT 1 FROM servers WHERE id = ? AND normalized_host = ? AND port = ?)",
      bindings: [guard.serverId, guard.host, guard.port]
    };
  }

  return {
    sql: "EXISTS (SELECT 1 FROM servers WHERE id = ? AND owner_account_id = ? AND status = ? AND updated_at = ?)",
    bindings: [guard.serverId, guard.ownerAccountId, guard.status, guard.updatedAt]
  };
}
