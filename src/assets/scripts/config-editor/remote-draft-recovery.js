import { encodeBase64Url } from "./remote-session-crypto.js";

export const UNSAVED_WORK_RETENTION_HOURS = 4;

const RETENTION_MS = UNSAVED_WORK_RETENTION_HOURS * 60 * 60 * 1_000;
const DATABASE_NAME = "kingdomsx-editor";
const DATABASE_VERSION = 1;
const STORE_NAME = "remote-drafts";
const TAKEN_CHANNEL = "kingdomsx-editor-drafts";
const DRAFT_VERSION = 3;
const NONCE_BYTES = 12;
const LENGTH_BYTES = 4;
const AAD_PREFIX = "kingdomsx-editor-local-draft-v3";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export function createRemoteDraftRecovery(link, {
  indexedDb = globalThis.indexedDB,
  cryptoImpl = globalThis.crypto,
  now = () => Date.now()
} = {}) {
  if (!indexedDb || !cryptoImpl?.subtle) {
    return null;
  }

  return new RemoteDraftRecovery(link, { storage: indexedDbDraftStorage(indexedDb), cryptoImpl, now });
}

export async function hasWaitingUnsavedWork({ indexedDb = globalThis.indexedDB, now = Date.now() } = {}) {
  if (!indexedDb) {
    return false;
  }

  const records = await keptDrafts(indexedDbDraftStorage(indexedDb), now);

  return records.some((record) => record.endsAt <= now);
}

export function announceDraftTaken(draftId, outcome) {
  const channel = new BroadcastChannel(TAKEN_CHANNEL);
  channel.postMessage({ draftId, outcome });
  channel.close();
}

export function onDraftTaken(callback) {
  new BroadcastChannel(TAKEN_CHANNEL).addEventListener("message", ({ data }) => callback(data));
}

// The next session has a different link and still has to read the draft
// That is why each draft stores its own key instead of using one from the link
export class RemoteDraftRecovery {
  constructor(link, {
    storage,
    cryptoImpl = globalThis.crypto,
    draftId = randomDraftId(cryptoImpl),
    now = () => Date.now()
  }) {
    this.sessionId = link.id;
    this.storage = storage;
    this.crypto = cryptoImpl;
    this.draftId = draftId;
    this.storageKey = `${link.id}:${draftId}`;
    this.now = now;
    this.key = null;
    this.endedAt = null;
  }

  async save({ expiresAt, ended = false, archiveBytes, activePath = "" }) {
    const now = this.now();

    if (ended) {
      this.endedAt ??= Math.min(now, expiresAt);
    }

    const updatedAt = this.endedAt ?? now;
    const metadata = encoder.encode(JSON.stringify({ activePath, updatedAt }));
    const plaintext = new Uint8Array(LENGTH_BYTES + metadata.byteLength + archiveBytes.byteLength);
    new DataView(plaintext.buffer).setUint32(0, metadata.byteLength);
    plaintext.set(metadata, LENGTH_BYTES);
    plaintext.set(archiveBytes, LENGTH_BYTES + metadata.byteLength);

    this.key ??= await this.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const nonce = this.crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
    const ciphertext = new Uint8Array(await this.crypto.subtle.encrypt({
      name: "AES-GCM",
      iv: nonce,
      additionalData: draftAdditionalData(this)
    }, this.key, plaintext));

    await this.storage.put({
      id: this.storageKey,
      sessionId: this.sessionId,
      draftId: this.draftId,
      version: DRAFT_VERSION,
      endsAt: this.endedAt ?? expiresAt,
      keptUntil: (this.endedAt === null ? expiresAt : now) + RETENTION_MS,
      updatedAt,
      key: this.key,
      nonce,
      ciphertext
    });
  }

  // A server has one active session at a time
  // Drafts of a session that is still running belong to another server
  async available() {
    const now = this.now();
    const records = await keptDrafts(this.storage, now);

    return records
      .filter((record) => record.sessionId === this.sessionId
        || (record.endsAt <= now && !record.skippedBy?.includes(this.sessionId)))
      .sort((left, right) =>
        Number(right.sessionId === this.sessionId) - Number(left.sessionId === this.sessionId)
        || right.updatedAt - left.updatedAt
      );
  }

  async read(record) {
    const plaintext = new Uint8Array(await this.crypto.subtle.decrypt({
      name: "AES-GCM",
      iv: record.nonce,
      additionalData: draftAdditionalData(record)
    }, record.key, record.ciphertext));
    const archiveOffset = LENGTH_BYTES + new DataView(plaintext.buffer).getUint32(0);

    return {
      ...JSON.parse(decoder.decode(plaintext.subarray(LENGTH_BYTES, archiveOffset))),
      archiveBytes: plaintext.slice(archiveOffset)
    };
  }

  remove(record) {
    return this.storage.replace(record, null);
  }

  skip(record) {
    return this.storage.replace(record, { ...record, skippedBy: [...(record.skippedBy ?? []), this.sessionId] });
  }

  async clear() {
    await this.storage.delete(this.storageKey);
  }

  // A cancelled session ends before the expiry its drafts were saved with
  async endSession() {
    const now = this.now();

    for (const record of await this.storage.list()) {
      if (record.sessionId === this.sessionId && record.endsAt > now) {
        await this.storage.replace(record, { ...record, endsAt: now, keptUntil: now + RETENTION_MS });
      }
    }
  }
}

async function keptDrafts(storage, now) {
  const kept = [];

  for (const record of await storage.list()) {
    if (record.version === DRAFT_VERSION && record.keptUntil > now) {
      kept.push(record);
    } else {
      await storage.replace(record, null);
    }
  }

  return kept;
}

function indexedDbDraftStorage(indexedDb) {
  let databasePromise;
  const database = () => {
    databasePromise ??= openDatabase(indexedDb);
    return databasePromise;
  };

  return {
    async list() {
      const db = await database();
      return requestResult(db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll());
    },
    async put(record) {
      const db = await database();
      await transactionResult(db, "readwrite", (store) => store.put(record));
    },
    // Another tab can save newer work under the same id after the record was read
    async replace(record, next) {
      const db = await database();
      let changed = false;
      await transactionResult(db, "readwrite", (store) => {
        store.get(record.id).onsuccess = ({ target }) => {
          if (!sameDraftVersion(target.result, record)) {
            return;
          }

          changed = true;

          if (next) {
            store.put(next);
          } else {
            store.delete(record.id);
          }
        };
      });
      return changed;
    },
    async delete(id) {
      const db = await database();
      await transactionResult(db, "readwrite", (store) => store.delete(id));
    }
  };
}

// Every save uses a new nonce
function sameDraftVersion(stored, record) {
  if (!stored) {
    return false;
  }

  if (stored.nonce instanceof Uint8Array && record.nonce instanceof Uint8Array) {
    return stored.nonce.join() === record.nonce.join();
  }

  return stored.version === record.version && stored.updatedAt === record.updatedAt;
}

function openDatabase(indexedDb) {
  return new Promise((resolve, reject) => {
    const request = indexedDb.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Local draft storage could not be opened."));
    request.onblocked = () => reject(new Error("Local draft storage is blocked by another editor tab."));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error("Local draft storage failed."));
  });
}

function transactionResult(database, mode, operation) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    operation(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local draft storage failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local draft storage was cancelled."));
  });
}

function draftAdditionalData({ sessionId, draftId }) {
  return encoder.encode(`${AAD_PREFIX}:${sessionId}:${draftId}`);
}

function randomDraftId(cryptoImpl) {
  return encodeBase64Url(cryptoImpl.getRandomValues(new Uint8Array(16)));
}
