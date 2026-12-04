# Agent Instructions

## Project responsibility

This repository owns the local omg.dev agent runtime: the CLI, local web UI,
MCP server, session lifecycle, worktrees, project records, agent adapters, and
local artifacts. The hosted product, billing, account data, and Firecracker
fleet belong in the `vibes` repository. The native iOS and Android client was
removed on 2026-11-05. `app-blocker` is a different product.

omg.dev is local software since v0.7.0 (2026-11-07). It runs on the owner's
computer only: no omg Cloud sign-in, hosted apps, cloud builds, paid media
tools, embedding in app.omg.dev, or calls to omg.dev services. Do not add
them back without the owner's decision.

## Context

- Read `docs/STATE.md` first. It records current work and stale pull requests.
- `docs/archive/` is history, not current truth.
- Do not explore the whole repository to learn the project. Use this file,
  `docs/STATE.md`, and the nearest document.
- `/home/dev/repos/lfg` can lag `origin/main`. Read code from `origin/main` or
  a fresh worktree. Use an isolated worktree when the active checkout is dirty.
- Treat one user outcome as one task. Do not add nearby cleanup or features.
- Keep one owner for lifecycle state, persistence, events, and cleanup. Extend
  that owner instead of adding a second source of truth. Update all consumers
  when you change a protocol or persistent shape, and keep migrations backward
  compatible unless the task permits a breaking change.

## Safety

- Do not deploy, publish, release, or modify external state unless delivery
  is part of the task.
- Bind temporary servers to `127.0.0.1`. Stop them before you finish.
- Stop only the process IDs that you started. Never stop agent CLIs by name
  (`pkill -f "agy acp"`, `pkill -x agy`, `killall codex`): live managed
  sessions run the same binaries. On 2026-11-18 a debugging `pkill` killed two
  idle Antigravity sessions.
- Never point a test at the real agent CLIs installed on this machine. Point
  `PATH` or the agent path override at a fake.

## Verification

- Focused test: `bun test <path>`. Full suite: `bun run test`.
- Type check: `bun run typecheck`. It does not cover `web/`; run
  `cd web && bun x tsc --noEmit` too when you change `web/src`.
- Dependency audit: `bun run audit`. Chat ingestion smoke test:
  `bun run chat:smoke`.
- Run the full suite and type checks sequentially, and only before delivery
  when a change crosses subsystems. Use a real `bun install` in each worktree;
  never share or symlink `node_modules`.
- Test components by rendering them with `web/src/test-support/render.tsx`,
  not by reading their source. `scripts/agent-rules.test.ts` enforces this.
- A test that waits for another process or a timer must wait for the result,
  not a fixed delay. Each test file runs in its own worker and must set up its
  own globals. After you add or slow down a test file, run
  `bun run test:timings` and commit `test-timings.json`.
- Do not build the web bundle (`bun run build:packages`, `vite build`) to check
  your work; they are delivery steps and use up to 1.7 GB each. To see a change
  in a browser, run `bun run dev` in `web/`. Never call `tsc` with
  `--ignoreConfig`.
- Measure worktree disk with one `du` over the parent directory. Bun hardlinks
  packages, so per-worktree sums overcount about tenfold.
- If a check cannot run, report the exact reason and the unverified risk.

## Delivery

- Implementation complete means the code and focused checks are complete.
  Delivery complete means the requested commit, push, release, or deployment
  is complete. Never claim a deployment from a local build or push.
- Monitor only the workflows that your delivery triggered.
- Report changed behavior, verification, delivery state, and remaining risk.
- `scripts/land-session.sh` lands a session: it rebases, pushes to
  `origin/main`, builds the local main checkout, and restarts the service.
  Confirm the push first. The restart does not interrupt live agent sessions
  (`KillMode=process`), so do not warn that it does. Use
  `LFG_LAND_SKIP_RESTART=1` only when the task asks for a build with no deploy.
- After a user-visible change lands, evaluate a release. Skip it for docs, CI,
  refactors, tests, or scripts. To release: check
  `git log --oneline $(git describe --tags --abbrev=0)..origin/main`, add a
  user-facing entry at the top of `CHANGELOG.md`, then run
  `scripts/tag-release.sh` (`minor` or `major` only when needed). It needs a
  clean, current `main`; the release workflow waits for approval.
- Accept a dependency advisory only in `scripts/audit-exceptions.json`.

## Reporting style

Write user-facing text in ASD-STE100 Simplified Technical English: one idea
per sentence, short sentences, simple verbs, no contractions. Keep commands,
paths, identifiers, and error text unchanged. This does not apply to code,
comments, commit messages, or quoted source text.
