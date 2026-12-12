// Shared launch policy for the runtime and browser. Explicit model choices win.
// Keep provider aliases where supported; update versioned defaults with the catalog.
export const AGENT_DEFAULT_MODELS = {
  claude: "opus",
  aisdk: "opus",
  codex: "gpt-6.3-astra",
  "codex-aisdk": "gpt-6.3-astra",
  grok: "grok-4.7",
  cursor: "auto",
  fx: "auto",
  muse: "muse-spark-1.2",
  deepseek: "deepseek-v4-flash",
  devin: "adaptive",
  // "default" keeps the model the signed-in Google account selects in Antigravity.
  antigravity: "default",
  hermes: "nousresearch/hermes-4-405b",
  opencode: "opencode/nemotron-3.5-lightning-free",
  // The omg agent runs the owner's custom models (~/.omg/models.json); the
  // catalog picks the first one, so there is no fixed default.
  omg: "",
  jcode: "auto",
  pi: "sonnet",
  copilot: "claude-sonnet-4.5",
};
