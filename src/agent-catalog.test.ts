import { describe, expect, test } from "bun:test";
import {
  accessibleModelsForAgent,
  CODEX_AISDK_MODELS,
  CODEX_MODELS,
  curateCursorModels,
  curateOpenCodeModels,
  defaultModelForAgent,
  defaultModelForCatalogItem,
  discoveredModelsOrFallback,
  hasConnectedModelAccount,
  isAllowedModelForAgent,
  listModelCatalog,
  MODEL_OPTIONS,
  modelsForAgent,
  OPENCODE_MODELS,
} from "./agent-catalog.ts";

test("offers the current Codex models", () => {
  for (const id of ["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.1-sol", "gpt-6-astra", "gpt-6.1-terra", "gpt-6-sol", "gpt-6-luna"]) {
    expect(CODEX_MODELS).toContain(id);
    expect(CODEX_AISDK_MODELS).toContain(id);
  }
  expect(CODEX_MODELS[0]).toBe("gpt-6.3-astra");
});

// The harness resolves each alias to the newest release of its family, so
// the picker offers no pinned version that a new release would leave behind.
test("Claude pickers offer only the floating aliases", async () => {
  const { CLAUDE_MODELS, AISDK_MODELS } = await import("./agent-catalog.ts");
  for (const models of [CLAUDE_MODELS, AISDK_MODELS, modelsForAgent("claude"), modelsForAgent("aisdk")]) {
    expect(models).toEqual(["opus", "fable", "sonnet", "haiku"]);
  }
});

// A session, auto agent or API call saved with a full id keeps working.
test("a full Claude id is still accepted though the picker does not offer it", () => {
  for (const agent of ["claude", "aisdk"] as const) {
    expect(isAllowedModelForAgent(agent, "claude-opus-5-5")).toBe(true);
    expect(isAllowedModelForAgent(agent, "claude-fable-5-1")).toBe(true);
    expect(isAllowedModelForAgent(agent, "claude-haiku-4-5-20251001")).toBe(true);
    expect(isAllowedModelForAgent(agent, "claude-opus-5-5; rm -rf /")).toBe(false);
    expect(isAllowedModelForAgent(agent, "gpt-6.2-sol")).toBe(false);
  }
});

test("the Codex default is the first model Codex lists, not a pinned id", () => {
  expect(defaultModelForCatalogItem("codex", ["gpt-7-sol", "gpt-6.2-sol"], false)).toBe("gpt-7-sol");
  expect(defaultModelForCatalogItem("codex-aisdk", ["gpt-7-sol", "gpt-6.2-sol"], false)).toBe("gpt-7-sol");
  expect(defaultModelForCatalogItem("codex", [], false)).toBe(MODEL_OPTIONS.codex.defaultModel);
});

const DISCOVERED = [
  "openai/gpt-5.3-codex-spark",
  "openai/gpt-5.4",
  "openai/gpt-5.4-fast",
  "openai/gpt-5.4-mini",
  "openai/gpt-5.5",
  "openai/gpt-5.5-fast",
  "openai/gpt-5.6",
  "openai/gpt-5.6-luna",
  "openai/gpt-5.6-sol",
  "openai/gpt-5.6-sol-pro",
  "openai/gpt-5.6-terra",
  "openai/gpt-5.6-terra-fast",
  "opencode/nemotron-3.5-lightning-free",
  "opencode/future-coder-free",
  "opencode-go/kimi-k3",
  "opencode-go/kimi-k2.7-code",
  "sakana/fugu",
];

describe("curateOpenCodeModels", () => {
  test("surfaces ChatGPT/Codex models ahead of the go catalog", () => {
    const out = curateOpenCodeModels(DISCOVERED);
    expect(out.slice(0, 4)).toEqual([
      "openai/gpt-5.6-sol",
      "openai/gpt-5.6-terra",
      "openai/gpt-5.6-luna",
      // The newest plain flagship, not a pinned older one.
      "openai/gpt-5.6",
    ]);
    expect(out).toContain("openai/gpt-5.4-mini");
    expect(out).toContain("openai/gpt-5.3-codex-spark");
  });

  test("adds the newest plain flagship without fast/pro variants", () => {
    const out = curateOpenCodeModels(DISCOVERED);
    expect(out).toContain("openai/gpt-5.6");
    expect(out).not.toContain("openai/gpt-5.6-sol-pro");
    expect(out).not.toContain("openai/gpt-5.5-fast");
  });

  test("keeps the existing go families after the openai block", () => {
    const out = curateOpenCodeModels(DISCOVERED);
    expect(out.indexOf("openai/gpt-5.6-sol")).toBeLessThan(out.indexOf("opencode-go/kimi-k3"));
    expect(out).toContain("sakana/fugu");
  });

  test("retains every dynamic credential-free OpenCode model", () => {
    const out = curateOpenCodeModels(DISCOVERED);
    expect(out).toContain("opencode/nemotron-3.5-lightning-free");
    expect(out).toContain("opencode/future-coder-free");
  });

  test("falls back to family curation when no openai models are discovered", () => {
    expect(curateOpenCodeModels(["opencode-go/kimi-k3", "openrouter/whatever"])).toEqual([
      "opencode-go/kimi-k3",
    ]);
  });

  test("keeps every model from an authenticated custom provider", () => {
    const models = [
      ...DISCOVERED,
      "zai-coding-plan/glm-5.2",
      "zai-coding-plan/glm-5.3",
      "zai-coding-plan/glm-5.3-highspeed",
    ];
    const out = curateOpenCodeModels(models, ["zai-coding-plan"]);
    expect(out.filter((model) => model.startsWith("zai-coding-plan/"))).toEqual([
      "zai-coding-plan/glm-5.2",
      "zai-coding-plan/glm-5.3",
      "zai-coding-plan/glm-5.3-highspeed",
    ]);
  });
});

function codingAgent(
  key: "claude" | "aisdk" | "codex" | "codex-aisdk" | "opencode" | "pi",
  accountConnected: boolean,
) {
  return {
    key,
    label: key,
    visible: true,
    status: {
      configured: true,
      accountConnected,
      omgCapabilityAccess: "mcp" as const,
      checks: [],
      instructions: [],
      canAutoSetup: false,
      canLoginInTerminal: false,
      setupRunning: false,
    },
  };
}

describe("OpenCode catalog default", () => {
  test("offers every credential-free anonymous model as the cold fallback", () => {
    // Before the first successful `opencode models` run the picker renders this
    // list verbatim. It must not under-report OpenCode Zen's free tier: a
    // one-entry fallback made new accounts believe a single free model existed.
    expect(OPENCODE_MODELS.length).toBeGreaterThan(1);
    for (const model of OPENCODE_MODELS) expect(model).toMatch(/^opencode\/.+-free$/);
    expect(OPENCODE_MODELS).toContain("opencode/nemotron-3.5-lightning-free");
    expect(MODEL_OPTIONS.opencode.defaultModel).toBe("opencode/nemotron-3.5-lightning-free");
    expect(defaultModelForAgent("opencode")).toBe("opencode/nemotron-3.5-lightning-free");
  });

  test("an anonymous box launches the best free model discovery offers, never a retired one", () => {
    // The set a fresh omg.dev Computer discovered on 2026-09-05. No
    // nemotron-3.5-lightning-free; the first entry is the retired model.
    const computer = [
      "opencode/deepseek-v4-flash-free",
      "opencode/hy3-free",
      "opencode/mimo-v2.5-free",
      "opencode/nemotron-3-ultra-free",
      "opencode/north-mini-code-free",
    ];
    expect(defaultModelForCatalogItem("opencode", computer, false)).toBe("opencode/mimo-v2.5-free");
    // A retired model is not offered at all.
    expect(curateOpenCodeModels(computer)).not.toContain("opencode/deepseek-v4-flash-free");
    expect(curateOpenCodeModels(computer)).toContain("opencode/hy3-free");
    // A catalog with only unknown free models still launches one of them.
    expect(defaultModelForCatalogItem("opencode", ["opencode/deepseek-v4-flash-free", "opencode/hy3-free"], false)).toBe("opencode/hy3-free");
  });

  test("an anonymous box launches the configured free default, not the first discovered free model", () => {
    // models.dev still lists deepseek-v4-flash-free ahead of the working
    // models, and OpenCode answers every call to it with a server error.
    const discovered = [
      "opencode/deepseek-v4-flash-free",
      "opencode/laguna-s-2.1-free",
      "opencode/nemotron-3.5-lightning-free",
      "opencode/claude-opus-4-8",
    ];
    expect(defaultModelForCatalogItem("opencode", discovered, false)).toBe(
      "opencode/nemotron-3.5-lightning-free",
    );
    // Without the configured default on offer, the first free entry still wins.
    expect(defaultModelForCatalogItem("opencode", ["opencode/laguna-s-2.1-free", "opencode/x"], false)).toBe(
      "opencode/laguna-s-2.1-free",
    );
  });

  test("keeps every cold-fallback model selectable for an anonymous account", () => {
    expect(accessibleModelsForAgent("opencode", [...OPENCODE_MODELS], false)).toEqual([
      ...OPENCODE_MODELS,
    ]);
  });

  test("replaces stale fallback providers with successful live discovery", () => {
    expect(discoveredModelsOrFallback(
      ["opencode-go/deepseek-v4-flash"],
      { ok: true, models: ["opencode/nemotron-3.5-lightning-free"] },
    )).toEqual(["opencode/nemotron-3.5-lightning-free"]);
  });

  test("uses the safe fallback only when live discovery is unavailable", () => {
    expect(discoveredModelsOrFallback(
      OPENCODE_MODELS,
      { ok: false, models: [] },
    )).toEqual([...OPENCODE_MODELS]);
  });

  test("selects a live free model when no user-owned account is connected", () => {
    const opencode = listModelCatalog([codingAgent("opencode", false)]).find(
      (item) => item.key === "opencode",
    );
    expect(opencode?.defaultModel).toMatch(/^opencode\/.+-free$/);
    expect(opencode?.models).toContain(opencode?.defaultModel);
  });

  test("shows only credential-free OpenCode models before account setup", () => {
    expect(accessibleModelsForAgent("opencode", DISCOVERED, false, [], true)).toEqual([
      "opencode/nemotron-3.5-lightning-free",
      "opencode/future-coder-free",
    ]);
  });

  test("keeps discovered provider models after account setup", () => {
    expect(accessibleModelsForAgent("opencode", DISCOVERED, true, [], true)).toEqual(DISCOVERED);
  });

  // The bug this pins: a connected Claude account is not an OpenCode
  // credential. It used to unlock the whole OpenCode catalog anyway, so a box
  // whose `opencode` had never been signed into offered openai/* and
  // opencode-go/* — models that fail the moment they launch — and hid the free
  // Zen models it could actually run.
  // The bug this pins: an OpenCode Go subscriber with no Claude or Codex
  // account got the free Zen tier forever. Their key was connected and the
  // catalog held every paid model; this gate still reported the box as
  // anonymous, because `opencode` was missing from ACCOUNT_OWNED_AGENT_KEYS.
  //
  // It only reproduced on a box running OpenCode ALONE. Anywhere Claude or
  // Codex was also signed in the gate passed for the wrong reason, which is
  // why it survived so long.
  //
  // Asserted on the gate itself, NOT through listModelCatalog: that path reads
  // the running box's discovery cache, so on a box holding only free models
  // the assertion passes with or without the fix and pins nothing.
  test("an OpenCode credential alone counts as a connected account", () => {
    expect(hasConnectedModelAccount([codingAgent("opencode", true)])).toBe(true);
  });

  test("an unconnected OpenCode box is still anonymous", () => {
    expect(hasConnectedModelAccount([codingAgent("opencode", false)])).toBe(false);
  });

  test("does not let another agent's account unlock OpenCode's paid providers", () => {
    expect(accessibleModelsForAgent("opencode", DISCOVERED, true, [], false)).toEqual([
      "opencode/nemotron-3.5-lightning-free",
      "opencode/future-coder-free",
    ]);
  });

  test("keeps the free default when only a Claude account is connected", () => {
    const opencode = listModelCatalog([
      codingAgent("aisdk", true),
      codingAgent("opencode", false),
    ]).find((item) => item.key === "opencode");
    expect(opencode?.defaultModel).toMatch(/^opencode\/.+-free$/);
    for (const model of opencode?.models ?? []) expect(model).toMatch(/^opencode\/.+-free$/);
  });

  test.each(["claude", "aisdk", "codex", "codex-aisdk"] as const)(
    "keeps the authenticated default for a connected %s account",
    (key) => {
      const opencode = listModelCatalog([codingAgent(key, true), codingAgent("opencode", true)]).find(
        (item) => item.key === "opencode",
      );
      expect(opencode?.defaultModel).toBe("opencode/nemotron-3.5-lightning-free");
    },
  );

  test("does not treat OpenCode's installed runtime as a user-owned account", () => {
    const opencode = listModelCatalog([codingAgent("opencode", true)]).find(
      (item) => item.key === "opencode",
    );
    expect(opencode?.defaultModel).toMatch(/^opencode\/.+-free$/);
  });
});

// Cursor ships Grok under its own `cursor-` prefix. Curation used to match only
// /^grok-\d/, so when Cursor renamed these ids every Grok build was discovered
// and then silently dropped: `cursor-agent models` returned 14 variants and the
// picker offered none of them. Nothing failed — the family just disappeared,
// which is the failure mode worth pinning.
const CURSOR_DISCOVERED = [
  "auto",
  "composer-2.5",
  "gpt-5.6-sol-high",
  "cursor-grok-4.5-low",
  "cursor-grok-4.5-high",
  "cursor-grok-4.5-high-fast",
  "cursor-grok-4.6-low",
  "cursor-grok-4.6-medium",
  "cursor-grok-4.6-high",
  "cursor-grok-4.6-high-fast",
  "cursor-grok-4.6-xhigh",
  "grok-4.7-low",
  "grok-4.7-medium",
  "grok-4.7-high",
  "grok-4.7-high-fast",
  "grok-4.7-xhigh",
  "grok-4.7-xhigh-fast",
];

describe("curateCursorModels", () => {
  test("surfaces Cursor's prefixed Grok builds", () => {
    expect(curateCursorModels(CURSOR_DISCOVERED.filter((model) => !model.startsWith("grok-4.7")))).toContain(
      "cursor-grok-4.6",
    );
  });

  test("offers exactly one Grok entry, the newest", () => {
    const grok = curateCursorModels(CURSOR_DISCOVERED).filter((model) => /grok/.test(model));
    expect(grok).toEqual(["grok-4.7"]);
  });

  test("still matches an unprefixed grok id", () => {
    expect(curateCursorModels(["auto", "grok-4.6-high"])).toContain("grok-4.6");
  });

  test("collapses thinking/fast variants into one base per family", () => {
    const out = curateCursorModels(CURSOR_DISCOVERED);
    for (const model of out) expect(model).not.toMatch(/-(fast|xhigh|high|medium|low)$/);
  });
});

test("grok catalog defaults to Grok 4.7 and keeps the fast variant", async () => {
  const { GROK_MODELS, defaultModelForAgent, listModelCatalog } = await import("./agent-catalog.ts");
  expect(GROK_MODELS[0]).toBe("grok-4.7");
  expect(GROK_MODELS).toContain("grok-4.7-build-fast");
  expect(defaultModelForAgent("grok")).toBe("grok-4.7");
  const grok = listModelCatalog().find((item) => item.key === "grok");
  expect(grok?.defaultModel).toBe("grok-4.7");
  expect(grok?.thinkingLevels).toEqual(["low", "medium", "high", "xhigh"]);
  expect(grok?.thinkingLevelsByModel?.["grok-4.7"]).toEqual(["low", "medium", "high", "xhigh"]);
  expect(grok?.thinkingLevelsByModel?.["grok-4.5"]).toEqual(["low", "medium", "high"]);
});

// omg.dev is local software: the omg agent runs only the owner's own models.
test("omg agent lists only the owner's custom models, and none in an empty home", async () => {
  const savedHome = process.env.HOME;
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const emptyHome = mkdtempSync(join(tmpdir(), "omg-catalog-home-"));
  process.env.HOME = emptyHome;
  try {
    expect(modelsForAgent("omg")).toEqual([]);
    expect(defaultModelForAgent("omg")).toBe("");
    expect(isAllowedModelForAgent("omg", "omg/omg/auto")).toBe(false);
  } finally {
    process.env.HOME = savedHome;
    rmSync(emptyHome, { recursive: true, force: true });
  }
});

test("Codex defaults follow the preferred catalog model", () => {
  expect(MODEL_OPTIONS.codex.defaultModel).toBe(CODEX_MODELS[0]);
  expect(MODEL_OPTIONS["codex-aisdk"].defaultModel).toBe(CODEX_AISDK_MODELS[0]);
});
