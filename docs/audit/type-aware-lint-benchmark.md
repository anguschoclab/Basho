# Type-aware lint benchmark — measured cost and findings volume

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
