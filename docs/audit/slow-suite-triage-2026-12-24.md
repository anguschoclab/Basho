# Slow-suite triage — 2026-12-24 nightly-red resolution

Triage record for the Nightly Slow Test Suite red streak (~Dec 13 → Dec 24,
latest failing CI run on `cce26091c`). Five failure classes were triaged at
current HEAD per the megaplan P0 gate-health lane. Verdicts, evidence, and
resolutions below; the measurement instrument is
`scripts/measure/probe-sanction-trap.ts` and the green-control comparisons
ran against a `a86432a8d` (Dec-13, last-green-nightly) worktree.

## Verdict summary

| # | Failure class | Verdict | Resolution |
| --- | --- | --- | --- |
| 1 | `advanceCalendarDays` currentWeek 2-vs-3 | **Test-design defect** — compared unlike execution semantics | Retired the slow-tier generated-world comparison; replaced by the controlled-fixture equivalence matrix `tests/unit/engine/tick/advanceCalendarDays.test.ts` |
| 2 | `successionAndSanctionRecovery` sanctioned share 0.52/0.68 | **Engine defect** — phantom-injury deep-merge survival in the recovery clear path | Fixed in `RecoveryService` (+ canonical-shape consolidation); gate green |
| 3 | `attritionThroughput` 0.058–0.062 | **Stale evidence** — already ≥ 0.08 in CI Dec-23/24 post-D16 | No action |
| 4 | `culturalCompatibility.perf` 63ms vs < 35ms | **Runner noise** — perf-gate green at HEAD; ratio rewrite `101bf2481` green three nights straight | No action |
| 5 | orphan-audit id-stability + knipGuard unused-files | orphan-audit **already fixed**; knipGuard **test-design defect** | `nhatnguyetRenderStubs.ts` added to `KNOWN_STANDALONE` — it is a load-bearing vite alias target invisible to the import-graph scan |

## Class 2 root cause — the phantom-injury defect

The sanction-prevalence ratchet was the material regression. Measurement
first (multi-seed HEAD vs green-control discrimination runs):

| run | entries/exits per 2y | sanctioned share at year 2 |
| --- | --- | --- |
| HEAD-a | +17/−0 | ~33% |
| HEAD-testseed | +15/−1 | ~31% |
| green-a | +8/−0 | — |
| green-testseed | +13/−1 | ~27% |

The decisive signal was league injury prevalence: at HEAD **minor injuries
accumulate monotonically — 41 → 418 of ~700 active rikishi over 2 years —
and never decline**; the green control holds single digits throughout. The
welfare system was honestly reporting a broken health landscape.

### Mechanism

`tickRikishiRecovery` (the canonical weekly healing path) cleared completed
injuries with the shape `{ type: "none", severity: "none", weeksRemaining: 0 }`
— omitting `isInjured`, `location`, `weeksToHeal`. Entity patches deep-merge
at resolution since the Dec-20/21 impact-composition extinction
(`726f304e3`), so omitted keys survive from the injured base object: every
healed rikishi kept `injuryStatus.isInjured === true` **forever**.
`computeInjuryPressure` reads `rikishi.injured || status.isInjured`, so every
once-injured rikishi contributed permanent phantom pressure (weight 2, the
`"none"` severity fall-through) to their heya's welfare risk — the dominant
input to the mass sanction ratchet. The same misinformation reached kyujo
evaluation, selectors, and ~10 UI components.

The deep-apply writer-discipline sweep (`14c7d77a8`) fixed this exact defect
in `clearInjury` (the doctor-clearance path) in the same window but missed
the recovery path — the highest-volume clearing path in the game. Pre-window
the incomplete shape was safe because entity patches wholesale-replaced
nested objects.

### Evidence chain

1. Red test first: `tests/unit/engine/tick/phases/phase01_week_health.recovery.test.ts`
   — injured rikishi at 1 week remaining, through the real
   phase → minimal-patch → deep-merge resolution path. RED before the fix:
   `isInjured` survives `true`; healed rikishi contributes pressure 2.
2. Fix: `RecoveryService` writes the canonical complete clear shape;
   `clearedInjuryStatus()` extracted to `BodyDefinitions` and adopted by all
   three clearing paths (recovery, doctor-clearance, medical intervention) —
   burnout-tracking fields deliberately preserved.
3. Post-fix probe verification in vivo: `phantom=0` at every sample; injury
   prevalence back to single digits; sanctioned share at year 2 halved
   (13–18% vs 31–33%); entries now honest and sparse (+6/+9 per 2y vs
   +15/+17); first natural exit observed (Takekuma episode completed).
4. Gate verification: `successionAndSanctionRecovery` — all 3 tests green
   (entries and exits both occur, year-3 share < 0.35, heir-loan chain
   engages). Determinism double-run byte-identical. Full fast suite: zero
   regressions attributable to the change.

## Residual structural finding — registered as D23

The exit path is thin even with honest inputs: post-fix entries outpace
exits 6–9:1 per 2 years. The decomposition shows the geometry: a
fully-remediating but poor stable carries permanent inputs of
austerity+3 / facilities+1-2 / scandal-synergy+2 vs regression that weakens
proportionally as risk falls — equilibrium sits just under the lift
threshold of 45, so the transient sawtooth of real episodic injuries
(serious weight 8/3 ≈ +2.7/week for 6–13 weeks) keeps risk above it.
Investigation-close (risk ≤ 50) is geometrically easier than sanction-lift
(≤ 45). This passes the 3-year gate but accumulates over decades — a
calibration workstream, not a defect; measurement-first per the probe.
**Not gate-blocking; no constants were retuned in this workstream.**

## Verification matrix

| Check | Result |
| --- | --- |
| Red-test capture pre-fix | `/tmp/red-capture.txt` — 2 pins RED, control PASS |
| Unit pins post-fix | 3/3 green |
| Adjacent suites (health, welfare, objectMerge, v18/v19, calendar matrix) | 124+ tests green |
| Fast unit suite | 12,796 passed — failures all load-timeouts or foreign/infra artifacts |
| Typecheck (native tsc) | exit 0 |
| oxlint type-aware on changed files | clean |
| Determinism double-run (basho horizon) | byte-identical (25.8MB serialized) |
| `successionAndSanctionRecovery` slow gate | 3/3 green |
| `knipGuard` slow gate | green |
| `attritionThroughput` | verified green independently (already resolved at HEAD pre-fix) |

## Host-environment note (affects reproducibility of this session)

This repo lives in `~/Documents` with macOS iCloud "Desktop & Documents"
sync enabled; under disk pressure (~89% volume usage) the system evicts
file contents to `dataless` placeholders — including parts of
`node_modules` and `.git` — causing bizarre intermittent failures
(zero-byte reads of non-empty directory entries, git object parse errors,
jsdom internal corruption). Verification in this session ran in a shadow
copy at `/tmp/sumo-test-shadow` (outside the synced tree) with fresh
`node_modules` from bun's warm cache. `brctl download` is a no-op on this
macOS version; reads do trigger rematerialization but at ~0.5–1s/file it is
impractical for 38k files. Long-term fix is host-level: free disk space,
exclude the repo from iCloud sync, or move it out of `~/Documents`.
