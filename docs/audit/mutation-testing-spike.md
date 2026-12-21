# Mutation-testing spike — stryker 10.1.1 validation results

Phase 5B spike, executed 2026-12-21. Verdict first, evidence after.

## Verdict: VIABLE with constraints

The toolchain works end-to-end on this repo — vmThreads, jsdom, path
aliases, and per-test coverage attribution all function inside the sandbox —
but shard-scale rollout must respect measured cost and three repo-specific
integration constraints discovered only by running it.

## Measured evidence

### Probe: `src/lib/sortUtils.ts` (24 lines, leaf module, 1 direct test file)

| Measurement | Value |
| ----------- | ----- |
| mutants generated | 33 |
| killed / survived / no-coverage | 24 / 8 / 1 |
| mutation score | 72.73% (75% covered) |
| wall time (two runs) | 104s, 103s — identical scores both runs (zero flake) |
| tests executed per mutant | 30.88 average |
| peak RSS (concurrency 2) | ~906MB |
| Node compatibility | v26.13.1 — no issues |

### Probe: `src/engine/core/rng.ts` (116 lines, core dependency) — REJECTED as probe

`vitest related` selects **68 test files** for rng.ts — its import graph
covers half the engine. The initial dry run timed out at 5 minutes (cold
sandbox transform cache, perTest coverage overhead). Cost-model conclusion:
core modules are the most expensive mutation targets; shard runtime
projections must be per-module, not per-shard-flat. This is exactly the
wrong first probe and the measurement is the point.

### End-to-end gate integration — VALIDATED

The real stryker JSON report (`schemaVersion 1.0`, files map, mutant
`status`/`mutatorName`/`location.start.line`) was fed unchanged into
`scripts/audit/check-mutation-gate.ts`: verdict **fail**, exit 1, with exact
per-mutant evidence (`sortUtils.ts:17 ConditionalExpression: Survived in
changed critical lines` ×8 + `NoCoverage` ×1). Zero format drift between
the contract-tested gate and real stryker output.

## Integration constraints discovered (each cost a failed run)

1. **Sandbox copying.** Stryker copies the project into `.stryker-tmp`
   sandboxes and does not exclude build artifacts: `dist-electron/` (1.2GB
   of symlinked macOS framework bundles) crashed copying outright
   (`ENOTSUP` on socket-like framework links); `dist/` adds 233MB.
   `ignorePatterns` covering artifact dirs is mandatory.
2. **Crashed sandboxes contaminate the worktree.** Leftover sandboxes
   contain full copies of the test suite; subsequent `bun run test` in the
   main tree executes them as stale duplicates that fail for environmental
   reasons. `.stryker-tmp/**` is now excluded in both `vitest.config.ts`
   and `vitest.mutation.config.ts`. Cleanup after crashed runs is still
   operator responsibility.
3. **Repo-state audit tests cannot run inside mutation sandboxes.** The
   quality ratchet compares against HEAD-pinned baselines; stale-docs and
   function-length audits scan the tree — all fail inside a sandbox for
   reasons orthogonal to any mutant, and none of them can kill a mutant in
   production logic anyway. `vitest.mutation.config.ts` excludes
   `tests/unit/meta/**` and `tests/unit/audit/**` for mutation runs. (One
   accidental benefit: the sandbox dry run acted as a full-suite canary and
   caught a real staleness-annotation violation the targeted verification
   had missed.)

## Checker evaluation — NOT viable as-is

The typescript checker fails during initialization: dry-run compilation
surfaces TS2883 inference-portability errors in `tests/helpers/routerMock.tsx`
and `tests/helpers/utils/electronMocks.ts` that `bun run type-check` never
reports (different compiler surface — the native tsgo-based gate vs the
checker's classic program compilation over test helpers). Enabling the
checker requires either annotating those helpers or scoping the checker
away from test files. Not blocking: the gate treats `CompileError` mutants
as checker-mode-aware, and running without a checker is the documented
operating mode until that is resolved.

## Config as validated

`stryker.config.mjs` + `vitest.mutation.config.ts` in the repo root:
- `coverageAnalysis: "perTest"` — attribution works (30 tests/mutant avg is
  the measured selectivity; broad consumer tests dominate the cost)
- `checkers: []` — see above
- `concurrency: 2` — 0.9GB peak RSS; higher concurrency untested
- `vitest.related: true` — selection works but follows the real import
  graph; wide-import modules are inherently expensive
- `timeoutMS: 20000, timeoutFactor: 2.5` — no timeouts observed in leaf probe

## First real test-quality signal

The probe itself produced actionable evidence — 8 surviving mutants in
`sortUtils.ts` lines 17–19: the undefined-placement ordering contract
("undefined values are treated as last in both ascending and descending
order") is not behaviorally pinned by `tests/unit/lib/sortUtils.test.ts`.
Mutating `return 1`/`return -1` polarity goes undetected. This is a genuine
test gap in a green suite — the first mutation-tested evidence in the
repo's history, and a template for what shard rollout will surface at scale.

## Rollout implications (for 5C)

1. Cost model: ~1.75 minutes for a 24-line leaf with light import graph.
   Engine modules (tick shard: 58 production modules, far larger, deeper
   graphs) extrapolate to hours per full shard — CI design must be
   per-module incremental (changed-lines gating), exactly as the Phase 5A
   gate tooling assumes. Full-shard runs are nightly-material at best.
2. The incremental path is the only path: `run-mutation-shard.ts --diff`
   + `check-mutation-gate.ts` observe-only rollout first, exactly as
   planned.
3. Flake rate zero across two runs — but n=2; the rollout should track
   timeout/retry statistics honestly rather than assume.
4. Memory at concurrency 2 is ~0.9GB; shared CI runners with 7GB can host
   concurrency 4-6, but measure before raising.
