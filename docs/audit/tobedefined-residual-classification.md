# `toBeDefined` residual classification — Phase 4E committed artifact

Classification date: 2026-12-21, at the close of the existence-assertion
sweep. Methodology: ripgrep census of `tests/**/*.test.{ts,tsx}` plus
per-site manual review against production types. The census methodology is
current, not superseded — rerunning it reproduces these exact counts.

**Residual: 33 occurrences across 6 files** (down from 922 at campaign
start). Every occurrence is classified below per the megaplan's six
classes. Drift protection: the test-quality ratchet
(`tests/unit/meta/testQualityRatchet.test.ts`) pins per-file scanner
counts in `docs/audit/test-quality-baseline.json` — any new `toBeDefined`
or removal fails the ratchet loudly, so this classification cannot
silently rot.

## Class 1 — legitimate behavioral/optional-contract evidence (12 sites)

| File | Sites | Why legitimate |
| ---- | ----- | -------------- |
| `engine/storage/opfsArchive.validation.test.ts` | 7 | Spy-call existence after `.find()` over mock calls — the assertion **fails if the warning does not fire**. This is behavioral evidence, not presence theater. |
| `engine/npcAI/opponentLearning.test.ts` | 4 | Positive controls paired with eviction negatives — the pair distinguishes "key absent because evicted" from "key absent because never learned". Removing either half destroys the test's discriminative power. |
| `engine/scoutingStore.test.ts` | 1 | Positive control with documented no-warn negative companion: the existence proves the found-path resolved while `warnSpy` silence proves it is not the early-return path. |

## Class 6 — intentionally retained, documented reason (21 sites)

| File | Sites | Reason |
| ---- | ----- | ------ |
| `meta/testQualityScanner.test.ts` | 14 | **Scanner immune system.** Every hit is either the scanner's own metric name (`expect(result.toBeDefined).toBe(0)`) or literal fixture input strings fed to `scanTestQualitySource` — transforming them would corrupt the scanner's contract tests. These must never be converted. |
| `electron/mainSecurity.test.ts` | 4 | **vi.waitFor async-waiter pattern.** `await vi.waitFor(() => expect(x).toBeDefined())` — the retry-until-defined IS the assertion mechanism for asynchronously-populated state; the following `assertDefined` narrows for use. Replacing the inner existence check with a type assertion would not retry correctly on the intermediate states that matter. |
| `engine/kimariteFrequencies.test.ts` | 3 | **Foreign-blocked**: the owning production constant module (`src/constants/engine/kimarite.ts`) is in the user's active hiwaza/spatial TDD lane. Sweeping the test file while the lane is hot risks collision; the three sites are labeled category-rollup membership checks (`missing category rollup for 'X'`) that are near-honest already (they fail loudly with the category name). Classify-and-defer per the foreign-file protocol. |

## Classes with zero residuals — verified eliminated

- **Class 2** (redundant duplicates of subsuming assertions): swept — every
  existence check followed by a throwing-access or equality assertion was
  deleted across ~90 files.
- **Class 3** (narrowing idioms): eliminated in Phase 4A;
  `toBeDefinedRedundantNarrowing` is ratcheted at zero suite-wide.
- **Class 4** (existence-only object evidence): swept — upgraded to
  typeof/Array.isArray/instanceof/membership/exact-value assertions.
- **Class 5** (conditional hedges): the vacuous-pass conditional guards
  found during the sweep were rewritten deterministically
  (phase01_npc_ai_impact, BoutNarrativeModal, PrizeDistribution).

## Honesty finds preserved in wave notes

The sweep's defect-class evidence — false premises hidden by vacuity
(PrizeDistribution yusho money, BoutNarrativeModal never-firing click,
saveLoadIntegrity coverage weakening) — is recorded in the megaplan's
Phase 4 wave notes with per-file verification evidence.
