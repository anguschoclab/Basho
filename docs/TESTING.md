# Testing Guide

Canonical reference for the test tiers, membership rules, and gates. Suite
sizes/timings below reflect `docs/audit/test-timings.json` (refresh:
`bun run test:timings -- <suite>`).

## The five tiers

| Tier           | Location / selector                                                               | Runner                                                                                      | Cadence                                                                                                          | Membership rule                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fast unit**  | `tests/unit/**` (plus any `*.test.ts(x)` under `src/`)                            | `bun run test` (`vitest.config.ts`: jsdom, `vmThreads`, `fileParallelism`, `fsModuleCache`) | every change / PR CI                                                                                             | ~1,010 files. Must not: import `child_process`, call `runAutoSim`, pair `generateInitialWorld` with `simulateEntireBasho`, require prior `bun run build`, or exceed the 10s per-file budget (target <2s) |
| **Slow gates** | `tests/slow/{audit,engine}/**`                                                    | `bun run test:slow` (`vitest.slow.config.ts`: serial, 600s timeout)                         | adhoc / nightly `slow-tests.yml` (parallel `slow-engine-sims` + `slow-audit-gates` jobs; audit job builds first) | spawns a subprocess (eslint/knip/madge/tsx/engine-reviewer), requires `bun run build` output, simulates months/years of game time, or scans the whole repo in a way that scales with repo growth         |
| **Perf**       | `tests/perf/**` (`*.perf.test.ts` convention)                                     | `bun run test:perf` (`vitest.perf.config.ts`)                                               | adhoc / nightly `perf-gate` job                                                                                  | timing-asserting benchmarks, not correctness gates                                                                                                                                                       |
| **E2E smoke**  | `tests/e2e/` matching `(golden-path\|reload-restore\|career-surface).e2e.test.ts` | `bun run test:e2e:smoke` (Playwright `smoke` project)                                       | PR gate + main pushes (`e2e.yml`, 15-min timeout)                                                                | golden-path browser flows, ~30–45s local                                                                                                                                                                 |
| **E2E soak**   | `tests/e2e/` matching `(full-basho-lifecycle\|year-of-bashos).e2e.test.ts`        | `bun run test:e2e:soak` (Playwright `soak` project)                                         | nightly + manual only (`if: schedule \|\| workflow_dispatch`, 25-min timeout)                                    | long-horizon browser lifecycles, ~8–10 min CI (~25 min measured on dev hardware)                                                                                                                         |

Vitest configs all exclude `e2e/**` and `**/*.e2e.test.ts`; the two systems
never overlap.

## Where a test belongs — the decision rule

Tier by **execution cost category**, not by what it tests:

- **Subprocess spawning** (anything importing `child_process` — eslint, knip,
  madge, tsx, engine-reviewer) → `slow/audit/`. Never `unit/`; the meta gate
  fails.
- **Requires `bun run build` artifacts** (reads `dist/`) → `slow/audit/`
  (the audit CI job builds first).
- **Long-horizon simulation** — `runAutoSim`, or `generateInitialWorld` +
  `simulateEntireBasho` together (real worldgen × full 15-day basho ≈ 1s+ per
  pairing), or multi-hundred-day `advanceDaysFast` → `slow/engine/`.
  `simulateEntireBasho`/`advanceDaysFast`/`generateInitialWorld` _alone_ on
  mock or small worlds are fine in `unit/`.
- **Whole-repo scans that scale with repo growth** (walk `src/` per entity,
  e.g. O(commands × files)) → `slow/audit/`. Single-pass fs/AST reads are fine
  in `unit/audit/` (they're how the structural gates work).
- **Timing assertions** (p50/p99 budgets) → `perf/`.
- **Browser flows** → `tests/e2e/`; filename decides the project (`golden-path` /
  `reload-restore` / `career-surface` → smoke; `full-basho-lifecycle` /
  `year-of-bashos` → soak). Specs matching neither pattern (e.g.
  `lens-charts.e2e.test.ts`) run only via a custom Playwright config —
  see `playwright.lens.config.ts` for the pattern.

**Combat tests** follow the same rule: per-bout sims on mock worlds
(`unit/engine/bout/`, ~98 files) are legitimately fast; whole-basho or
multi-basho sims on generated worlds are slow-tier; bout timing assertions
belong in `perf/`; browser-rendered lifecycle coverage is the e2e soak.

## Meta gates (`tests/unit/meta/`)

The suite polices itself — these run inside the fast suite:

- `noSubprocessInUnitTests` — bans `child_process` imports, `runAutoSim(`
  calls, and `generateInitialWorld`+`simulateEntireBasho` co-occurrence
  in `unit/`.
- `testTimingsBudget` — reads committed `docs/audit/test-timings.json`; fails
  if a fast file exceeds 10s measured, a baseline entry points at a
  moved/deleted file, or a fast file is unmeasured.
- `testTimeoutBudget` — bans per-test timeouts >5s in `unit/` (both
  `it("x", N)` and trailing `}, N);` forms) and `vitest.setTimeout` >30s
  anywhere.
- `factoryDiscipline` — new local entity factories outside the grandfathered
  allowlist fail; stale allowlist entries fail.
- `repoStructure` — target-architecture contract test guarding directory/module placement.
- `weakAssertionAudit` — bans assertion-free / `expect(true)`-only files.

## Timing baseline

`bun run test:timings -- <suite>` runs the suite with the JUnit reporter and
merges per-file durations (hook-inclusive — vitest's JSON reporter hides
`beforeAll` work) into `docs/audit/test-timings.json`. Suites: `fast`,
`slow`, `perf`, `e2e-smoke`, `e2e-soak`, `all`. Notes:

- Run `bun run build` before `--suite slow` (`bundleBudget` needs `dist/`).
- A mid-regen `testTimingsBudget` failure is expected and self-healing: the
  gate reads the stale committed file while the run rewrites it. The script
  warns "timings reflect a failing/partial run" but still writes; the next
  `bun run test` is green.
- Suites not run in an invocation keep their existing rows — but concurrent
  invocations can clobber each other (the file is read once at start). Run
  suites sequentially.
- jsdom setup cost is ~60–75% of single-file runs and disappears at suite
  scale — judge files by the committed baseline, not targeted runs.

## Current shape (Nov 2026 — refresh via `bun run test:timings -- all`)

| Suite     | Files | Tests  | Notes                                                                          |
| --------- | ----- | ------ | ------------------------------------------------------------------------------ |
| fast      | 1,010 | ~9,335 | ~54s+ file-time; count from last full `bun run test`                           |
| slow      | 17    | ~62    | serial; `determinismDoubleRun` + `missionDeterminism` added since Oct baseline |
| perf      | 5     | 14     |                                                                                |
| e2e-smoke | 3     | 4      | `career-surface` joined golden-path + reload-restore                           |
| e2e-soak  | 2     | 2      | `year-of-bashos` dominates at ~24.7m                                           |

Slow-tier inventory: subprocess audits (`lintStrictGate`, `knipGuard`,
`circularDependency`, `orphan-audit`, `engineReviewerGate`,
`determinismDoubleRun`), build-dependent (`bundleBudget`), long sims
(`simulationInvariants`, `advanceCalendarDays`, `yokozunaPromotionAutoSim`,
`yokozunaPresence`, `autoSimCoreLoop`, `headless-playthrough`,
`junYushoIdBug`, `TournamentSimulatorJunYusho`, `missionDeterminism`),
repo-scaling scans (`commandSurfaceCoverage`).

## Conventions

- Prefer shared helpers: `fsScan.ts` for fs walks, `MockFactory.ts` /
  `engine/utils.ts` (`mockRikishi`, `makeMockWorld`) for entities —
  `factoryDiscipline` enforces.
- Share expensive setup: if several `it`s assert on the same sim/scan result,
  compute once in `beforeAll` (see `headless-playthrough`, `orphan-audit`).
- Seeded RNG only — never `Math.random()` in engine code paths under test.
- Under `vmThreads`, `globalThis.window` is non-configurable — spy on window
  properties, never redefine `window` itself.

## Seam assertion discipline (player-facing and worker seams)

Player-facing seam tests must **observe the actual world/UI outcome** and
include a control that would fail under the historical wrong-entity /
wrong-argument defect class:

- **Exact payload assertions** — `onBoutClick(boutId)`, `navigate(path)`,
  `sendCommand(command)`, `dispatch(action)`, `postMessage(command)` are
  asserted with exact arguments, not `expect.any(...)`/`expect.anything()`.
  Where the historical defect was target confusion, add the wrong-target
  control: assert the handler was NOT called with the adjacent entity's id.
- **Worker command seams** — prefer `CommandResult` status/reason, exact
  world diffs (or explicit no-op evidence), and emitted `WorkerEvent`
  type/order. Do not treat internal `syncAndDigest` invocation as the
  behavioral contract unless synchronization internals are the point.
- **Logger/console seams** — assert exact formatted output:
  `console.error` receives `"[Context] message"` plus the data argument
  (`""` when none); spying `logger.error` instead asserts the raw
  (message, context, err) inputs. Pick one layer and assert it exactly.
- **Negative bare assertions** (`expect(x).not.toHaveBeenCalled()`) are
  retained only with companion evidence in the same test — unchanged state,
  a rejection result/reason, absent emitted events, or a positive control.
  A negative bare standing alone proves nothing.
