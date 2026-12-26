# NPC AI Decision Matrix

> Materialized 2026-12-12 as the L0 deliverable of the NPC Manager Cognition
> Upgrade. Inventory of every NPC managerial decision family, the architecture
> that currently produces it, and its target status under the cognition
> kernel. Status column legend:
> **kernel-target** — must become an intent in the resource-aware portfolio;
> **system-rule** — demographic/institutional machinery that correctly stays
> outside manager agency (but must stop masquerading as a decision);
> **dead-channel** — written but never consumed; to be completed per the
> locked no-removal mandate; **obsolete** — deleted or folded by the upgrade.

## Financial truth (the L1 unification target)

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| Weekly finance assessment (agents.ts) | flat `roster × ¥150k/mo` burn | 1.5–3× understated vs canonical, worst at insolvency boundary | kernel-target — `FinanceAssessment` |
| Monthly finance rules (NPCFinanceCalculator) | same flat burn, 2 rules | parallel stack, no plan/cooldown/reserve awareness | obsolete — folded into kernel |
| Recruitment bid sizing | yearly-burn surplus heuristic, ¥5M floor bid even when insolvent | flat burn; bids are priority scores, no money moves at signing | kernel-target |
| Sponsor runway lens | duplicate flat burn + inverted zero-burn sentinel | third distinct lens | kernel-target |
| League-perception fragility fallback | flat ¥5M/mo for every heya | fourth distinct lens | obsolete — banded perception only |
| Plan `min_reserve` enforcement | hardcoded band→months table (units 2–3× off) | units confusion confirmed literal | kernel-target — exact runwayMonths |
| Weekly executor reserve | flat ¥5M `MIN_OPERATING_RESERVE` | not burn-relative | kernel-target — policy-derived floor |
| Monthly auto-investment | **canonical already** (FinanceCalculator, 3mo reserve, 6mo gate) | none — but lives outside portfolio/cooldowns/plans | kernel-target |
| Weekly facility upgrade | canonical pricing but capped at level 5 vs canonical 0–100 scale | dead channel in practice (scale mismatch) | kernel-target (L1 interim fix) |

## Strategic planning & arbitration

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| Plan selection (StrategicPlanner) | scored templates, memory penalties | sound skeleton, corrupted feedback (below) | kernel-target |
| Plan replacement | forced replan at planAge ≥ 8 regardless of horizon | vicious cycle: long plans can never complete, abandonment poison confirmed | kernel-target — horizon-aware commitment (C7) |
| Stall detection | trailing 4-week metric improvement | basho-cadence metrics structurally can't improve weekly → spurious penalties | kernel-target |
| Domain arbitration | none — agents mutate shared proposals imperatively, post-passes re-mutate | contradictory co-execution possible (rescue + discretionary spend same week) | kernel-target — portfolio arbiter (C5) |
| Cadence | positional rotation skips 1/3 of heyas weekly | no urgency wakeup — meltdown heyas sit out up to 2 weeks | kernel-target — rotation + wakeups (C6) |
| Monthly NPC tick | independent finance/sponsor/governance/retirement/exodus stack | parallel authority: no cooldowns, no reserve floor, no plan awareness | obsolete — converged into kernel (L2) |
| Insolvency exodus | forced retirement of oldest unsalaried rikishi | system rule masquerading as management | system-rule — explicit accounting |

## Recruitment, scouting, transfers

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| Vacancy backfill | weekly gap controller, `systemBackfill` bypasses all bid policies | routine demographic backstop blurred into organic recruitment | system-rule — catastrophic-only + explicit accounting (L4A) |
| Organic bidding | fog-symmetric perceived seeds — sound | every visible candidate evaluated by every heya; no attention portfolio | kernel-target |
| `rivalHeyaMap` spite targeting | maps every heya to vacancy-batch targets[0]/[1] | literally meaningless rival context | kernel-target — real rivalry portfolio |
| Scouting missions | player-only canonical path; `npcScoutingPriorities` write-only | dead channel confirmed | kernel-target — NPCs use `sendScout` (C9) |
| Foreign-slot pursuit | well-developed policy — but 3 quirks unreachable (not in generation pool) | believer + both blocking quirks are dead code | kernel-target — quirk canonization (C1/C8) |
| Transfer market | `transferListed` flag written on grant, zero consumers | dead-end confirmed | kernel-target — full market (C10, L4B signoff gate) |

## Rivalry, governance, crisis

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| Rivalry agent input | league-wide unfiltered pair table per heya | pairs usually don't involve the heya at all | kernel-target — scoped portfolio (C11) |
| Rivalry execution | ignores agent's chosen pair; shifts hottest heya-level pair | reasoning/execution decoupled | kernel-target |
| `targetRivalForMatchmaking` | mixes pair keys and raw heya ids in one array | type confusion confirmed; no torikumi consumer exists | kernel-target — typed channel + legal influence only |
| Crisis response | archetype/persona tables, executes real impact generators | functional but not portfolio reasoning; mood tables dead (no mood movement) | kernel-target |
| Insolvency rescue | bridge grant + faction appeal + sponsor drive injections | free cash, no obligation entities; parity-relevant | kernel-target — obligation-modeled (C12) |
| `seek_pardon` crisis response | costs rep/capital, never addresses cash insolvency | non-causal response confirmed | kernel-target — governance-relief only |
| Political favors | execution exists | not integrated as unified capital portfolio | kernel-target (L5) |

## Memory, mood, meta, succession

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| Mood | full subsystem exists; write path is a pass-through no-op | every mood-override table is dead code in practice | kernel-target — transition function (C8, L6) |
| Observations | written, importance-capped at 10 | zero decision consumers | kernel-target — consume or delete per C8 |
| Plan outcome feedback | baseline vs current aggregate metrics | correlational — execution failure indistinguishable from bad plan | kernel-target — action-level attribution (C7) |
| Opponent tactic models | per-rikishi family/tactic counts feeding bout prep | **the one working causal-learning channel** | keep — reuse pattern |
| Meta adaptation | canon-compliant lag/confirmation, posture commits | only 3 of 6 canon levers influenced; gambler re-rolls posture weekly | kernel-target — all six levers + commitment windows (L5) |
| Succession inheritance | partial canon logic in old 0–100 scale; hardcoded `traditionalist` archetype | foreign-career inheritance missing; scale wrong | kernel-target — C1b exact contract |
| Legacy modifier | plan-family bias only, 3 basho | staff-loyalty + cultural-momentum canon effects missing | kernel-target (C1b/L5) |

## Surfacing & player parity

| Decision family | Current architecture | Validated defect | Target status |
|---|---|---|---|
| `NPC_MANAGER_DECISION` feed | per-domain surfacing with category/decision strings | sound base; no rationale/constraints/outcomes | kernel-target — C13 projections (L7) |
| Player advisor | consumes same banded perception builders | independent hardcoded rules, not shared assessments | kernel-target — shared truth (C13) |
| Fog symmetry | perceived seeds, banded perception — substantively strong | league-wide rivalry table input is the notable violation | kernel-target — heya-scoped |

## Validation corrections integrated into this inventory

- Agent execution impacts ARE merged into the weekly decision impact (not discarded).
- Perception cache IS written weekly.
- Monthly auto-investment ALREADY uses canonical finance (the draft's assumption was disproved; the sharper defect is the weekly channel's scale-cap bug).
- Rescue paths DO emit distinguishing events (`association_bridge_grant` / `faction_appeal` / `emergency_sponsor_drive` incidents) — probe-derivable.
- Signing bids ARE surfaced in `NPC_MANAGER_DECISION` events with amounts — but no money moves at signing; recruitment cost is the flat ¥100k/wk budget inside burn.
- The "4–6× burn divergence" figure described the pre-fix auto-investment estimate, not the general flat-lens error; realistic divergence is 1.5–3×, worst for small poor stables.

## Lane closeout log

_(appended at each lane close — what shipped, metrics before/after, deviations)_

- **L0 (this commit):** measurement harness landed — `scripts/sim/probe-npc-ai-behavior.ts` + binding artifact schema + telemetry counters (`src/engine/npc/decisionDiagnostics.ts`, non-behavioral; production determinism double-run byte-identical with instrumentation). Baseline artifact at `docs/audit/npc-ai-behavior-baseline.json`; perf baseline at `docs/audit/npc-ai-perf-baseline.json` (phase01_week_npc_ai ≈ 10.5ms mean, tickMonthlyNPC ≈ 1.6ms mean, off-season pipeline ≈ 52ms — lane budgets key off these).

**Key baseline findings (3 seeds × 5 years, measurements — not estimates):**

1. **Plan abandonment epidemic confirmed quantitatively.** rebuilding (24-week horizon) mean age at replan = **4.2 weeks**, talent_pipeline (24wk) = 4.9wk, faction_ascension (16wk) = 6.7wk; rebuilding abandon:complete ratio ≈ 254:33. Long plans cannot survive — worse than the vicious-cycle prediction.
2. **The rescue treadmill is the dominant financial behavior.** 853 rescue executions vs 2 myoseki purchases in 5 years across 45 heyas; 664 of 853 rescues are sponsor drives (free cash), and **zero formal loans ever issued** — the grant treadmill keeps heyas above the loan threshold, so the canonical loan system is behaviorally dead while free cash flows.
3. **Rivalry management is behaviorally inert, not just confused.** Zero rivalry escalations and zero focus_rival confusions across 3×5×45 heya-years — despite the input being an unfiltered league-wide table of ~11,000 pairs per review.
4. **Mood death proven:** census across ~270 oyakata is 100% "content" at every horizon end.
5. **Rotation cost quantified:** 2,799 heya-weeks skipped per seed (~43% of heya-weeks), identical across seeds (structural).
6. **Stall penalties fire constantly:** 1,319–1,617 per seed — consistent with the structural-spuriousness analysis (basho-cadence metrics can't improve weekly).
7. **Corrective surprises:** system-backfill share is only 1–3% of signings (organic bidding absorbs most vacancies — the L4A emphasis shifts to attention portfolios and scouting missions, not backfill restriction); contradictory postures are rare (0–3 per seed) but real; cooldowns bind heavily (3,504 blocks) and reserve blocks are significant (676). Foreign occupancy at 79% of heyas is high vs real-league plausibility — calibration texture for L8.
8. **Process deviation disclosure:** the probe's `--self-check` determinism smoke was written alongside the probe rather than strictly red-first (the schema unit test WAS red-first with captured red state). The slow-suite gate `tests/slow/audit/npcProbeDeterminism.test.ts` now pins it going forward.
9. **Timings-baseline note:** two pre-existing fast-suite entries (growthMagnitude, recapCommitteeFeed) measured 92.9s/29.8s during regeneration due to foreign-probe CPU contention on the host; verified fast in isolation (~500ms combined) and restored to trusted HEAD values (22ms/16ms).

**L0 universal-battery record:** typecheck exit 0; lint exit 0; fast suite 13,037/13,037 green (one mid-run timeout-flake in foreign `uranai/directions` under foreign-probe CPU contention — TestTimeoutError not assertion, passes in isolation at 725ms, green in the final run); probe determinism slow gate green (133s); production determinism double-run byte-identical (25,795,015 bytes both runs); probe self-check PASS; baseline artifact schema-valid, 12/12 assertions pass. Slow gates 24/25 files green (73/75 tests): the only failures are 2 orphan-audit self-test failures in `.devin/audit/baseline-orphans.json` — **pre-existing committed breakage** (summary.total 257 vs 256 entries; unticked-services 12 vs 11; file byte-identical to HEAD, test file untouched by L0, failure invariant to this lane's work). Ownership: the orphan-catalog curation stream (commit 426690793) — deliberately not repaired here since the catalog is a curated worklist and regeneration scans the live worktree. `perf-delta.ts` conformance-fixed during closeout to accept both bench-pipelines and npc-profiler artifact shapes with the §5.2 `baselineMs/currentMs/ratio` deltas schema; smoke-verified self-diff ratio 1.000 on both shapes plus shape-mismatch rejection. Production diff audit: zero removed/altered behavior — all `src/engine` changes are additive telemetry counters or semantics-preserving refactors to interpose them (`systemBackfill` threading feeds attribution only; the bid-policy bypass logic is pre-existing).

- **L1 (commits 2920507a8 + the acceptance-resolution commit carrying this note):** canonical manager-trait schema + unified financial truth landed. `ManagerTraits` (16 traits, [0,1], 3-decimal quantized, archetype-anchored) replaces the legacy 5-trait 0–100 `OyakataTraits` across generation, succession (C1b career-inheritance), trustee conversion, player founding, codec, fixtures, and all consumers; quirks are typed ids, generation-immutable, displayed through `MANAGER_QUIRK_LABELS`. `buildFinanceAssessment` (C2) is the single exact financial-truth derivation — all seven lenses refactored onto it: weekly FinanceAgent context (one assessment per heya-review, shared with plan-constraint runway), NPCFinanceCalculator myoseki runway, recruitment runway-aware bids, sponsor courtship runway + escape valve, LeaguePerception (flat-estimate fallback DELETED — cached bands only, exact cross-heya funds never leak), TacticalCoordinator min_reserve (hardcoded band→months table deleted, exact runwayMonths threaded), execution.ts spend floors (flat ¥5M → monthlyBurn × min(reserve,2) small-spend / × reserve portfolio). Facility upgrade scale bug fixed: weekly executor cap was 5 vs canonical MAX_FACILITY_LEVEL 100 — dead channel revived through canonical `investInFacility` pricing parity. Dead literals removed: `"cautious"` runwayBand branches (type-impossible), four approximate burn constants (`MONTHLY_BURN_PER_RIKISHI`, `NPC_RIKISHI_BURN_ESTIMATE_MONTHLY`, `NPC_FACILITY_BURN_MULTIPLIER`, `NPC_FALLBACK_MONTHLY_BURN_ESTIMATE`), four dead governance trait-threshold constants. Save version → 1.27.0 (zero backwards compatibility per charter; old-shape saves reject). RUNWAY_THRESHOLDS comment corrected (always months, never weeks).

**Migration-surface defects found and fixed during acceptance (the migration's own validation dividend):**
1. **Six dead production branches revived** — canonical 0–1 inputs compared against legacy 0–100 thresholds through intermediate variables the codemod could not see: `NPCStrategyService` tradition/ambition ≥ 75 (→ 0.75, training-focus + scouting-priority channels), `npcAIWorkers` ctx.ambition > 40 (→ 0.4, exhibition acceptance), `phase01_basho_npc_tactics` compassion ≥ 50/60 (→ 0.5/0.6, kyujo withdrawal compassion gates), `npcSponsorStrategy` TRAIT_PATIENCE_THRESHOLD unscaled in constants file. The scale migration proved these branches had been dead since the schema introduction.
2. **NPCFinanceCalculator myoseki runway** was the roster approximation — now exact; weight-journey funding tests re-derived against canonical burn.
3. Zero-burn sentinel semantics corrected: legacy `calculateRunwayMonths` returned 0 (maximally distressed) for zero-burn stables; exact truth yields 999 (infinitely solvent) — escape-valve sponsor courtship no longer gated shut for them.

**Test-suite migration record:** 41 initial failures → classified into structural gates (duplicate-export, function-length, serialization — all fixed properly, not listed), obsolete semantic pins (migrated to exact-truth derivations, never arithmetic guesses), rotten-scale inputs (45+ literals normalized; W6.5-obsolete pins rewritten for synthesis semantics), golden masters (11 snapshots regenerated after line-by-line diff review — every delta explained by the finance-cognition correction or the trait-schema migration, zero unrelated drift). Migration-commit-era state: 13,082/13,083 fast — the single failure was `testQualityRatchet` on foreign in-flight `mood.test.ts` deletion (uncommitted, not owned by this lane; baseline entry pinned to HEAD-scanned values per protocol). The acceptance-resolution round then took the suite fully green — see the battery record below.

**L1 probe comparison (3 seeds × 5 years, artifact schema v2):** rescue executions fell sharply across all seeds (alpha 853→600, beta 964→764, gamma 1060→789 — a 25–30% treadmill reduction) while mergers/insolvencies/closures stayed near zero and wealth gini stable (±0.02) — consistent with exact-truth cognition producing earlier, smaller corrective behavior rather than crisis rescues; contradictory postures remain (kernel absent, as the spec predicts); reserve blocks fell (676→565, 1018→759, 926→526) — exact burn-derived floors are less crude than the flat ¥5M; publication-lag census mismatch counts 2/3/0 (diagnostic-only, see resolution note); mood census remains 100% content and wakeups/scout-missions zero (later lanes, pinned by assertions).


**L1 probe-census resolution (acceptance-gate deviation, documented per §5.3 triage discipline):** the lane spec's runway-equality acceptance — "probe extension asserts all modules report identical runwayMonths for the same heya-week, literal equality" — was implemented as a cache-vs-fresh census (`heya.runwayBand` vs end-of-sim `buildFinanceAssessment`). The 5-year re-run failed it 3/3/6-per-seed, and the failure analysis produced three genuine findings:

1. **The census as implemented is architecturally impossible to pass.** `heya.runwayBand` is a weekly-published point-in-time public band; funds move after publication (NPC execution spends same-tick, daily food charges in phase01_daily_economy, prize injections). Every measured mismatch was a boundary straddle of 0.15–0.78 months of runway drift — never a formula divergence (`calculateHeyaWeeklyFinances` and `buildFinanceAssessment` are arithmetic-identical given identical inputs: verified `WEEKS_PER_MONTH` = 4 both paths, same sentinel 999, same banding function). Since no publication cadence can mirror continuous cash movement, literal cache equality cannot hold in any architecture that has a cache at all.
2. **The spec invariant's substance holds by construction and is now statically enforced.** All seven lenses call the single canonical `buildFinanceAssessment` with identical inputs inside the frozen weekly review pass — divergent values are impossible without bypassing the builder, and the lensUnification static guard now additionally bans direct `calculateHeyaWeeklyFinances` imports in `src/engine/npc/**` outside the assessment builder itself (positive single-derivation enforcement, zero-runtime-cost regression protection).
3. **The investigation caught three genuine production defects, all fixed:**
   - **Publication ordering flaw** (phase01_week_economy): the public band was banded from pre-settlement funds while `nextFunds` wrote the post-settlement position in the same update — a systematic one-week publication lag, inconsistent with the monthly boundary sync which already banded post-update funds. Fixed: weekly publication now bands the settled position (`nextFunds / burn`).
   - **Own-ledger truth leak** (execution.ts): `spendConstrained` read the stale public cache while the exact assessment was computed two lines below. Fixed: gate reads `financeAssessment.band`.
   - **Own-ledger truth leak** (agents.ts): FinanceAgent context runway band came through the banded perception cache copy. Fixed: exact assessment band. The fixture-contamination fallout (`npcWeeklyDecisions` — default ¥5M fixture is genuinely runway-critical, so the finance-conservative cap legitimately fired) was repaired by funding the fixture, not by weakening the production channel — the pre-fix test only passed because the mock bypassed financial reality, the exact divergence class L1 exists to eliminate.

**Deliberately unchanged (documented design positions):** `perception.runwayBand` / StrategicPlanner scoring continue reading the published band — strategic posture scoring is canon-banded perception by design and the publication cadence is realistic institutional knowledge; C3 perception redesign is L2 scope. `governanceReview`'s distressed gate reads the published band — the JSA acting on published financial reality is defensible institutional texture, and the monthly sync refreshes it post-update in-phase. `factions.ts` / `LeaguePerception` read cached bands cross-heya — that IS the fog-correct channel; exact cross-heya funds must never leak. Event payloads carry the band as display data.

The probe assertion block drops the impossible equality check; `runwayBandMismatchCount` remains a reported diagnostic metric. This is a correction of a misimplemented measurement specification with evidence, not a relaxation of the lane's invariant — the invariant (one canonical derivation for all decision lenses) is enforced more strongly than any probe could, by construction plus static guard.

**L1 universal-battery record:** typecheck exit 0; lint exit 0; fast suite exit 0 — **13,124/13,124 passed** (1402/1402 files; the foreign quality-ratchet artifact resolved when the foreign stream committed); determinism double-run byte-identical at BOTH scales — basho (26,323,110 bytes) and year (42,557,582 bytes); probe self-check PASS byte-identical; probe 3×5 artifact all 12 assertions pass; test-timings/test-quality baselines regenerated with diffs scoped to lane-owned files only. Red-state artifacts at `scratch/validation/npc-cognition/L1/` (gitignored): 2 import-resolution + 17 behavioral failures pre-implementation, all 5 red-test files green post-implementation. Slow-gate status: documented pre-existing foreign breakage in the orphan-audit baseline (summary.total 257 vs 256 entries — curated-catalog stream ownership, unchanged since L0); lane-relevant gates verified green individually.
