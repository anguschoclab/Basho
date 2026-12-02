# System Surfacing Audit

> Generated 2026-12-01 by the `system-surfacing` skill — **baseline seeded at skill creation; a full sweep has not yet been run.** Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

## Legend

Layers: **L1 wired** (production call chain to tick phase / `COMMAND_HANDLERS` / boutResolver / presenters) · **L2 surfaced** (state/events reach `src/presenters/` or the digest/feed) · **L3 usable** (route + nav + honest UX).

Verdicts: `fully-surfaced` · `wired-unsurfaced` (curator) · `unwired` (mason) · `surfaced-dishonest` (ui-honesty-audit/polish) · `surfaced-unreachable` (polish) · `player-blind` (aiSurfacing contract) · `ux-incomplete` (polish) · `TOOL` (intentionally unwired harness).

## Sweep pending

Run the `system-surfacing` skill to populate the matrix: inventory `src/engine/` domain dirs + tick phases + `EngineCommand` union, then trace each system through the L1→L2→L3 slice and classify. Use the canonical architecture baseline as the starting row-set: `docs/audit/architecture/wiring-inventory.md`, `docs/audit/architecture/subsystem-service-map.md`, `docs/audit/architecture/worker-command-surface.md`, plus `.devin/audit/ORPHAN-CATALOG.md`. Older inventory copies under `docs/audit/archive/` are historical evidence only.

## Known precedent rows (from prior audits — re-verify)

| Domain / system | L1 wired | L2 surfaced | L3 usable | Verdict | Evidence | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| `world.matchmakingOverride` | written | none | — | write-only state | `governance/services/PoliticalFavorsService.ts` — serialized, zero consumers | curator/mason |
