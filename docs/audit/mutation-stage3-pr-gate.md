# Mutation-testing stage 3 — blocking incremental PR gate (pilot: bout shard)

D20, executed 2026-12-24. Verdict first, evidence after.

## Verdict: gate implemented, wired blocking from day one — first-run cost measured, first remediation cycle complete

The incremental PR gate is fully implemented and contract-tested: blocking
mutator-class filtering, changed-lines-only mutation scoping, unified-diff
parsing, exit-code algebra with an explicit annotated-skip path, and the
workflow itself (actionlint-clean). First-run cost is now MEASURED on the
bout shard's most central module (below): minutes-scale confirmed against
the spike's ~2.5h full-shard extrapolation, and the first live exercise
produced exactly the actionable signal the gate exists for — two blocking-
class survivors on D18's own integrator, remediated with a single pinning
test the same day. Remaining open evidence: the first CI-PR-triggered run
should confirm the workflow plumbing itself (diff emission, scope rewrite,
cache restore) on real runner hardware — a plumbing validation, since the
cost model and gate semantics are no longer unknowns.

## Pilot scope

- **Shard**: `src/engine/bout/**` — 63 production modules, matching the
  existing weekly rotation's shard layout (`scripts/audit/lib/mutationShards.ts`).
- **Trigger**: pull requests touching bout-shard files
  (`.github/workflows/mutation-pr-gate.yml`).
- **Mutation scope**: CHANGED LINES ONLY. The PR diff is parsed
  (`scripts/audit/emit-pr-diff.ts` — stdin unified diff → per-file changed
  line ranges) and flattened into stryker mutate entries
  (`strykerMutateEntries()` in `mutationShards.ts`), honoring two stryker
  syntax constraints verified against the installed package's upstream
  source: ranges require a dash (single lines emit `N-N`), and one range
  parses per array entry (disjoint ranges → multiple entries).
- **Config assembly**: `scripts/audit/write-mutation-scope.ts` rewrites the
  mutate array in a scratch copy of `stryker.config.mjs` via the
  contract-tested pure core (`lib/mutationScope.ts`). This also repairs a
  latent bug in the pre-existing inline `node -e` workflow idiom: the
  `/mutate: \[.*?\],/` pattern cannot match multi-line arrays, so rewrites
  after the first multi-line write silently failed.

## Blocking mutator set (the 5E policy surface)

Blocking classes — survivors in changed critical lines fail the gate:

- ConditionalExpression
- LogicalOperator
- EqualityOperator
- ArithmeticOperator
- BlockStatement

Non-blocking (reported in a separate annotation channel, never blocking):
StringLiteral and everything outside the five classes. Rationale: string
mutants on algorithmic code are dominated by narrative/log-template noise
with no behavioral content, while the five blocking classes are where
algorithmic defects live. The gate library (`lib/mutationGate.ts`)
classifies every survivor; suppression requires an inline reason
(`// stryker-disable-next-line <Mutator>: <reason>`) and reasonless
suppressions fail regardless of class. RuntimeError/Pending/unknown-status
mutants fail closed regardless of diff scope.

**Exit algebra**: 0 pass / 1 fail / 2 malformed-report / 3 skip (no
in-scope changed lines — successful but annotated, never silently green) /
4 observe (reserved; the workflow never passes `--no-baseline`).

## Cache design

Stryker's incremental mode caches instrumentation/test-selection across
runs; the workflow restores `.stryker-tmp` cache by PR-branch key with
fallback to main. This is a COST optimization only — with range-scoped
mutate entries there is no unchanged-mutant population whose verdicts could
be skipped, so cache correctness risk is structurally absent. Bootstrap
overhead (repo copy + initial instrumentation) is NOT yet measured — it
bounds the gate's floor cost regardless of diff size and is the key number
the first run must publish (the spike extrapolated ~2.5h for the full bout
shard; range-scoped runs should be minutes-scale, but the fixed overhead is
unmeasured).

## First-run cost measurement (2026-12-25, local emulation)

Environment healed (see caveat below), measurement executed against the
D18-critical integrator range: `battleShared.ts:100-115` (16 lines, the
`integrateArmLock` core) — deliberately the bout shard's MOST central
module, so this is a blast-radius upper bound rather than a median case.
Hardware: 10-core arm64, 16GB, concurrency fixed at 2 by config.

| phase | cold cache | warm cache |
|---|---|---|
| instrument + boot | ~2s | ~1s |
| dry run (perTest coverage bootstrap: 1484 tests) | 1m57s | 1m56s |
| mutant execution (22 mutants, avg 20.23 tests each) | ~47s | ~43s |
| **total (post-checkout)** | **2m46s** | **2m40s** |

Cost-model findings:

1. **The dry run dominates (~71%) and is insensitive to diff size.** Its
   cost is the perTest coverage bootstrap of the mutated file's blast
   radius — 1484 tests for battleShared because every bout-physics and
   integration suite touches it. Peripheral shard modules will bootstrap
   far less. This is the floor cost the spike flagged as unmeasured; it is
   now quantified at ~2 minutes for the worst-positioned file in the shard.
2. **Incremental cache value is real but bounded to the mutant-execution
   slice.** Run 2 reused nothing (a test file had changed mid-chain); run
   3 reused 16 of 22 verdicts, compressing mutant execution to ~37s — and
   the 6 re-executed mutants were exactly those whose covering-test set
   changed, including both line-107 mutants the new pin targeted. That is
   stryker's hash-keyed invalidation demonstrably working: verdict reuse
   is NOT absent as the original design analysis assumed, but the
   correctness mechanism was empirically validated under precisely the
   conditions that would expose it. Regardless of reuse, the ~2min dry
   run is an immovable floor — so even perfect caching caps the saving at
   the ~40s execution slice.
3. **Minutes-scale confirmed** against the spike's ~2.5h full-shard
   extrapolation: range scoping reduces cost by ~50x on the worst-case
   module. CI-runner hardware (fewer cores but the same config-fixed
   concurrency of 2) should land in the same order of magnitude.

## First live remediation cycle (gate effectiveness evidence)

The measurement run doubled as the gate's first serious exercise — and it
produced real signal immediately. Two survivors, both blocking classes,
both on `battleShared.ts:107` — the shallow-depth decay branch of
`integrateArmLock`:

- `BlockStatement`: deleting the entire decay block survived
- `ConditionalExpression`: replacing the guard with `if (false)` survived

Root cause: the existing shallow-depth test pins only non-accrual (a lock
at zero cannot decay further, so the test cannot distinguish decay-present
from decay-absent). No test seeded an ESTABLISHED lock with inside grips
intact but depth degraded to shallow — a state that is reachable in vivo
(lock accrues at standard/deep, victim twists partway out, depth degrades
before the inside structure breaks). The behavior was implemented,
physically motivated, and completely unpinned. This is precisely the
defect class mutation testing exists to surface: coverage-present,
verification-absent.

Remediation: one pinning test added to `armLockIntegration.test.ts`
(seed lock 0.6, shallow depth, inside grips — assert erosion at exactly
ARM_LOCK_DECAY/tick). **Post-remediation confirmation: mutation score
90.91% → 100.00% — all 22 mutants killed, zero survivors** — with the
run itself costing 2m36s (16 of 22 verdicts reused; see cache refinement
below). The full cycle — gate exercise, survivor analysis, one-test
remediation, confirmed closure — completed same-day. Had the D18 PRs
been gated, exactly this loop would have fired on them; the mechanism
works end-to-end.

## Implementation environment caveat (verification provenance)

During implementation the host machine's iCloud eviction (`~/Documents`
sync, disk 91% full) made vitest unbootable — every vitest process parked
at 0% CPU on dataless-file materialization. All contract tests
(`mutationGate`, `mutationScope`, `mutationShards`, `unifiedDiff`,
`noTs6Dependency` — 70/70 green) were executed through an emergency bun
shim redirecting the `vitest` import to a minimal harness; the emitter CLI
was smoke-verified end-to-end directly. The tests are standard vitest files
and run in the normal suite when the environment is healthy — the shim is
scratch tooling, not a committed artifact.

**Resolution (2026-12-25):** the environment was structurally repaired by
relocating the dependency tree outside iCloud
(`~/local-node-modules/sumo-manager-pro/node_modules` with the repo-level
`node_modules` as a symlink — layout documented in AGENTS.md). The full
canonical fast suite then passed end-to-end locally (12950 tests, zero
failures), every measurement above ran in real vitest/stryker with no
shim, and the emergency tooling (verifyrun/verifyshim + the verify
configs) was deleted as its own introduction commit anticipated.

## Expectation setting (honest)

The spike measured ~25-30% survivor density on algorithmic engine code.
The bout shard is exactly such code, so the gate's first serious exercise —
the D18 bout-physics PRs themselves — will produce real survivors requiring
remediation or reasoned suppression. This is the policy working as
intended, not gate malfunction; the first remediation cycle should be
documented here as the pilot's effectiveness evidence.

## Plumbing validation + operational findings (2026-12-28, local end-to-end)

The one open evidence item — the workflow glue never exercised (zero
PR-triggered runs exist, because engine development here is direct-push;
the only post-gate PRs are dependabot) — validated locally end-to-end
against a real bout-shard diff (the D18-tail commit `5c6b05421`):

1. **emit-pr-diff.ts**: `git diff --unified=0` piped through the emitter
   produced correct per-file changed-line structure for all three touched
   files (kimarite.ts constants, kimariteStrategies, KimariteSelectionEngine).
2. **write-mutation-scope.ts**: rewrote the mutate array to exactly 6
   range entries across the 2 in-shard files; the constants file correctly
   excluded (outside `src/engine/bout/**`); range syntax correct (single
   lines `N-N`, disjoint ranges as separate entries — matching the two
   upstream constraints).
3. **check-mutation-gate.ts**: exit algebra and suppression registry
   exercised in the contract suite (54/54 mutation-gate tests green on
   current main).
4. **actionlint** clean on the workflow itself.

The remaining unvalidated surface is only the GitHub-runner-specific
YAML glue (cache restore keys, GITHUB_OUTPUT plumbing) — low-risk,
and untriggerable in practice until a bout-shard PR exists.

### Operational finding: blast-radius composition dominates dry-run viability

A second range-scoped measurement attempt (KimariteSelectionEngine.ts +
kimariteStrategies.ts ranges — 41 mutants, 1,499 related tests) FAILED to
complete the dry run: "Initial test run timed out" after ~5 minutes, where
the battleShared measurement (1,484 tests) completed in 1m57s. The delta is
not test count but composition: the selection engine's transitive radius
pulls heavyweight integration suites whose per-test cost under coverage
instrumentation exceeds the 20s timeoutMS. Consequence for gate operations:
the 30-minute CI timeout headroom is correctly sized for this variance, but
per-test timeoutMS=20000 is a load-bearing constraint on which shard modules
are gateable in practice — modules whose radius includes long-sim integration
tests may need either timeout bumps or test-tier hygiene (slow integration
tests do not belong in the mutation-config surface). This is texture, not a
gate-design defect: the remediation path is radius hygiene, not mechanism
change.

### Rotation-health finding (stage 2, adjacent discovery)

The weekly shard rotation run of 2026-12-27 completed green in 1m29s —
not because mutation testing ran, but because the dry run correctly refused
to mutate against a then-red test baseline (foreign cognition-lane NPC
rotation failures: "expected 43 to be less than or equal to 30") and the
observe-only workflow swallows the refusal as success. The baseline has
since healed (rotation tests green on current main, verified). Design
weakness registered: a green rotation checkmark is indistinguishable
between "mutation coverage refreshed" and "mutation testing never ran" —
the observe-only design should surface the refusal as a distinct visible
status (job-summary annotation or a failing-but-expected check), else the
program is theater during exactly the periods the suite is red. Registered
to the backlog as a stage-2 follow-up; not implemented here (out of the
D20 stage-3 scope).
