import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PATHS } from "./config.ts";
import { apnsPayload, listApnsTokens, notifyApnsAll, removeApnsToken, saveApnsToken } from "./push-apns.ts";

const old = PATHS.data;
let root: string;
const tok = (c: string) => c.repeat(64);

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "push-apns-"));
  PATHS.data = root;
});
afterAll(async () => {
  PATHS.data = old;
  await rm(root, { recursive: true, force: true });
});

test("registering checks the token and bundle, and replaces the same install", async () => {
  expect(await saveApnsToken({ token: "nope", bundle: "dev.omg.subtract-code.ios" })).toBe("malformed token");
  expect(await saveApnsToken({ token: tok("a"), bundle: "bad bundle!" })).toBe("malformed bundle");
  expect(await saveApnsToken({ token: tok("A"), bundle: "dev.omg.subtract-code.ios", env: "production", server: "https://dev-next.example" })).toBeNull();
  expect(await saveApnsToken({ token: tok("a"), bundle: "dev.omg.subtract-code.ios", env: "weird" })).toBeNull();
  const rows = await listApnsTokens();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ token: tok("a"), env: "sandbox", server: null });
  await removeApnsToken(tok("A"));
  expect(await listApnsTokens()).toEqual([]);
});

test("the payload names the session and the server, and keeps the alert short", () => {
  const p = apnsPayload(
    { title: "Fix the build", body: "Done. The build passes now and everything else is a much longer story that goes on.", url: "/?session=abc123", tag: "session-abc123" },
    { server: "https://dev-next.example" },
  );
  expect(p).toMatchObject({ session: "abc123", server: "https://dev-next.example", aps: { alert: { title: "Fix the build", body: "Done." }, "thread-id": "session-abc123" } });
});

test("without a configured key nothing is sent and nothing throws", async () => {
  delete process.env.OMG_APNS_KEY_FILE;
  await saveApnsToken({ token: tok("b"), bundle: "dev.omg.subtract-code.ios" });
  await notifyApnsAll({ notification: { title: "x" } });
  expect(await listApnsTokens()).toHaveLength(1);
});
