---
name: system-surfacing
description: Audit the codebase end-to-end for systems that are built but unwired, wired but unsurfaced, or surfaced but unusable — every engine system should trace from a tick phase or worker command through StateImpact/events into presenters/projections and out to a route with honest UX. Use whenever checking whether a feature actually reaches the player, hunting dead services/exports/write-only state/orphaned modules, verifying a new system is fully integrated before shipping, reviewing whether NPC/engine activity is visible to the player, or answering questions like "is X shown anywhere?", "does anything call Y?", "can the player actually use this?", "is this data rendered or just stored?". Wraps the *-surface audit tests, route-reachability, commandSurfaceCoverage, orphan/unreferenced-export gates, and the ORPHAN-CATALOG into a trace → classify → fix → verify workflow that regenerates docs/audit/surfacing-audit.md.
---

# System Surfacing Audit — wired → surfaced → usable

Every engine system must survive three layers before it counts as a feature. A failure at any layer is a different bug class with a different fix — classify before fixing.

## The three layers

**L1 — Wired (engine → runtime).** The system has a production call chain to a runtime entry: a tick phase (`src/engine/tick/phases/phase0*_*.ts` — daily/weekly/monthly/yearly pipelines), a worker command handler (`src/engine/worker/commands/{lifecycle,recruitment,governance,heya,economy,meta}.ts` under `COMMAND_HANDLERS` in `src/engine/worker/engine.worker.ts`), `boutResolver`, `SimulationRunner`, or another live caller. Evidence gates: `unreferenced-exports` (ORPH-XXXX tracker), `orphan-gaps`, `dead-service-wiring`, `knipGuard` (slow), `.devin/audit/ORPHAN-CATALOG.md` + the `orphanCatalogFreshness` gate, `circularDependency`.

**L2 — Surfaced (state → player-visible data).** World fields are read through `src/presenters/` — `selectors.ts` (`createSelector`), `projections/`, `uiModels.ts`, `uiDigest.ts`. Components and pages may **not** import `@/engine/**` (`importBoundary` gate — only `@/engine/types` and `@/engine/holiday` are exempt), so data must arrive via presenter DTOs (`dtoCompleteness` audits DTO field coverage). Engine activity must emit events through `logEngineEvent`/`EventBus.*` whose categories land in the digest/news feed (`event-log-categories`, the `*-surface` tests, `aiSurfacing.contract` for NPC activity). And no write-only state: a world field that is written but never read anywhere is a leak, not a feature (precedent: `world.matchmakingOverride` — serialized, zero consumers).

**L3 — Usable (UI → player).** A route exists in `src/app/routes.tsx` and is reachable via `src/components/layout/sidebarConfig.ts` or in-page navigation (`route-reachability` gate). The page renders real state — honest values, no fabricated chrome (that's the `ui-honesty-audit` skill's lane — hand off dishonest-but-wired UI to it). Loading/empty/error states are handled; a11y is covered by `accessibilityAudit`, `dialogAccessibilityGuard`, `pageHeaderConsistency`. Every `EngineCommand` has a dispatch site — a handler with no dispatch is dead surface area (`commandSurfaceCoverage`, slow suite).

## Procedure

### 1. Inventory

Enumerate the audit surface:

- `src/engine/` domain dirs (~40 — `fd -t d -d 1 . src/engine`)
- Tick phases — `ls src/engine/tick/phases/`
- `EngineCommand` union — `src/engine/worker/types.ts`
- Event categories — `event-log-categories` names the expected set
- `docs/audit/architecture/subsystem-service-map.md` as the canonical starting row-set (still re-verify generated rows before destructive action)

### 2. Trace

Per system, trace the full vertical slice:

```text
mutation (service/phase/handler) → StateImpact / worldField / event
  → presenter selector / projection / digest
    → page / component
      → route / sidebar entry
```

Grep the world-field name and event types through `src/presenters`, `src/components`, `src/pages`. A chain break at any step is the finding — record which layer it died at.

### 3. Run the gates

```bash
bun run test -- tests/unit/audit                    # fast audit suite (16 *-surface tests + structural gates)
```

Full sweeps also need the slow gates (requires `bun run build` first):

```bash
bun run test:slow -- commandSurfaceCoverage orphan-audit knipGuard
```

Regenerate the orphan catalog after deleting/wiring orphans:

```bash
bun scripts/audit/generate-orphan-catalog.ts
```

### 4. Classify + fix

| Verdict | Meaning | Fix owner |
| --- | --- | --- |
| fully-surfaced | chain complete | — |
| wired-unsurfaced | data exists, player can't see it | `curator` agent territory (surface existing data) |
| unwired | orphan module/export | wire it or delete it — register an ORPH id; `mason` agent territory |
| surfaced-dishonest | wired and rendered, but values lie | `ui-honesty-audit` skill / `polish` agent |
| surfaced-unreachable | rendered but no route/nav | add route/sidebar entry; `polish` agent |
| player-blind | NPC/engine activity emits no player-visible event | canonical event + feed row (aiSurfacing contract) |
| ux-incomplete | reachable but missing loading/empty/error/a11y | `polish` agent |

New levers go through the `add-engine-command` skill path (handler + dispatch site — or `commandSurfaceCoverage` fails). Read paths go through presenters — never let a component import engine internals. ORPH ids are append-only in `.devin/audit/orphan-tracker.csv` — reuse ids, never renumber.

### 5. Report — `docs/audit/surfacing-audit.md`

Regenerate a living snapshot (don't accumulate dated copies):

```markdown
# System Surfacing Audit

> Generated YYYY-MM-DD by the `system-surfacing` skill. Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

| Domain / system | L1 wired | L2 surfaced | L3 usable | Verdict | Evidence | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| economy/MochikyukinService | phase05 | EconomyPage | /office/finances | fully-surfaced | economy-surface.test.ts | — |
| npc/TacticalCoordinator | none | — | — | unwired | zero prod importers | mason |
| … | | | | | | |
```

## Traps

- Use `docs/audit/architecture/wiring-inventory.md`, `subsystem-service-map.md`, and `worker-command-surface.md` as the canonical baseline. Copies under `docs/audit/archive/` are point-in-time historical snapshots — never treat them as current truth.
- **Written ≠ surfaced.** `updateWorldField` + `builder.logEvent` proves writes, not reads — hunt consumers before calling a system surfaced.
- A handler registered in `COMMAND_HANDLERS` but with zero `sendCommand(`/`postMessage(` call sites outside `engine/worker/` is dead surface (commandSurfaceCoverage's exact check) — wire the UI or delete the command.
- Pre-game routes (`/main-menu`, `/new-game`, `/settings`) and redirect routes are legitimately absent from the sidebar — `route-reachability` encodes the exceptions; don't flag them.
- Barrels were deliberately deleted (`engine/index.ts` and ~12 others) — absence of an `index.ts` re-export is not an unwired finding; check real imports.
- TOOL-class modules (`src/engine/simulation/` autosim harnesses, `scripts/`) are intentionally unwired to the app — classify TOOL, not orphan.
