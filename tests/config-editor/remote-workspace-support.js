import { zipSync } from "fflate";
import {
  deriveRemoteEditorSecrets,
  encryptRemotePayload,
  REMOTE_PAYLOAD_KIND,
  sha256Hex
} from "../../src/assets/scripts/config-editor/remote-session-crypto.js";
import { switchEditorMode } from "./editor-test-support.js";

const encoder = new TextEncoder();
const HOUR = 60 * 60 * 1_000;

export function linkSeed(start = 0) {
  return Buffer.from(Array.from({ length: 32 }, (_, index) => start + index)).toString("base64url");
}

export async function mockRemoteWorkspace(context, {
  seed = linkSeed(),
  now = Date.now(),
  files = { "config.yml": "enabled: true\n" },
  result = null
} = {}) {
  const { id: sessionId, key } = await deriveRemoteEditorSecrets(seed);
  const manifest = encoder.encode(JSON.stringify({
    protocol: 1,
    pluginVersion: "1.17.27.1",
    files: await Promise.all(Object.entries(files).map(async ([path, source]) => ({
      path,
      sha256: await sha256Hex(encoder.encode(source))
    }))),
    capabilities: {
      schematicDirectories: [],
      outpostPageDirectories: []
    }
  }));
  const encrypt = async (sources, kind, revision) => {
    const entries = Object.entries(sources).map(([path, source]) => [path, encoder.encode(source)]);
    const archive = zipSync({ ...Object.fromEntries(entries), "kingdomsx-editor.json": manifest });
    return Buffer.from(await encryptRemotePayload(archive, { sessionId, key, kind, revision }));
  };
  const payloads = {
    "payloads/original": await encrypt(files, REMOTE_PAYLOAD_KIND.original, 0),
    "payloads/result/1": result && await encrypt(result, REMOTE_PAYLOAD_KIND.result, 1)
  };
  const expiresAt = now + HOUR;
  const snapshot = {
    type: "session",
    protocol: 1,
    sequence: 2,
    state: "ready",
    resultRevision: 0,
    expiresAt
  };
  const mutations = [];
  const sockets = [];

  await context.routeWebSocket(`**/socket/editor/v1/sessions/${sessionId}`, (socket) => {
    sockets.push(socket);
  });
  await context.route(`**/api/editor/v1/sessions/${sessionId}**`, async (route) => {
    const request = route.request();
    const payload = Object.keys(payloads).find((path) => request.url().endsWith(`/${path}`));

    if (request.method() !== "GET") {
      mutations.push(request.url());
    }

    if (request.method() === "GET" && payloads[payload]) {
      await route.fulfill({ status: 200, contentType: "application/octet-stream", body: payloads[payload] });
      return;
    }

    const uploadedRevision = request.url().match(/\/payloads\/result\/(\d+)$/);

    if (request.method() === "PUT" && uploadedRevision) {
      snapshot.state = "result_ready";
      snapshot.resultRevision = Number(uploadedRevision[1]);
      snapshot.sequence += 1;
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snapshot) });
  });

  return {
    expiresAt,
    link: `/editor#s/v1/${seed}`,
    mutations,
    snapshot,
    notify(changes) {
      Object.assign(snapshot, changes, { sequence: snapshot.sequence + 1 });
      sockets.forEach((socket) => socket.send(JSON.stringify(snapshot)));
    }
  };
}

export async function editCode(page, source) {
  await switchEditorMode(page, "source");
  await page.locator("[data-source-editor] .cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(source);
}

export async function persistedDrafts(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("kingdomsx-editor");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const records = database.transaction("remote-drafts", "readonly").objectStore("remote-drafts").getAll();
      records.onerror = () => reject(records.error);
      records.onsuccess = () => {
        database.close();
        resolve(records.result.map(({ key, ...record }) => record));
      };
    };
  }));
}
