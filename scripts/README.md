# Scripts

Manual dev/audit tooling. None of these are invoked by CI or `package.json`
unless noted — they are run ad hoc: `bun scripts/<group>/<name>.ts`.

## Classification (Wave 12, 2026-12-07)

Every script carries one of four classes:

- **build tooling** — enforced by CI or package scripts; breaking these breaks the pipeline
- **measurement harness** — reusable performance/distribution benchmarks; keep maintained
- **diagnostic probe** — reusable game-health investigations for live balancing questions
- **one-off migration / stale artifact** — DELETED 2026-12-07: landed codemods
  (`codemod-wave7-presenters.py`), self-declared temporary repros (`tmp-desync-check.ts`),
  closed-investigation probes (aging-drift harnesses `probe-cpu*/probe-drift/probe-insitu/
  probe-nomapcopy/probe-updvol/probe-census/probe-riksize/probe-diet`, dup-boutid/conflict-write
  probes whose bugs are fixed), and accidentally committed run outputs
  (`probe-attrition-stdout.log`, `probe-attrition-results.txt`). Recoverable from git history
  if an investigation reopens.

## Audit & gates (referenced by tests/CI)

| Script                          | Purpose                                                                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit/audit-orphans.ts`        | Regenerates `.devin/audit/baseline-orphans.json` (unreferenced exports, orphan routes, unticked services, unused components). Consumed by `unreferenced-exports` / `orphan-audit` tests. |
| `audit/orphanTracker.ts`        | Renders the orphan baseline as CSV (`.devin/audit/orphan-tracker.csv`).                                                                                                                  |
| `audit/generate-orphan-catalog.ts` | Regenerates `.devin/audit/ORPHAN-CATALOG.md` from the baseline + the INTENTIONAL/GENUINE maps in `unreferenced-exports.test.ts`. Run after the baseline changes.                        |
| `audit/lib/sourceWalk.ts`       | Shared Bun.Glob-backed source walker (tsx/node fallback) used by every `scripts/audit/*` tool — segment-sorted to preserve ORPH-id scan order.                                             |
| `audit/engine-reviewer.ts`      | Static checker for removed-API reintroduction (e.g. `processHeyaFinances`) and unannotated world-builder writes. Wired as `tests/slow/audit/engineReviewerGate.test.ts`.                      |
| `measure/bench-pipelines.ts`    | Tick-pipeline benchmarks (S1 day / S2 week / S3 year). Run by `perf-gate.yml` via `bun`.                                                                                                      |
| `audit/perf-gate-check.ts`      | Compares a perf run against `docs/audit/perf-baseline.json`; fails on >15% regression. Seeds the baseline if missing.                                                                         |
| `audit/report-test-timings.ts`  | Regenerates the `docs/audit/test-timings.json` budget baseline (`bun run test:timings -- <suite>`).                                                                                           |
| `audit/measureFunctions.ts`     | AST function/const-object length measurement; source data for the `functionLengthBudget` ratchet test.                                                                                        |
| `audit/duplicateExports.ts`     | Flags the same export name defined in multiple modules (ambiguous re-export sources).                                                                                                       |
| `audit/purity-lint.sh`          | Greps engine hot paths for `Math.random`/`Date.now` purity violations. Referenced by `perf-gate.yml`.                                                                                         |
| `check-package-manager.mjs`     | `preinstall` hook — blocks non-bun installs.                                                                                                                                                |

## Diagnostics & measurement (manual)

| Script                                                                                              | Purpose                                                                                      |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `sim/determinism-double-run.ts`                                                                     | Runs the sim twice from one seed and diffs state — determinism repro.                        |
| `sim/diagnostic-25yr-sim.ts`                                                                        | 25-year diagnostic simulation run. Writes `simulation-results.json` + a zstd twin; records the run into `simulation-diagnostics.db` via `sim/lib/diagnosticsStore.ts` (Bun.sql — no-ops under tsx/node). |
| `sim/repro-year.ts`                                                                                 | Reproduces a specific sim year for debugging.                                                |
| `sim/yokozuna_sim.ts`                                                                               | Yokozuna promotion-path simulation probe.                                                    |
| `measure/verify-training-decay.ts`                                                                  | Verifies training decay curves against expected values.                                      |
| `measure/measure-kimarite-distribution.ts`                                                          | Kimarite outcome distribution census (`bun run measure:kimarite`).                           |
| `measure/measure-events.ts` / `measure/measure-growth.ts` / `measure/measure-rikishi.ts` / `measure/measure-breakdown.ts` | One-off simulation metric probes (event rates, stat growth, rikishi census, cost breakdown). |
| `sim/test-agents.ts`                                                                                | NPC-AI agent decision probe.                                                                 |
| `narrative/list-models.ts`                                                                          | Lists configured LLM models (narrative tooling).                                             |

## Narrative tooling (manual)

| Script                          | Purpose                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `narrative/bard-orchestrator.ts` | BardEngine domain generation orchestrator (see `.github/workflows/autonomous-narrative.yml`). |
| `narrative/analyzeNarrativeDeps.ts` | Narrative template dependency analysis.                                                       |
| `narrative/emitNarrativeModules.ts` | Emits narrative domain modules.                                                               |
| `audit/check-jsdoc.ts`          | JSDoc coverage checker.                                                                       |
| `audit/designScan.ts`           | Design-token/style scan.                                                                      |
| `measure/compare-engines.ts`    | Compares bout-physics engine variants (B+ review tooling).                                    |
| `audit/find-dead-test-subjects.ts` | Finds tests whose subjects no longer exist.                                                  |

## Remaining inventory by class

### Build tooling (CI-enforced)

| Script | Purpose |
| ------ | ------- |
| `audit/generate-architecture-baseline.ts` | Regenerates the canonical `docs/audit/architecture/` baseline artifacts. |
| `audit/perf-hotspots.ts` | Static perf-hotspot scanner (O(N·M) patterns, unmemoized derivations). |
| `check-package-manager.mjs` | `preinstall` hook — blocks non-bun installs. |

### Measurement harnesses (reusable)

| Script | Purpose |
| ------ | ------- |
| `measure/bench-training.ts` | Median wall-clock for applyWeeklyTraining. |
| `measure/measure-culture-overhead.ts` | Culture-system overhead measurement. |
| `measure/profile-culture-steady.ts` / `profile-phases.ts` / `profile-training.ts` | CPU profiles of steady-state culture, tick phases, training. |
| `measure/probe-bard-warnings.ts` | BardEngine preload verification probe (census re-verification harness). |
| `measure/probe-rng-volume.ts` | Boundary vs non-boundary day-cost sampler. |
| `measure/probe-save-roundtrip.ts` | Save-codec roundtrip integrity probe. |
| `measure/probe-seedrandom.ts` | seedrandom construction-cost microbench (4.61µs/instance baseline). |
| `measure/verify-training-determinism.ts` | Full-state training determinism check. |

### Diagnostic probes (reusable game-health)

| Script | Purpose |
| ------ | ------- |
| `sim/population-flow.ts` | Population pipeline flow diagnostic (15-year census). |
| `sim/probe-attrition.ts` / `probe-closure-causes.ts` / `probe-deferred-issues.ts` | Roster attrition and heya-closure diagnostics. |
| `sim/probe-foreign-pipeline.ts` / `probe-intake-funnel.ts` / `probe-promotion-funnel.ts` | Recruitment/promotion funnel diagnostics. |
| `sim/probe-fund-growth.ts` / `probe-kabu.ts` / `probe-orphans.ts` / `probe-rosters.ts` | Economy/roster health diagnostics. |
| `sim/probe-sanyaku-tenure.ts` / `probe-sekitori-trajectory.ts` / `probe-succession.ts` / `probe-unknown-champs.ts` / `probe-welfare.ts` | Ranking/succession/welfare diagnostics. |
| `sim/bisect-determinism.ts` | Bisects which simulated day first diverges (pairs with determinism-double-run). |
| `sim/check-callups.ts` / `check-lower-standings.ts` | Banzuke call-up/standings sanity checks. |
| `sim/foul-eyeball.ts` / `foul-rate.ts` | Kinjite/foul frequency diagnostics. |
| `sim/hof-check.ts` | Hall of Fame induction probe. |
| `sim/insolvency-probe.ts` / `intake-probe.ts` / `measure-attendance.ts` | Economy/intake/attendance probes. |
| `sim/yokozuna_sim.ts` | Yokozuna promotion-path probe. |

### Visual/asset tooling (manual)

| Script | Purpose |
| ------ | ------- |
| `avatar-compare.ts` / `avatar-contact-sheet.ts` / `avatar-polish-entities.ts` / `avatar-polish-gemini.ts` | Avatar rendering comparison and polish tooling. |
| `kesho-contact-sheet.tsx` / `kesho-polish-gemini.tsx` | Kesho-mawashi visual tooling. |

