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

### Critical-path probe: `src/engine/tick/conditionTick.ts` (55 lines, bout-affecting engine logic) — the deliberate-mutant validation

The plan's 5C smoke requirement — prove the runner kills deliberate
mutations in critical-path logic, not just theoretically — is satisfied
with measured evidence:

| Measurement | Value |
| ----------- | ----- |
| mutants generated | 38 |
| **killed** | **30** |
| survived | 8 |
| wall time | 172s |
| direct behavioral test | `tests/unit/engine/bout/conditionMultiplier.test.ts` |

Cost model is now two-point anchored: 104s for a 24-line leaf with a tight
graph vs 172s for a 55-line engine module with one direct test. Engine
modules cost ~1.7x the leaf baseline even with narrow fan-out — wide-graph
modules (the rng rejection) are far worse. Per-module incremental gating is
non-negotiable.

Survived-mutant signal here is real test-quality evidence too: 8 survivors
concentrate in the condition arithmetic at lines 35–38 — the recovery-rate
decay arithmetic is not polarity-pinned. A second genuine gap in a green
suite.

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

## Remediation loop closure (2026-12-21, same day as spike)

The two gaps the spike surfaced were remediated test-first and re-measured —
the first full mutation-remediation cycle in the repo:

| Module | Before | After | Evidence |
| ------ | ------ | ----- | -------- |
| `src/lib/sortUtils.ts` | 72.73% (8 survivors) | **100.00% (0 survivors, 33/33 killed)** | direct comparator-sign pins per orientation — sort-level integration could never pin these because V8's sort does not invoke the comparator for every pair orientation |
| `src/engine/tick/conditionTick.ts` | 78.9% (8 survivors) | **97.37% (1 survivor)** | exact-arithmetic pins replaced direction-only inequalities (`toBeLessThan` passes under operator-swap mutants); the untested `banzuke_reveal` branch pinned separately. Final survivor documented below |

Remediation cost: small. Both fixes were test-only — production logic was
correct in both cases; the gaps were purely behavioral pinning. Total
remediation runtime including verification mutation runs: under 15 minutes.
This is the cost model the rollout should expect per gap cluster.

### Accepted-equivalent residual — conditionTick line 43 `ConditionalExpression: true`

The final survivor replaces the `pre_basho || banzuke_reveal` condition with
`true`. Since `CyclePhase` is a closed 5-member union exhausted by the
preceding branches, the condition is always true for any type-conforming
input that reaches it — the mutant is equivalent within the type contract.
It is distinguishable only under corrupted runtime input (an unknown phase
would incorrectly recover at the slow rate). Left **unsuppressed**
deliberately: a `ConditionalExpression` suppression at that line would mask
the non-equivalent `false` mutant sharing the same mutator+line, trading a
cosmetic zero for a real blind spot. Accepted residual, documented here —
the gate's observe-only rollout carries it as known-equivalent inventory.

## Worker-shard validation run — false-positive cost measurement (2026-12-22, run 51042136533)

First shard-scale measurement: worker shard (13 modules), 33m40s wall —
2.6min/module, matching the spike's ~3min engine-module model. 1,663 mutants:
818 killed, **546 survived, 296 no-coverage**, 2 timeout, 1 runtime error.
Mutation score 60.0%.

### Survivor structure (mutator distribution)

| Mutator | Count | Structural verdict |
| ------- | ----- | ------------------ |
| ConditionalExpression | 169 | mixed — guard-clause negative paths are genuine gaps; payload ternaries are noise |
| StringLiteral | 106 | **systematic noise** — payload/log string exactness is deliberately unpinned (bard owns wording) |
| ObjectLiteral | 54 | same noise class |
| LogicalOperator | 54 | genuine — gate-clause boundary coverage |
| ArrowFunction | 48 | mixed — noop-callback positions |
| BooleanLiteral/EqualityOperator/BlockStatement/other | 115 | mostly genuine branch-coverage signal |

### The measurement that matters for stage 3

**29% of survivors (160/546) are structural noise** — StringLiteral +
ObjectLiteral mutations in payload assembly. The worker shard is
wiring-shaped code: command handlers gate, delegate to services, and
assemble payloads. Wiring correctness is integration-tested end-to-end, so
per-branch mutants survive systematically even where coverage is adequate
for the layer's actual risk. Evidence examples: `economy.ts` myoseki gate
mutants survive because negative-path tests are thin — but the impact side
re-validates with invariant throws, so worst case is a loud crash not
corruption (defense-in-depth dampens severity); `engine.worker.ts:73`
rejection-reason ternary survives because exact message-payload shape is
marginal behavioral surface.

**No-coverage is 17.8%** (296/1663) — worker command modules have large
genuinely untested surfaces, concentrated in recruitment (73 nocov),
meta (66), heya (48).

### Stage-3 design consequences (measured, not speculative)

1. **The worker shard is the wrong shard for PR gating.** Its survivor
   profile is dominated by wiring noise; gating PRs on it would tax every
   payload-touching change. Gate shards should be algorithmic — bout,
   economy-logic (src/engine/economy not worker/commands/economy.ts),
   tick pipeline phases — where survivors represent behavioral divergence.
2. **Mutator-class filtering is mandatory for gate-blocking verdicts.**
   StringLiteral/ObjectLiteral survivors must not block — they are
   noise in this architecture by design. The gate library needs a
   mutator-allowlist for blocking (ConditionalExpression, LogicalOperator,
   EqualityOperator, ArithmeticOperator, BlockStatement) with the rest
   observe-only.
3. **Cost model validated**: bootstrap per shard is hours for the big
   shards (tick ~2.4h, bout ~2.5h, presenter ~3.4h at 2.6min/module) —
   survivable in observe-only weekly rotation with incremental cache;
   NOT survivable per-PR. PR gating must use mutation ranges on changed
   lines only (the designed 5D mechanism), never whole files.
4. Survivor density (~40% of covered mutants) means even range-scoped PR
   gating will produce survivors on most algorithmic PRs initially — the
   remediation-or-suppress policy (5E) will be exercised immediately.
   Recommend stage 3 pilot on ONE algorithmic shard (bout physics) with
   mutator filtering before any expansion.
