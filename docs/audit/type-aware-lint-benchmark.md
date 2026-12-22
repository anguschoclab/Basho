# Type-aware lint benchmark — measured cost and findings volume

> **STALENESS NOTICE:** point-in-time measurement (2026-12-21/22); cost
> figures and findings counts may be superseded by later lint-config,
> dependency, or codebase changes. The wave-2 codemod disproval and the
> unsafe-* deferral decision are dated verdicts, re-evaluated only if the
> strict-compiler surface changes.

Phase 6B-4 measurement, 2026-12-21. Methodology: hyperfine + direct timing,
`@typescript-eslint` 8.75.0, classic `projectService` parser option,
five candidate rules (`no-unnecessary-type-assertion`, `no-unsafe-assignment`,
`no-unsafe-member-access`, `no-unsafe-call`, `no-unsafe-argument`).

## Cost measurement

| Scope | Rules | Wall time |
| ----- | ----- | --------- |
| src/engine/tick + src/engine/worker | 5 type-aware | 3.9s / 3.4s (2 runs) |
| same scope, repo baseline config | untyped | 2.1s / 1.6s |
| **full src/ (1,205 files)** | 5 type-aware only | **16s** |

The marginal cost of type-aware analysis is small: `projectService` amortizes
program construction, and in production the type-aware rules would share the
program with a single lint pass. **Cost is not the blocker.**

The experimental tsgo backend was not evaluated: it is not wired into
typescript-eslint 8.75 stable without additional preview packages. If lint
time ever becomes the constraint, re-measure then — it currently is not.

## Findings volume (worktree measurement — includes foreign in-flight files)

| Rule | Count | Character |
| ---- | ----- | --------- |
| no-unnecessary-type-assertion | 231 | mostly auto-fixable (`--fix`) |
| no-unsafe-assignment | 37 | real type-safety signal, human review |
| no-unsafe-member-access | 22 | real type-safety signal, human review |
| no-unsafe-argument | 3 | real type-safety signal |
| no-unsafe-call | 0 | — |

## Decision implications

1. `no-unnecessary-type-assertion` — the 231 findings are dominated by
   auto-fixable redundancy. A codemod wave (`--fix` scoped per-directory,
   verified by typecheck+tests per wave) could enable this rule at low cost.
   Each fixed assertion is a genuine win: unnecessary assertions desensitize
   readers to the necessary ones.
2. The `no-unsafe-*` family (62 findings) is NOT a codemod — each is a real
   any-leak requiring a human decision. Enabling these should follow the
   ratchet pattern: baseline the current count, forbid growth, burn down
   opportunistically. Enabling as errors without a burn-down wave would
   require either 62 fixes up front or blanket exemptions — the exact
   scar-tissue pattern the test-quality campaign just removed.
3. Neither should be enabled ahead of the factory migration waves: type-aware
   findings in test infrastructure will shift substantially when factories
   converge, and fixing assertions that migration deletes is waste.

## Rollout evidence — wave 1 landed, wave 2 disproven as codemod (2026-12-22)

**Wave 1 (`0237d12c5`)**: 1,260 auto-fixed assertions across 386 files,
typecheck 0 errors, full suite 12588/12590 (sole failure the intentionally
regenerated quality baseline). Repair incidents validate the benchmark's
verification-first sequencing: 5 files needed whole-file reversion when
assertion removal changed generic/contextual inference, one load-bearing
assertion restored (`as StatItem["tone"]` in an unannotated return position
— the widening only surfaced downstream), one dead interface deleted, ~40
orphaned type imports cleaned.

**Wave 2 disproven as a batch codemod**: the 80 "specify type arguments
explicitly" findings are NOT mechanically convertible. Empirical proof:
ast-grep transform `$F($$$A) as $T` → `$F<$T>($$$A)` applied to the 27
matching files produced **120 type errors**. Systematic defect classes:
`Object.values(x) as T[]` converts to `Object.values<T[]>` but the type
parameter means the ELEMENT type — the assertion and the type argument are
semantically different positions; `import.meta.glob` type args are module
types not result types; non-generic callees reject type arguments entirely;
and a meaningful fraction (GovernancePoliticsTab:313 class) are load-bearing
assertions the rule false-positives on in unannotated positions. Each of the
80 sites needs individual semantic judgment — that is a per-site review
program, not a wave, and some correct end-states are eslint-disable-with-
reason suppressions rather than conversions.

**Rule-enablement decision revised**: enabling
`@typescript-eslint/no-unnecessary-type-assertion` as error is NOT
recommended even after the 80 resolve — the rule's false-positive class on
load-bearing assertions in unannotated positions is structural (it cannot
see inference dependence), so enforcement would permanently tax correct
code with disable comments. The wave-1 cleanup extracted the bulk value;
residual prevention is better served by review attention than by this rule.

**unsafe-* family**: remains unenabled per the original decision — 62
findings need human per-site decisions, and a count-ratchet requires
type-aware eslint in a subprocess (slow-tier cost) for marginal marginal
value over the strict-mode compiler surface already enforced. Consciously
deferred; revisit if any-leaks measurably regress.
