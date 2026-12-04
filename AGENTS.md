# Agent Instructions

This repository is the local omg.dev agent runtime: CLI, local web UI, MCP
server, sessions, worktrees, and agent adapters. It is local software since
v0.7.0 (2026-11-07): do not add omg Cloud sign-in, hosted apps, or calls to
omg.dev services without the owner's decision.

## Safety

- Do not deploy, publish, release, or modify external state unless delivery
  is part of the task. Never claim a deployment from a local build or push.
- `scripts/land-session.sh` lands a session: it pushes to `origin/main`, then
  builds and restarts the local service. Confirm the push first. Use
  `LFG_LAND_SKIP_RESTART=1` only when the task asks for a build with no deploy.
- Releases go through `scripts/tag-release.sh` only, after a user-facing
  `CHANGELOG.md` entry. Skip releases for docs, CI, refactors, and tests.
- Stop only the process IDs that you started. Never stop agent CLIs by name
  (`pkill`, `killall`): live managed sessions run the same binaries
  (2026-11-18, two Antigravity sessions killed).
- To see a web change, run `bun run dev` in `web/`. Do not build a production
  bundle locally or copy one over a running install: it peaks near 1.7 GB, and
  parallel agent builds have stalled this shared machine.
- Bind temporary servers to `127.0.0.1`. Never run the real agent CLIs from a
  test; point `PATH` at a fake.

## Checks

`bun test <path>`, `bun run test`, `bun run typecheck`, and
`cd web && bun x tsc --noEmit` for `web/src`.

Write user-facing text in ASD-STE100 Simplified Technical English.
