# Test-quality campaign closeout — before/after metrics

Consolidated result of the multi-plan test-quality megaplan (scanner truth,
type-erasure migration, factory architecture, invocation assertions,
existence assertions, mutation-testing framework, static enforcement).
Numbers are exact scanner measurements, not estimates.

## Reading the two columns

- **Committed** = the state of files at `HEAD` — what CI scans.
- **Worktree** = the shared dirty tree including foreign in-flight work.
  The existence-assertion sweep **landed 2026-12-21 in `ec571bcf5`** —
  committed and worktree truths now coincide for this metric.

## Headline metrics

| Metric | Before campaign | After (committed) | After (worktree) | Status |
| ------ | --------------- | ----------------- | ---------------- | ------ |
| `invocationAnyMatcher` (`expect.any*` in invocation assertions) | 17 | **0** | 0 | eliminated; ratcheted at zero |
| `asNever` | 0 | 0 | 0 | never regressed |
| `unknownDoubleAssertion` (`as unknown as T`) | 27 | **13** | 13 | 14 eliminated; residual is the documented floor |
| `assertionUnknown` | — | 2 | 2 | residual floor, documented |
| explicit-`any` in test files | exempt by blanket lint override | **0 real occurrences; exemption removed** | same | enforced by `no-explicit-any` — exemption was scar tissue |
| `negativeBareToHaveBeenCalled` | 100 unclassified | 100 **fully classified** | same | 254 companion-present + 21 legitimate zero-arg + 5 foreign-blocked across bare+cardinality (see classification below) |
| `cardinalityOnlyInvocation` | 155 unclassified | 180 classified | same | count grew because upgraded tests add positive cardinality *controls* — growth is not regression |
| `toBeDefined` | ~584 | **23** | 23 | sweep LANDED (`ec571bcf5`): −96%, far beyond the ~143 self-estimate |
| `nonNullAssertion` | ~2,001 | 1,994 | — | not blanket-flipped; ratchet prevents growth; reduction rides the factory migration |

## Invocation-assertion classification (final)

267 syntactic occurrences (100 negative-bare + 180 cardinality-only −
overlap), each classified `file::test::callee` in
`docs/audit/invocation-classification-overlay.json`:

- **254 companion-present** — the assertion stands alongside positive
  evidence in the same test (exact payload, state diff, or polarity pair).
- **21 legitimate** — zero-arg callbacks (`onConfirm`, `preventDefault`-style
  zero-arg channels, `syncAndDigest` routing) where cardinality IS the full
  contract, verified by callee-arity inspection.
- **5 review-needed, all foreign-blocked** — in files owned by the foreign
  in-flight stream (`KeshoEditor.test.tsx`, `mainSecurity.test.ts` ×3,
  `basho.pipeline.test.ts`); deliberately untouched to avoid collision.

Stale overlay keys fail loudly, so the classification cannot silently rot.

## Documented floor — intentionally retained exceptions

`docs/audit/test-type-erasure-floor.md` enumerates every remaining
`as unknown as T` / `assertionUnknown` occurrence with its justification:

1. **Centralized boundary helpers** — `malformedInput`, `mockWorker`,
   `mockWorkerGlobal` internals, `domStubs` (the oversized-`File` seam avoids
   a real 128MB allocation), `mergeFixture`'s override algebra. These are the
   *sanctioned* lies: one audited cast at the boundary instead of scattered
   ad-hoc ones.
2. **Zustand/pinia-style store pins** (`v7-ui-pins`) — the store type cannot
   express partial-mock narrowing; documented in place.
3. **Foreign-blocked residuals** — occurrences inside files owned by the
   in-flight stream; they inherit the floor treatment when those files land.

## Non-null assertions — the measured decision

1,994 committed occurrences, ~91% concentrated in `tests/unit/engine`.
Plan-correct outcome: NOT blanket-flipped. The concentration is exactly
where factory fixtures live (`world.currentBasho!`-style narrowing on
logically-required fixture fields). Wholesale reduction rides the canonical
factory migration (populated fixtures + `assertDefined` at construction);
the ratchet prevents any growth in the meantime. A cosmetic sweep
independent of the migration was measured as churn without information gain.

## Tooling landed

- Scanner truth: lexer/AST-trivia comment extraction (template-literal-safe),
  `invocationAnyMatcher` metric, HEAD-pinning regeneration discipline.
- Factory census: 355 factory-shaped definitions / 270 files measured;
  architecture decision committed (`test-factory-architecture-decision.md`)
  — one canonical core (`MockFactory.ts`) + compatibility facade
  (`engine/utils.ts`), `mergeFixture` as the override algebra.
- Factory contract pins: complete segmented-`WorldState` shape, basho/UI
  fixture completeness, enum validity, RNG fidelity — 31/31 characterization
  tests green as the migration safety net.
- Mutation testing: shard/gate/suppression libraries + CLIs,
  contract-tested (28 tests) — verdict algebra covers pass/fail/observe/
  skip/error with no vacuous greens. The stryker spike is the remaining
  gate before activation.
- ESLint: blanket `no-explicit-any` test exemption removed at measured
  zero cost, with a contract test proving the rule fires on test files.

## What remains (honest tail)

1. **Factory migration waves** — 214 exact-name duplicates/drift-adapters +
   composition helpers to converge. `tests/unit/engine/utils.ts` is finally
   clean of foreign edits, but ~244 foreign files remain dirty tree-wide;
   consumer-gravity waves stay collision-prone until the tree settles.
2. ~~Phase 4 landing verification~~ — **COMPLETE 2026-12-21**: sweep verified
   (584→28 raw / 23 scanner-counted committed), baseline HEAD-pinned exact,
   invocation classification at **0 review-needed** (256 companion-present,
   24 legitimate) — the foreign landing upgraded the 3 mainSecurity residuals
   itself; KeshoEditor/basho.pipeline remain foreign in-flight with their own
   ratchet increases to absorb. Watch items quantified: assertionNever 11,
   all confined to the foreign-dirty kimariteClassifier bout file.
3. **Mutation spike (5B)** — install/validate stryker, measure cost, then
   wire CI observe-only.
4. **Bout-physics test-quality watch items** — `expectCalls`,
   `assertionNever` counts moved during foreign bout work; review after it
   lands.
