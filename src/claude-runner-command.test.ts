import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PATHS } from "./config.ts";
import { claudeRunnerCommand, managedAisdkSessionArgv } from "./tmux.ts";

const dir = mkdtempSync(join(tmpdir(), "omg-runner-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the program behind a Claude session", () => {
  test("without OMG_CLAUDE_RUNNER it is the Bun runner", () => {
    const cmd = claudeRunnerCommand({});
    expect(cmd[0]).toBe(process.execPath);
    expect(cmd[1]).toEndWith("agents/backends/aisdk-session.ts");
  });

  test("an executable OMG_CLAUDE_RUNNER runs the Rust runner on this data folder", () => {
    const bin = join(dir, "subtract-server");
    writeFileSync(bin, "#!/bin/sh\n");
    chmodSync(bin, 0o755);
    expect(claudeRunnerCommand({ OMG_CLAUDE_RUNNER: bin })).toEqual([bin, "runner", "claude", "--data", PATHS.data]);
  });

  test("a path that is missing or not executable falls back to the Bun runner", () => {
    const plain = join(dir, "not-executable");
    writeFileSync(plain, "x");
    chmodSync(plain, 0o644);
    for (const bin of [plain, join(dir, "missing"), dir]) {
      expect(claudeRunnerCommand({ OMG_CLAUDE_RUNNER: bin })[1]).toEndWith("aisdk-session.ts");
    }
  });

  test("the session's own flags follow the program unchanged", () => {
    const argv = managedAisdkSessionArgv({ name: "lfg-abc123", cwd: "/w", model: "opus", sessionId: "s-1", claudeAccountId: "default" });
    const at = argv.indexOf("--session");
    expect(argv.slice(at)).toEqual(["--session", "s-1", "--model", "opus", "--cwd", "/w", "--managed-name", "lfg-abc123", "--claude-account", "default"]);
  });
});
