# Current state

Read this first. The nightly librarian refreshes this file from merged pull
requests. Verify a fact in code before you depend on it.
Last refresh: 2026-12-10.

## Active work (last 14 days)

- **Docs**: the accounts design lists the To-do write routes that record who
  made a change (#526). The nightly state refreshes landed in #524–#525 and
  #527–#538.

## Open pull requests

- In progress: none at refresh time.
- Stale (no update for 30+ days): none at refresh time.

## Where things are

- Local runtime safety rules and check commands are in `AGENTS.md`.
- The local CLI, server, lifecycle, and agent adapters are in `src/`.
- The local web UI is in `web/`. The desktop shell is in `desktop/`.
- The protocol and client libraries are in `packages/protocol/` and
  `packages/client/`.
- Device linking is in `src/devices/` and `docs/device-link.md`. Peer machines
  are in `src/peer-machines.ts`.
- Event hooks are in `src/events/`. Session plans are in `src/session-plan.ts`.
  The terminal panel is in `web/src/components/terminal-panel.tsx`.
- The separate `vibes` repository owns the hosted product, billing, and fleet.
- The remaining design and protocol documents are in `docs/`. Check their
  status against the code.
