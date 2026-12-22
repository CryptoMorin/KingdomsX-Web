import { describe, expect, it } from "vitest";
import { hasWaitingUnsavedWork, RemoteDraftRecovery, UNSAVED_WORK_RETENTION_HOURS } from "./remote-draft-recovery.js";

const HOUR = 60 * 60 * 1_000;
const RETENTION = UNSAVED_WORK_RETENTION_HOURS * HOUR;
const archiveBytes = Uint8Array.from([80, 75, 3, 4, 1, 2, 3]);

describe("remote editor local draft recovery", () => {
  it("stores only encrypted content under a key that cannot be exported", async () => {
    const { storage, tab } = drafts();
    await tab("session-one", "a").save({ expiresAt: HOUR, archiveBytes, activePath: "secret-name.yml" });

    const [stored] = storage.values();
    expect(Buffer.from(stored.ciphertext).toString("latin1")).not.toContain("secret-name");
    expect(JSON.stringify({ ...stored, ciphertext: null })).not.toContain("secret-name");
    await expect(crypto.subtle.exportKey("raw", stored.key)).rejects.toThrow();

    const reopened = tab("session-one", "b");
    const [record] = await reopened.available();
    await expect(reopened.read(record)).resolves.toEqual({ archiveBytes, activePath: "secret-name.yml", updatedAt: 0 });
  });

  it("offers work to another session only after its own session ended", async () => {
    const { clock, tab } = drafts();
    await tab("ended", "a").save({ expiresAt: HOUR, archiveBytes });
    const next = tab("next", "b");

    expect(await next.available()).toEqual([]);
    clock.now = HOUR;
    expect((await next.available()).map((record) => record.sessionId)).toEqual(["ended"]);
  });

  it("deletes work once the retention period after its session is over", async () => {
    const { clock, storage, tab } = drafts();
    await tab("ended", "a").save({ expiresAt: HOUR, archiveBytes });
    const next = tab("next", "b");

    clock.now = HOUR + RETENTION - 1;
    expect(await next.available()).toHaveLength(1);
    clock.now = HOUR + RETENTION;
    expect(await next.available()).toEqual([]);
    expect(storage.values()).toEqual([]);
  });

  it("releases work of a cancelled session early and extends it while its tab is still used", async () => {
    const { clock, tab } = drafts();
    const cancelled = tab("cancelled", "a");
    const next = tab("next", "b");
    clock.now = 1_000;
    await cancelled.save({ expiresAt: HOUR, ended: true, archiveBytes });
    expect(await next.available()).toMatchObject([{ updatedAt: 1_000 }]);

    clock.now = RETENTION;
    await cancelled.save({ expiresAt: HOUR, ended: true, archiveBytes });
    clock.now = RETENTION * 2 - 1;
    expect(await next.available()).toMatchObject([{ updatedAt: 1_000 }]);
  });

  it("frees drafts of closed tabs when their link stops working", async () => {
    const { clock, tab } = drafts();
    await tab("cancelled", "a").save({ expiresAt: HOUR, archiveBytes });
    clock.now = 1_000;
    await tab("cancelled", "b").endSession();

    expect(await tab("next", "c").available()).toHaveLength(1);
  });

  it("prefers drafts of the opened session and the newest work after that", async () => {
    const { clock, tab } = drafts();

    for (const [time, session, draft] of [[3, "older", "a"], [4, "newer", "b"], [1, "current", "c"], [2, "current", "d"]]) {
      clock.now = time;
      await tab(session, draft).save({ expiresAt: 10, archiveBytes });
    }

    clock.now = 20;
    expect((await tab("current", "e").available()).map((record) => record.draftId)).toEqual(["d", "c", "b", "a"]);
  });

  it("keeps skipped work for other sessions", async () => {
    const { clock, tab } = drafts();
    await tab("ended", "a").save({ expiresAt: 1, archiveBytes });
    clock.now = 2;
    const wrongServer = tab("wrong-server", "b");
    await wrongServer.skip((await wrongServer.available())[0]);

    expect(await wrongServer.available()).toEqual([]);
    expect(await tab("right-server", "c").available()).toHaveLength(1);
  });

  it("clears legacy records without a nonce during cleanup without failing", async () => {
    const records = new Map([
      ["old:1", { id: "old:1", sessionId: "old", draftId: "1", version: 1, expiresAt: 1 }]
    ]);
    const indexedDb = fakeIndexedDb(records);

    await expect(hasWaitingUnsavedWork({ indexedDb, now: HOUR })).resolves.toBe(false);
    expect(records.size).toBe(0);
  });

  it("returns whether a conditional remove matched the stored version", async () => {
    const { clock, tab } = drafts();
    const first = tab("ended", "a");
    clock.now = 1_000;
    await first.save({ expiresAt: HOUR, ended: true, archiveBytes });
    const [stale] = await tab("next", "b").available();

    clock.now = 2_000;
    await first.save({ expiresAt: HOUR, ended: true, archiveBytes });
    const [current] = await tab("next", "b").available();

    expect(await tab("next", "b").remove(stale)).toBe(false);
    expect(await tab("next", "b").available()).toHaveLength(1);
    expect(await tab("next", "b").remove(current)).toBe(true);
    expect(await tab("next", "b").available()).toEqual([]);
  });
});

function fakeIndexedDb(records) {
  const store = {
    getAll() {
      return resolvedRequest([...records.values()]);
    },
    get(id) {
      return resolvedRequest(records.get(id));
    },
    put(record) {
      records.set(record.id, record);
      return resolvedRequest(record.id);
    },
    delete(id) {
      records.delete(id);
      return resolvedRequest(undefined);
    }
  };
  const database = {
    objectStoreNames: { contains: () => true },
    close() {},
    transaction() {
      const transaction = {
        objectStore: () => store,
        oncomplete: null,
        onerror: null,
        onabort: null
      };
      queueMicrotask(() => transaction.oncomplete?.());
      return transaction;
    }
  };

  return {
    open() {
      return resolvedRequest(database);
    }
  };
}

function resolvedRequest(result) {
  const request = { result, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
  queueMicrotask(() => request.onsuccess?.({ target: request }));
  return request;
}

function drafts() {
  const records = new Map();
  const clock = { now: 0 };
  const storage = {
    list: async () => [...records.values()],
    put: async (record) => {
      records.set(record.id, record);
    },
    replace: async (record, next) => {
      const stored = records.get(record.id);

      if (!stored || stored.nonce.join() !== record.nonce.join()) {
        return false;
      }

      if (next) {
        records.set(record.id, next);
      } else {
        records.delete(record.id);
      }

      return true;
    },
    delete: async (id) => {
      records.delete(id);
    },
    values: () => [...records.values()]
  };

  return {
    clock,
    storage,
    tab: (id, draftId) => new RemoteDraftRecovery({ id }, { storage, draftId, now: () => clock.now })
  };
}
