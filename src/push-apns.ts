// Direct APNs push for native apps that talk to this server without Expo:
// today the Subtract iPhone app (dev.omg.subtract-code.ios). The omg phone app
// keeps using Expo's relay (push-native.ts); this is the same fan-out, sent
// straight to Apple with the team's token-auth key, so no third party sits in
// between and no Expo project is needed.
//
// CONFIG (server environment; push is off until all three are set):
//   OMG_APNS_KEY_FILE  path to the AuthKey_<id>.p8 file (mode 600)
//   OMG_APNS_KEY_ID    the key's 10-character id
//   OMG_APNS_TEAM_ID   the Apple team that owns the key
// The key never leaves this process: the app only ever gets notifications.
//
// TOKENS. Each install registers { token, bundle, env, server, user }. `env`
// is which Apple service the build talks to: "sandbox" for development-signed
// builds, "production" for TestFlight and the App Store. `server` is the
// address the phone uses for this server, echoed back in every payload so the
// app opens the chat on the right server. Apple answering that a token is gone
// (410, BadDeviceToken, Unregistered, DeviceTokenNotForTopic) drops it.
//
// USER SCOPING mirrors push.ts and push-native.ts: a targeted notification goes
// only to tokens bound to that user.
//
// IN-APP. The payload carries the session id. While the app is open it does
// not show the system banner: it shows its own, quieter one, and none at all
// for the chat already on screen. That is decided on the phone.

import { createPrivateKey, createSign, type KeyObject } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import http2 from "node:http2";
import { join } from "node:path";
import { PATHS } from "./config.ts";
import type { PushNotification } from "./push.ts";
import { alertFor } from "./push-native.ts";

export type ApnsEnv = "sandbox" | "production";

export type ApnsToken = {
  token: string;
  bundle: string;
  env: ApnsEnv;
  /** The server's address as the phone knows it. */
  server?: string | null;
  user?: string | null;
  updatedAt: number;
};

const dir = () => join(PATHS.data, "push");
const tokensPath = () => join(dir(), "apns-tokens.json");
const MAX_TOKENS = 200;

const TOKEN_RE = /^[0-9a-f]{64,200}$/;
const BUNDLE_RE = /^[A-Za-z0-9.-]{3,155}$/;

export async function listApnsTokens(): Promise<ApnsToken[]> {
  const f = Bun.file(tokensPath());
  if (!(await f.exists())) return [];
  try {
    const rows = JSON.parse(await f.text());
    return Array.isArray(rows) ? (rows as ApnsToken[]) : [];
  } catch {
    return [];
  }
}

async function writeApnsTokens(rows: ApnsToken[]) {
  await mkdir(dir(), { recursive: true });
  await Bun.write(tokensPath(), JSON.stringify(rows, null, 2));
}

/** Register or refresh one install. Returns why not, or null when saved. */
export async function saveApnsToken(input: unknown): Promise<string | null> {
  const b = (input ?? {}) as Record<string, unknown>;
  const token = typeof b.token === "string" ? b.token.toLowerCase() : "";
  if (!TOKEN_RE.test(token)) return "malformed token";
  const bundle = typeof b.bundle === "string" ? b.bundle : "";
  if (!BUNDLE_RE.test(bundle)) return "malformed bundle";
  const env: ApnsEnv = b.env === "production" ? "production" : "sandbox";
  const server = typeof b.server === "string" && b.server.length <= 300 ? b.server : null;
  const user = typeof b.user === "string" && b.user.length <= 200 ? b.user : null;
  const rows = (await listApnsTokens()).filter((r) => r.token !== token);
  rows.push({ token, bundle, env, server, user, updatedAt: Date.now() });
  rows.sort((a, z) => z.updatedAt - a.updatedAt);
  await writeApnsTokens(rows.slice(0, MAX_TOKENS));
  return null;
}

export async function removeApnsToken(token: string): Promise<void> {
  const t = token.toLowerCase();
  const rows = await listApnsTokens();
  if (rows.some((r) => r.token === t)) await writeApnsTokens(rows.filter((r) => r.token !== t));
}

// ---- Apple ------------------------------------------------------------------

type Creds = { key: KeyObject; keyId: string; teamId: string };
let creds: Creds | null | undefined;
let jwt: { value: string; at: number } | null = null;

async function loadCreds(): Promise<Creds | null> {
  if (creds !== undefined) return creds;
  const file = process.env.OMG_APNS_KEY_FILE;
  const keyId = process.env.OMG_APNS_KEY_ID;
  const teamId = process.env.OMG_APNS_TEAM_ID;
  if (!file || !keyId || !teamId) return (creds = null);
  try {
    creds = { key: createPrivateKey(await readFile(file)), keyId, teamId };
  } catch (e) {
    console.warn(`[push-apns] cannot read the APNs key: ${e instanceof Error ? e.message : String(e)}`);
    creds = null;
  }
  return creds;
}

/** For tests. */
export function resetApnsForTest() {
  creds = undefined;
  jwt = null;
}

export function apnsConfigured(): boolean {
  return !!(process.env.OMG_APNS_KEY_FILE && process.env.OMG_APNS_KEY_ID && process.env.OMG_APNS_TEAM_ID);
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Apple wants the token refreshed between 20 and 60 minutes. */
function providerToken(c: Creds, now = Date.now()): string {
  if (jwt && now - jwt.at < 40 * 60_000) return jwt.value;
  const head = b64({ alg: "ES256", kid: c.keyId });
  const body = b64({ iss: c.teamId, iat: Math.floor(now / 1000) });
  const sig = createSign("sha256").update(`${head}.${body}`).sign({ key: c.key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  jwt = { value: `${head}.${body}.${sig}`, at: now };
  return jwt.value;
}

const HOSTS: Record<ApnsEnv, string> = {
  sandbox: "https://api.sandbox.push.apple.com",
  production: "https://api.push.apple.com",
};

function sessionOf(url?: string): string | null {
  if (!url) return null;
  try {
    return new URL(url, "https://omg.invalid").searchParams.get("session");
  } catch {
    return null;
  }
}

/** The JSON Apple delivers. Exported for tests. */
export function apnsPayload(n: PushNotification, row: Pick<ApnsToken, "server">) {
  const alert = alertFor(n);
  const session = sessionOf(n.url);
  return {
    aps: {
      alert,
      sound: "default",
      ...(n.tag ? { "thread-id": n.tag } : {}),
      ...(n.requireInteraction ? { "interruption-level": "time-sensitive" } : {}),
    },
    ...(session ? { session } : {}),
    ...(n.url ? { url: n.url } : {}),
    ...(row.server ? { server: row.server } : {}),
    ...(n.agent ? { agent: n.agent } : {}),
  };
}

const GONE = new Set(["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic", "ExpiredToken"]);

type Sent = { token: string; status: number; reason?: string };

function sendAll(env: ApnsEnv, c: Creds, rows: ApnsToken[], n: PushNotification): Promise<Sent[]> {
  return new Promise((resolve) => {
    const out: Sent[] = [];
    let client: http2.ClientHttp2Session;
    try {
      client = http2.connect(HOSTS[env]);
    } catch (e) {
      console.warn(`[push-apns] cannot reach Apple: ${e instanceof Error ? e.message : String(e)}`);
      return resolve(out);
    }
    let left = rows.length;
    const done = () => {
      if (--left > 0) return;
      client.close();
      resolve(out);
    };
    const timer = setTimeout(() => {
      client.destroy();
      resolve(out);
    }, 15_000);
    client.on("error", (e) => {
      console.warn(`[push-apns] connection failed: ${e.message}`);
      clearTimeout(timer);
      resolve(out);
    });
    client.on("close", () => clearTimeout(timer));
    for (const row of rows) {
      const req = client.request({
        ":method": "POST",
        ":path": `/3/device/${row.token}`,
        authorization: `bearer ${providerToken(c)}`,
        "apns-topic": row.bundle,
        "apns-push-type": "alert",
        "apns-priority": "10",
        ...(n.tag ? { "apns-collapse-id": n.tag.slice(0, 64) } : {}),
      });
      let status = 0;
      let data = "";
      req.setEncoding("utf8");
      req.on("response", (h) => (status = Number(h[":status"]) || 0));
      req.on("data", (d) => (data += d));
      req.on("end", () => {
        let reason: string | undefined;
        try {
          reason = data ? (JSON.parse(data).reason as string) : undefined;
        } catch {}
        out.push({ token: row.token, status, reason });
        done();
      });
      req.on("error", () => done());
      req.end(JSON.stringify(apnsPayload(n, row)));
    }
  });
}

/** Fan one notification out to every registered install (or that user's). Never throws. */
export async function notifyApnsAll(opts: { user?: string | null; notification?: PushNotification } = {}): Promise<void> {
  if (!opts.notification) return;
  let rows = await listApnsTokens();
  if (opts.user) rows = rows.filter((r) => r.user === opts.user);
  if (!rows.length) return;
  const c = await loadCreds();
  if (!c) return;
  const gone: string[] = [];
  for (const env of ["sandbox", "production"] as const) {
    const these = rows.filter((r) => r.env === env);
    if (!these.length) continue;
    for (const s of await sendAll(env, c, these, opts.notification)) {
      if (s.status === 200) continue;
      if (s.status === 410 || (s.reason && GONE.has(s.reason))) gone.push(s.token);
      else console.warn(`[push-apns] Apple refused a notification: ${s.status} ${s.reason ?? ""}`);
    }
  }
  if (gone.length) {
    const left = (await listApnsTokens()).filter((r) => !gone.includes(r.token));
    await writeApnsTokens(left);
  }
}
