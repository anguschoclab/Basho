# Mutation-testing stage 3 — blocking incremental PR gate (pilot: bout shard)

D20, executed 2026-12-24. Verdict first, evidence after.

## Verdict: gate implemented, wired blocking from day one — first-run cost measurement pending environment

The incremental PR gate is fully implemented and contract-tested: blocking
mutator-class filtering, changed-lines-only mutation scoping, unified-diff
parsing, exit-code algebra with an explicit annotated-skip path, and the
workflow itself (actionlint-clean). What is NOT yet measured: real first-run
cost on a live PR, including sandbox-bootstrap overhead — the host
environment (iCloud eviction of `node_modules`, see below) made any
stryker/vitest execution impossible during implementation. **The first
successful PR-triggered run must publish its cost breakdown here before the
pilot is considered evidence-complete.**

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

## Expectation setting (honest)

The spike measured ~25-30% survivor density on algorithmic engine code.
The bout shard is exactly such code, so the gate's first serious exercise —
the D18 bout-physics PRs themselves — will produce real survivors requiring
remediation or reasoned suppression. This is the policy working as
intended, not gate malfunction; the first remediation cycle should be
documented here as the pilot's effectiveness evidence.
