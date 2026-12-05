# Codebase Messiness Audit (D11)

**Date:** 2026-12-09 · **HEAD:** post-`161f9d475` · **Method:** measured, not vibes — every claim below is backed by a scan, count, or file:line citation reproducible from the repo at audit HEAD. **Scope:** `src/` (production), `tests/` (verification), audit infrastructure itself. This is an audit, not a cleanup implementation.

---

## Verdict

**The codebase is structurally clean — cleaner than its size and solo-dev velocity would predict — with messiness concentrated in three specific, measurable pockets: test-suite type honesty, two genuine copy-paste clusters in the engine, and a semantic vocabulary split in rivalry heat bands.** The 13-wave harmonization campaign's claims mostly survive re-verification. The largest systemic risk is not production-code entropy but a verification suite whose type discipline and assertion strength are far weaker than the code it protects, plus audit infrastructure that cannot detect its own staleness.

Calibrated severity: **low-to-moderate overall**, with the test-hygiene pocket rated moderate-to-high because it directly undermines the value of the project's heaviest investment (206k lines of tests).

---

## 1. Scale and file shape

| Area | Files | Lines |
|---|---|---|
| `src/` total | 1,198 | 198,066 |
| `tests/` total | 1,338 | 206,516 |
| `scripts/` | 81 | 13,227 |

**Tests outweigh production code 1.04:1 by lines** — unusually high even for a test-heavy culture; see §6 for what those lines buy.

Production breakdown: `engine/` 538 files / 114,254 lines across **41 subdomains**; `components/` 395 / 52,577; `constants/` 76 / 9,174; `presenters/` 83 / 8,960; `pages/` 39 / 5,724; everything else under 4k.

File-size distribution is healthy: median file in the 50–150 line band, only 10 files exceed 800 lines, and the largest are validated content registries rather than god logic:

| Lines | File | Nature |
|---|---|---|
| 2,323 | `engine/events/chains/chainRegistry.ts` | content registry (waived) |
| 1,841 | `engine/bout/narrative/aftermath.ts` | narrative content — **but see §2 self-clones** |
| 1,548 | `engine/bout/narrative/stakes.ts` | narrative content |
| 1,143 | `constants/engine/generation.ts` | constants table |
| 1,065 | `engine/bout/kimarite/kimariteStrategies.ts` | kimarite content |

No file-shape crisis. The 41-engine-subdomain breadth is a navigability cost (a newcomer must learn 41 directory names) but each subdomain is small-to-medium; this is decomposition working, not sprawl.

## 2. Duplication — measured

**Exact exported-name collisions: zero** (gate-enforced by `duplicateExports.ts`, verified green).

**Structural clones** (jscpd, two sensitivities):

| Threshold | Duplication % | Clones |
|---|---|---|
| 30 lines / 70 tokens | 0.15% | 10 — all the same repetitive block inside one JSON data file (`components/avatar/polishedManifest.json`), i.e. data, not code |
| 10 lines / 35 tokens (sensitive) | **0.82%** | 118 clones, 1,624 lines |

For comparison, industry folklore puts typical large codebases at 10–20%+ duplication; even the sensitive scan stays under 1%. But the clones that exist are concentrated and meaningful:

### Genuine copy-paste clusters (production code)

1. **`LowerDivisionSwiss.ts` ↔ `SwissAlgorithm.ts` — 114 duplicated lines across 6 clone pairs** (largest single spans: 25 lines each at `LowerDivisionSwiss.ts:223↔SwissAlgorithm.ts:428` and `:92↔:199`; 23 lines at `:201↔:405`; 16 lines at `:122↔:319`). This is the classic copy-and-tweak fork: the lower-division variant was cloned from the sekitori Swiss implementation and then drifted. Six independent clone pairs means the duplication is woven through the whole file, not one extractable helper — the worst kind to maintain, since any pairing-rule fix must be applied twice in subtly different contexts.
2. **`BoutReplayViewer.tsx` ↔ `BoutReplay3D.tsx` — 45 lines across 3 clones** (`:113↔:104` 21L, `:92↔:91` 13L, `:21↔:21` 11L). Two parallel replay-viewer implementations sharing setup/teardown logic.
3. **`tickBeltBattle.ts` ↔ `tickPushBattle.ts` — 43 lines across 3 clones** (`:218↔:160` 21L, two 11-line spans). Physics twin implementations. Partially defensible — belt vs push are genuinely different battles — but the shared spans are identical step-sequencing code, not physics constants.

### Self-duplication inside files

`aftermath.ts` 49 self-duplicated lines, `PlayoffResolver.ts` 47, `keshoBorders.tsx` 36, `TravelAllowanceService.ts` 35, `newRanks.ts` 32, `narrative/context.ts` 31, `successionExecution.ts` 28, `SwissAlgorithm.ts` 28 (on top of its cross-file clones). For the narrative files this is template-shaped content where some repetition is structural to the genre; for `PlayoffResolver`/`TravelAllowanceService`/`newRanks` it is repeated logic worth extraction.

### Boilerplate correctly identified (not counted against the project)

`components/ui/sidebar/*` clones are shadcn/ui vendor components (42 files / 3,049 lines total in `components/ui` — vendored library code, intentionally uniform). `polishedCatalog`/`polishedKeshoCatalog` overlap is generated-asset shape. Neither is meaningful duplication.

## 3. Semantic divergence ledger — every verdict re-verified

The ledger (`docs/audit/architecture/duplicate-divergence-ledger.md`) lists all 7 rows OPEN with 2026-11-30 evidence. **Independent re-verification at audit HEAD:**

| Row | Ledger verdict | Re-verified verdict | Evidence |
|---|---|---|---|
| 1. Sponsor tier labels | OPEN | **CLOSED** | `SPONSOR_TIER_LABELS` single-sourced at `src/constants/ui/labels.ts:135`; zero engine-side parallel tier-label definitions found (`rg` over `engine/economy` returns nothing) |
| 2. Division ordering/display | OPEN | **CLOSED** | `DIVISION_ORDER` and `DIVISION_LABELS` single-sourced in `src/engine/banzuke/rankHierarchy.ts`. The only other hit, `W9_DIVISION_LABELS` in `bout/narrative/stakes.ts:868`, is narrative prose copy ("the top division" vs "Makuuchi") — different content for a different purpose, not a divergent duplicate |
| 3. Rivalry heat bands | OPEN | **STILL OPEN — confirmed real** | Canonical `RIVALRY_HEAT_BANDS` in `engine/narrative/NarrativeBands.ts:128` uses 5 bands (`dormant/simmering/heated/fierce/legendary`); `HEAT_BANDS` in `constants/ui/drawingPalette.ts:161` uses a **divergent 4-name vocabulary** (`redHot/rising/notable/calm`) that aligns with nothing in the canonical taxonomy. Two parallel vocabularies for the same concept survive the harmonization campaign |
| 4. Kachi-koshi logic | OPEN | **OPEN but trivial-severity** | The literal `wins > losses` is replicated at `YokozunaService.ts:262`, `almanac/career.ts:262`, `KachiNokoriService.ts:68`. The formula is trivially simple, but absence/draw handling differs per call site and `KachiNokoriService` is the only enriched canonical calc — the risk is semantic drift (does an 8–5–2 record count?) not copy volume |
| 5. Finance/NPC parity calculators | OPEN | **CLOSED** | `calculateHeyaWeeklyFinances` in `engine/economy/FinanceCalculator.ts:126` is the single canonical breakdown; the `npcFinanceParity` test gate exists at `tests/unit/engine/npc/npcFinanceParity.test.ts` and is green at HEAD |
| 6. uiDigest/engineAccess/worldAccess overlap | OPEN | **CLOSED — obsolete** | The overlap is gone because the barrels themselves were **deleted** in the Wave 7 presenter restructuring — no `engineAccess.ts`/`worldAccess.ts`/`uiModels.ts`/`uiFormatters.ts` files exist. Note: the repo's `CLAUDE.md` directory-map documentation still describes them (doc staleness, see §5) |
| 7. Test factories/mock builders | OPEN | **CLOSED by design, with caveat** | `tests/helpers/utils/MockFactory.ts` is the single sanctioned factory with the `factoryDiscipline` meta-gate enforcing it. Caveat: factory discipline says nothing about type honesty inside tests — see §6 |

**Score: 5 of 7 rows actually closed; 1 genuinely open (heat bands); 1 open-but-trivial (kachi-koshi).** The ledger's hardcoded all-OPEN verdicts were wrong in the pessimistic direction — but see §5 for why that's an infrastructure problem, not a vindication.

## 4. Architecture health

**Layering: exemplary.** Measured at audit HEAD:

- Runtime engine imports in `components/`: **0** (199 imports of `engine/types` across 151 files — type-only, sanctioned)
- Runtime engine imports in `pages/` and `hooks/`: **0**
- Upward imports (`engine/` importing `components|pages|presenters|state`): **0**
- UI reaches the engine exclusively through `presenters/` (431 imports across 80 presenter files) and the worker command path

**Fan-in: healthy.** The most-imported modules are exactly what should be: `types/world` (379 importers), `types/rikishi` (246), `ImpactBuilder` (183), `rng` (173), `StateImpact` (160), `queries` (153). No unexpected god module. `uiDigest` at 124 importers is high but it is an intentional re-export facade.

**Dead surfaces: controlled.** The orphan catalog (`.devin/audit/ORPHAN-CATALOG.md`) classifies every detected orphan as intentional, backed by the `knipGuard` slow-suite gate. Spot-checking found no contradiction.

**Determinism contract: held.** Zero `Math.random()` calls in `engine/` (the single textual hit is a comment documenting the prohibition). Zero `Date.now()` in engine.

## 5. Audit infrastructure messiness — the meta finding

The audit machinery itself is the surprise mess:

1. **The divergence ledger cannot represent progress.** Its verdicts are hardcoded string literals in `scripts/audit/generate-architecture-baseline.ts` (rows built inline ~lines 479–509). Regenerating the baseline can never close a row; only a human editing the generator can. Result: 5 of 7 rows were closed in reality while the artifact still reported all-OPEN — the ledger was *wronger than the codebase*.
2. **Baseline staleness confusion.** The architecture README carries a generation date (2026-12-05) predating the campaign closeout commit it documents — the closeout claim and the artifact disagree about freshness, and nothing detects that.
3. **Doc drift in the repo's own reference.** `CLAUDE.md`'s directory map still documents `engineAccess.ts`/`worldAccess.ts`/`uiModels.ts`/`uiFormatters.ts`/`entityLinks.ts`/`uiDigestTypes.ts` — files deleted in Wave 7. The primary onboarding reference describes a presenter layer that no longer exists.

## 6. Warning signals and verification health

### Production code: nearly spotless

| Signal | Count in `src/` |
|---|---|
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | **0 / 0 / 0** |
| `eslint-disable` comments | **0** |
| TODO / FIXME / HACK / XXX | **0** |
| Non-null assertions (`!.`) | **0** |
| `as any` | 2 |
| `as unknown as` | 4 |
| `as never` | 40 in 25 files — concentrated in `ImpactBuilder`/`impactMerge`/`impactFieldApplication` heterogeneous-record merge plumbing; TypeScript generic-assembly friction, not laziness, but a concentrated type-safety dead zone in the single most central write path |
| `console.log` | only inside JSDoc comment examples |

Zero-anything across six categories is genuinely rare and reflects real discipline (plus lint enforcement).

### Test suite: the mess pocket

| Signal | Count in `tests/` |
|---|---|
| `as any` | **1,964 occurrences in 360 files** (28% of unit test files) |
| `as never` | 673 in 183 files |
| `: any` annotations | 456 in 128 files |
| `toBeDefined()` | 1,276 in 414 files (32% of all unit test files) |
| `toBeTruthy()`/`toBeFalsy()` | 897 in 167 files |
| `toHaveBeenCalled()` **bare, no args** | 185 — **34% of all 551 invocation assertions never check what was passed** |
| `vi.mock()` module mocks | 665 in 190 files |
| Tests asserting on source *text* (`readFileSync` of `src/`) | 11 in 6 files |

Interpretation: the suite's *quantity* is real (18,369 `expect()` calls in 1,284 files, avg ~14/file) but its *quality density* is uneven. A third of invocation assertions check only that something was called, not with what — exactly the seam-testing failure that let the interactive-bout dead end ship (the bout passed the wrong-test inspection precisely because a bare `toHaveBeenCalled` stood in for behavioral verification). Heavy `as any` saturation means type changes in production often don't propagate into test failures — the type system is not watching the tests. The `weakAssertionAudit` meta-gate exists but evidently audits a narrow band; 1,276 `toBeDefined` assertions persist.

## 7. Prioritized cleanup leverage

Ordered by (risk × leverage), with effort estimates:

1. **Extract the shared Swiss core** — `LowerDivisionSwiss`/`SwissAlgorithm` (114 duplicated lines, 6 woven clone pairs). Highest-value single cleanup: it's engine-critical matchmaking logic where a one-sided fix is a correctness bug, not just drift. Effort: medium (clone pairs are interleaved, need careful unification + determinism re-verification). **Risk of not fixing: any torikumi rule change applied to one fork only.**
2. **Raise test assertion strength at the cheap end** — mechanical upgrade pass over the 185 bare `toHaveBeenCalled()` → `toHaveBeenCalledWith(...)` where the arguments are deterministic, and the highest-traffic `toBeDefined()` sites → shape assertions. Can be incremental; consider extending `weakAssertionAudit` to ratchet bare-invocation counts. Effort: low-per-site, high aggregate.
3. **Unify the heat-band vocabulary** — one mapping module connecting `RIVALRY_HEAT_BANDS` semantics to palette colors; delete the parallel 4-name taxonomy in `drawingPalette.ts:161`. Small, self-contained. Effort: low.
4. **Make the divergence ledger computable** — rows should be generated from executable checks (like the parity/surfacing audits) or at minimum carry a verification date and command, so closure is detectable. Effort: low-medium. Prevents recurrence of the artifact-being-wronger-than-the-code failure mode.
5. **Type-honesty pass in test helpers** — the 1,964 `as any` occurrences concentrate in factory/mock construction; typing the top factory interfaces properly would cascade. Effort: medium-high, but the leverage multiplies across 360 files.
6. **Extract self-cloned logic in `PlayoffResolver.ts` (47 lines) and `TravelAllowanceService.ts` (35)** — routine extraction, low risk. The narrative files' self-duplication (`aftermath` 49, `context` 31) is template-shaped content; lower priority, since normalizing narrative templates can flatten voice.
7. **Update `CLAUDE.md`'s directory map** to the post-Wave-7 presenter reality — cheapest item on the list, fixes the primary onboarding lie. Effort: trivial.
8. **Kachi-koshi canonicalization** — route the three `wins > losses` literals through one predicate with documented absence semantics. Effort: trivial-low; value is semantic clarity, not volume.
9. **De-duplicate the replay viewers** (`BoutReplayViewer`/`BoutReplay3D`, 45 lines) — moderate value; check first whether one is scheduled to replace the other, in which case deletion beats deduplication.
10. **The `as never` cluster in the impact plumbing** — genuine generic-typing hard problem in TypeScript; low urgency since it's contained and the merge logic is heavily tested, but worth a design note. Do not attempt casually.

### Explicitly not worth fixing

- File-shape "bigness" of content registries (`chainRegistry` 2,323 lines etc.) — already validated/waived; splitting them adds navigation cost without reducing complexity.
- `components/ui` vendor uniformity — it's intentional vendored boilerplate.
- Engine subdomain breadth (41 dirs) — decomposition working as intended.
- Any crusade against `toBeDefined` wholesale — many are legitimate TS-narrowing assertions; target only the high-traffic behavioral seams.

## 8. Methodology and reproducibility

- Scale/shape: `fd` + `wc` over `src/`, `tests/`, `scripts/`
- Structural clones: `jscpd` at 30L/70tok and 10L/35tok sensitivities, JSON reports archived at audit time
- Exact duplication: repo's own `scripts/audit/duplicateExports.ts` (green)
- Ledger rows: independent `rg` verification of each claim at audit HEAD, not trust of artifact summaries
- Layering/fan-in: import-graph analysis over `@/` imports
- Warning signals: `rg` counts, all patterns reproducible from §6 tables
- Verification health: assertion-type census over `tests/unit`

**Limitations:** jscpd misses clones below 10 lines and semantic duplication with heavy renaming (the ledger rows exist precisely because mechanical scanners can't see them); `toBeDefined`/`as any` counts don't distinguish legitimate from lazy usage without case-by-case review; the clone-line totals count each clone span once per pair, so cross-file impact is slightly understated when clones overlap.

---

*Generated for D11 of `docs/plans/deferred-sumo-backlog.md`. This audit is a snapshot; rows verified here will drift. Items 3 and 4 in §7 exist precisely to make the next audit cheaper than this one.*
