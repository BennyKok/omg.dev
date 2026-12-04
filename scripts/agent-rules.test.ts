// Repository rules that used to live as prose in AGENTS.md. Each check here
// replaces a paragraph an agent had to read and remember. Keep every check
// fast and dependency free: CI runs this file without `bun install`.
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function scan(patterns: string[]): string[] {
  const out = new Set<string>();
  for (const pattern of patterns) {
    for (const file of new Glob(pattern).scanSync({ cwd: root })) {
      if (!file.includes("node_modules/")) out.add(file);
    }
  }
  return [...out].sort();
}

// Test files that still read a component's source text and match strings in
// it. They are converted as the code they cover is touched: render the
// component with web/src/test-support/render.tsx instead, then delete the
// file's entry here. Do not add entries.
const SOURCE_TEXT_TESTS_TO_CONVERT = new Set([
  "src/agents/backends/app-builder.test.ts",
  "src/native-deps.test.ts",
  "test/artifact-session-navigation.test.ts",
  "test/auth-popup.test.ts",
  "test/authenticated-artifact.test.ts",
  "test/auto-agent-list-payload.test.ts",
  "test/bare-surface-shell.test.ts",
  "test/bot-restart-wiring.test.ts",
  "test/bot-rotation-wiring.test.ts",
  "test/bots-roster-ux.test.ts",
  "test/inline-auth-recovery.test.ts",
  "test/native-artifact.test.ts",
  "test/rail-cursor-stability.test.ts",
  "test/rail-swipe-actions.test.ts",
  "test/restart-recovery-banner.test.ts",
  "test/session-actions.test.ts",
  "test/session-files-mobile.test.ts",
  "test/session-list-payload.test.ts",
  "test/session-rename.test.ts",
  "test/settings-rendering.test.ts",
  "test/settings-version-diagnostics.test.ts",
  "test/shipped-review.test.ts",
  "test/swipe-back-listeners.test.ts",
  "test/thread-rail-icons.test.ts",
  "test/transcript-row-pagination.test.ts",
  "test/usage-campfire-resets.test.ts",
  "web/src/bot-mention-wiring.test.ts",
  "web/src/chat-find-invariants.test.ts",
  "web/src/chat-height-invariants.test.ts",
  "web/src/lib/transcript-stick.test.ts",
  "web/src/message-copy-button-layout.test.ts",
  "web/src/mobile-bot-chat-navigation.test.ts",
  "web/src/mobile-copy-button.test.ts",
  "web/src/other-human-message-avatar.test.ts",
  "web/src/views/connectors-lazy.test.ts",
]);

function readsComponentSource(text: string): boolean {
  return /\b(readFileSync|Bun\.file)\b/.test(text) && /["'`][^"'`\n]*\.tsx["'`]/.test(text);
}

describe("tests exercise behavior, not source text", () => {
  const tests = scan([
    "src/**/*.test.{ts,tsx}",
    "web/src/**/*.test.{ts,tsx}",
    "test/**/*.test.{ts,tsx}",
    "scripts/**/*.test.ts",
    "packages/*/src/**/*.test.{ts,tsx}",
    "desktop/**/*.test.{ts,tsx}",
  ]).filter((file) => file !== "scripts/agent-rules.test.ts");
  const offenders = tests.filter((file) => readsComponentSource(read(file)));

  test("no new test reads a .tsx file to match strings in it", () => {
    const added = offenders.filter((file) => !SOURCE_TEXT_TESTS_TO_CONVERT.has(file));
    expect(
      added,
      "A source-text assertion cannot tell a refactor from a regression. Render the component instead: " +
        "import { mount } from web/src/test-support/render.tsx BEFORE the component, load the component " +
        "with `await import()`, then assert on ui.text() or ui.query(). Server wiring: call the handler or " +
        "hit the endpoint. A component that is not exported cannot be rendered: export it or move it to " +
        "web/src/components.",
    ).toEqual([]);
  });

  test("converted tests leave the to-convert list", () => {
    const stale = [...SOURCE_TEXT_TESTS_TO_CONVERT].filter((file) => !offenders.includes(file));
    expect(stale, "Remove these entries from SOURCE_TEXT_TESTS_TO_CONVERT in scripts/agent-rules.test.ts.").toEqual([]);
  });
});

describe("build and tool settings that agents used to be told about", () => {
  const webScripts = JSON.parse(read("web/package.json")).scripts as Record<string, string>;
  const rootScripts = JSON.parse(read("package.json")).scripts as Record<string, string>;

  test("the web dev server runs under Bun and web builds stay on Node", () => {
    expect(webScripts.dev).toStartWith("bun --bun vite");
    // Measured: a Bun web build was 5 s faster but doubled peak memory
    // (3.18 GB against 1.72 GB). Concurrent agents exhaust memory on this box.
    for (const [name, script] of Object.entries(webScripts)) {
      if (/vite build|\bbuild\b/.test(name) || script.includes("vite build")) {
        expect(script, `web script "${name}" must not run the build under bun --bun`).not.toContain("--bun");
      }
    }
  });

  test("the root typecheck builds its own prerequisites", () => {
    expect(rootScripts.typecheck).toContain("scripts/prepare-test-builds.ts");
    expect(rootScripts.test).toContain("scripts/prepare-test-builds.ts");
  });

  test("no script or workflow bypasses the TypeScript project configuration", () => {
    const sources = [
      ...Object.values(rootScripts),
      ...Object.values(webScripts),
      ...readdirSync(join(root, ".github/workflows")).map((file) => read(`.github/workflows/${file}`)),
    ];
    for (const source of sources) expect(source).not.toContain("--ignoreConfig");
  });

  test("dependency advisories are accepted only in scripts/audit-exceptions.json", () => {
    for (const file of readdirSync(join(root, ".github/workflows"))) {
      const commands = read(`.github/workflows/${file}`)
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("#"))
        .join("\n");
      expect(commands, `${file}: use scripts/audit-exceptions.json`).not.toMatch(/bun audit[^\n]*--ignore/);
    }
  });

  test("a deploy restart stops only the serve process, so live agent sessions survive", () => {
    expect(existsSync(join(root, "scripts/setup.sh"))).toBe(true);
    expect(read("scripts/setup.sh")).toMatch(/^KillMode=process$/m);
  });
});
