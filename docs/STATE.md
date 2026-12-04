# Current state

Read this first. The nightly librarian refreshes this file from merged pull
requests. Verify a fact in code before you depend on it.
Last refresh: 2026-12-04.

## Active work (last 14 days)

- **Dashboard**: the To-do tab and `omg_todo` use the same local list (#518).
- **Docs**: the accounts design records the To-do write routes that track
  who made a change (#526). STATE.md refreshes landed in #517, #519–#525,
  and #527–#532.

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
