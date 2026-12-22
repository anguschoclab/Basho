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
- `testQualityRatchet` — per-file scanner metrics (`toBeDefined`,
  negative-bare/cardinality-only invocation assertions, `as never`,
  double assertions, `invocationAnyMatcher`, …) may never exceed the
  committed `docs/audit/test-quality-baseline.json` values. Improvement
  is always legal; regression is not. See the ratchet workflow below.
- `invocationAssertions` / `invocationClassification` — contract tests
  for the invocation-assertion extractor and the classification overlay
  (`docs/audit/invocation-classification-overlay.json`) that records,
  per `file::test::callee`, whether a cardinality/negative assertion is
  companion-backed, a legitimate zero-arg contract, or review-needed.
  Stale overlay keys fail loudly.
- `explicitAnyEnforcement` — proves `no-explicit-any` fires inside test
  files (blanket exemption removed) and not on centralized boundary
  helpers.
- `mutationGate` / `mutationShards` / `mutationSuppression` — contract
  tests for the mutation-testing tooling (see below).
- `testFactoryCensus` — contract tests for the factory-census scanner
  that backs the factory-architecture migration.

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
| fast      | 1,351 | 12,474 | count from committed `test-timings.json`                                       |
| slow      | 15    | 75     | serial                                                                         |
| perf      | 5     | 14     |                                                                                |
| e2e-smoke | 7 specs | —    | golden-path, reload-restore, career-surface, workstream-features, search-oyakata, cultural-flow, interactive-bout |
| e2e-soak  | 3 specs | —    | full-basho-lifecycle, year-of-bashos, jsa-ui-spotcheck; `year-of-bashos` dominates |

Playwright membership beyond the table: separate `mobile`
(mobile-viewport) and `lens` (lens-charts) projects exist outside
smoke/soak — check `playwright.config.ts` `testMatch` for the exact
project membership before moving a spec.

Slow-tier inventory: subprocess audits (`lintStrictGate`, `knipGuard`,
`circularDependency`, `orphan-audit`, `engineReviewerGate`,
`determinismDoubleRun`), build-dependent (`bundleBudget`), long sims
(`simulationInvariants`, `advanceCalendarDays`, `yokozunaPromotionAutoSim`,
`yokozunaPresence`, `autoSimCoreLoop`, `headless-playthrough`,
`junYushoIdBug`, `TournamentSimulatorJunYusho`, `missionDeterminism`),
repo-scaling scans (`commandSurfaceCoverage`).

## Conventions

- Prefer shared helpers: `fsScan.ts` for fs walks, `factoryCore.ts` /
  (`createRikishiFixture`, `createWorldFixture`, …) for entities —
  `factoryDiscipline` enforces, and its ratchet bans the sunset legacy facades.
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
## Test-quality ratchet — exact regeneration workflow

`bun run test:quality` scans the worktree and compares per-file metrics
against `docs/audit/test-quality-baseline.json`. Any metric increase is a
failure; decreases bake in only when you intentionally regenerate.

**The HEAD-pinning rule:** in a shared dirty tree, regenerating with
`test:quality:update` scans the worktree — including foreign in-flight
files. If a foreign file's uncommitted improvement is baked into the
baseline, CI (which scans the committed file) fails. When regenerating,
pin entries for files you do not own to their exact HEAD-scanned values
(use `scanTestQualitySource` from `scripts/audit/lib/testQualityScanner.ts`
over `git show HEAD:<path>` content — never regex approximations), then
verify the ratchet diff outside the foreign dirty set is empty.

## Canonical factory architecture

One canonical construction core plus a compatibility facade — see
`docs/audit/test-factory-architecture-decision.md` for the census
evidence. Rules for new tests:

- Construct entities with `tests/helpers/utils/factoryCore.ts`
  (`createRikishiFixture`, `createHeyaFixture`, `createWorldFixture`,
  `createBashoFixture`, …) — the canonical core. Do not hand-roll entity
  literals — `factoryDiscipline` fails new local factories outside the
  allowlist, and its ratchet bans the deleted legacy facades.
- Override through `mergeFixture` (`tests/helpers/utils/fixtureOverrides.ts`)
  semantics: plain objects deep-merge; arrays/Maps/Sets/class instances
  replace wholesale; explicit `undefined` clears; bases are never mutated.
  Write minimal patches — only the subfields your test actually changes.
- `makeUIRikishi` is the canonical presenter-layer fixture.

## Seam-helper inventory

| Helper | Purpose |
| ------ | ------- |
| `mergeFixture` | canonical override algebra (deep-merge plain objects, atomic replace otherwise) |
| `assertDefined` | narrowing for logically-required values — prefer over `!` when the value must exist |
| `malformedInput<T>(partial, "reason")` | the ONLY honest way to lie at external seams (malformed payloads, foreign input); the reason string is mandatory |
| `mockWorker` / `mockWorkerGlobal` | worker seams for command-path tests |
| `makeUIRikishi` | complete presenter DTO fixture |
| `domStubs` | canonical DOM stubs: oversized `File` without 128MB allocation, `createObjectURL`, canvas 2D context, `ResizeObserver` |

Documented seams are enumerated in `docs/audit/test-type-erasure-floor.md`.

## Invocation assertion discipline

- **Exact payload evidence beats shape matchers.** `expect.any(...)`/
  `expect.anything()` in invocation assertions is scanner-flagged
  (`invocationAnyMatcher` is zero and ratcheted). Capture the argument
  and assert `toBeInstanceOf(...)` plus exact payload equality instead.
- **Cardinality-only assertions** (`toHaveBeenCalledTimes(1)` with no
  argument evidence) are legitimate ONLY for zero-arg callbacks — the
  classification overlay records them as such after callee-arity
  verification. Arg-carrying callees need exact-args upgrades.
- **Negative companions**: a bare `not.toHaveBeenCalled()` requires
  companion evidence in the same test — unchanged state, a rejection
  reason, absent emitted events, or a positive/polarity-paired control.
- **RTL existence assertions**: prefer role/text queries that fail when
  absent over `queryBy*` + `toBeDefined`/`toBeTruthy`. `toBeDefined` is
  a ratcheted scanner metric — new uses must beat the baseline, which
  they cannot.

## Mutation testing (rollout in progress)

Tooling lives in `scripts/audit/` (`run-mutation-shard.ts`,
`check-mutation-gate.ts`, libs `mutationShards`/`mutationGate`/
`mutationSuppression`), contract-tested in `tests/unit/meta/mutation*`.
Shards: worker, tick, bout, economy, presenter. The gate semantics:

- Survived/NoCoverage mutants on changed critical lines fail; killed and
  timeout pass. RuntimeError fails closed. Pending/unknown statuses are
  loud errors — an incomplete run can never pass silently. Empty diffs
  skip explicitly (never vacuously green); a missing incremental baseline
  is observe-only so rollout never starts false-red.
- Suppressions use inline `// stryker-disable-next-line <Mutator> :
  <reason>` — the reason is mandatory, mutator names are validated, and
  block disable/restore forms must pair. File-wide unexplained
  suppression is a defect.
- The stryker dependency spike (runner config, checker-mode cost, runtime
  budget) is pending; `run-mutation-shard.ts` refuses to invoke stryker
  until `stryker.config.mjs` exists. Engineers do not need to run local
  shards yet — this section is the contract the spike will validate.
