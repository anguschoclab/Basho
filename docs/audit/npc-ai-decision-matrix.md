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
