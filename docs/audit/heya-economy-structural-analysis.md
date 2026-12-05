# Heya economy structural analysis — D3 income-side starvation

> Status: ANALYSIS — mechanism-level, constants-verified 2026-12-05 @ `7dea12b2e`
> Methodology: static analysis of the three heya-funds channels (weekly FinanceCalculator,
> daily food, monthly boundary overhead) with per-archetype arithmetic. Awaiting quantitative
> confirmation via `scripts/measure/measure-breakdown.ts` + the 25-year diagnostic re-run.

This document is the "explain the income-side starvation trajectory" deliverable of
deferred-backlog item D3 (scope item 1). It explains the mechanism before any rebalance;
no tuning constants were changed as part of this analysis.

## The three money channels

Heya funds move through exactly three pipelines — there is no fourth:

| Channel | Frequency | Content |
| ------- | --------- | ------- |
| `phase01_week_economy` | weekly | `calculateHeyaWeeklyFinances` — grants, subsidy, koenkai, sponsors vs fixed overhead, upkeep, recruitment |
| `phase01_daily_economy` | daily | food: `DIET_COSTS[diet]` per rikishi per day (maintenance ¥1,000) |
| `phase05_monthly_boundary` → `processHeyaEconomics` | monthly | per-rikishi overhead: `SEKITORI_OVERHEAD_MONTHLY` / `NON_SEKITORI_OVERHEAD_MONTHLY` (¥40k); loans, facility wear, NPC auto-investment |

## Per-rikishi net contribution (¥/week, all channels normalized)

Subsidy income is rank-keyed (`JSA_PER_WRESTLER_SUBSIDY_MONTHLY`); cost is the sum of
overhead (rank-keyed), food (maintenance diet), and the per-rikishi fixed-overhead share
(¥20k/wk). Sponsor/koenkai income is heya-level, not per-rikishi, so it is excluded here.

| rank | subsidy/wk | overhead/wk | food/wk | fixed/wk | **NET/wk** |
| ---- | ---------: | ----------: | ------: | -------: | ---------: |
| yokozuna | 625,000 | 375,000 | 7,000 | 20,000 | **+223,000** |
| ozeki | 500,000 | 300,000 | 7,000 | 20,000 | **+173,000** |
| sekiwake | 300,000 | 225,000 | 7,000 | 20,000 | **+48,000** |
| komusubi | 250,000 | 200,000 | 7,000 | 20,000 | **+23,000** |
| maegashira | 100,000 | 150,000 | 7,000 | 20,000 | **−77,000** |
| juryo | 50,000 | 87,500 | 7,000 | 20,000 | **−64,500** |
| makushita | 12,500 | 10,000 | 7,000 | 20,000 | **−24,500** |
| sandanme | 7,500 | 10,000 | 7,000 | 20,000 | **−29,500** |
| jonidan | 5,000 | 10,000 | 7,000 | 20,000 | **−32,000** |
| jonokuchi | 3,750 | 10,000 | 7,000 | 20,000 | **−33,250** |

**Every rikishi below komusubi is a net cost center; the crossover is mid-sanyaku.**
A juryo or maegashira sekitori is *more* loss-making than a low-ranker because his
overhead scale jumps 4–9× (¥350k/¥600k monthly) while his subsidy only scales 2.5–5×.

## Why this inverts the real-world economy

In the model, a sekitori's economic output accrues entirely to the rikishi personally:

- **Kensho**: `KENSHO_SPLIT` — cash + retirement go to the rikishi's `economics`, plus a JSA
  admin fee. The heya receives **nothing** from kensho envelopes.
- **Prize money / mochikyukin**: paid to the rikishi's personal economics; no heya share exists.
- **JSA sekitori salary**: credited to the rikishi directly (monthly boundary), correctly —
  but nothing routes back to the stable.

In the real world a sekitori is the stable's economic engine — he draws the koenkai's
growth, jungyo appearance demand, merchandise, and informally contributes to upkeep.
The model has the *mechanism* for the first channel — `computeHeyaPrestigeScore` +
`computeStarPower` drive sponsor satisfaction/retention (`sponsorshipMutations.ts`) —
but it only governs **churn**, and the magnitude evidently does not offset the direct
cost inversion for juryo/maegashira. Jungyo appearances generate **no heya income** at all.

This explains the documented anomaly that **multi-sekitori stables appear in the insolvent
set**: each juryo/maegashira adds −¥64.5k/−¥77k per week of structural drag. Three such
sekitori ≈ −¥210k/wk before anything else — a hole the koenkai must fill entirely.

## Heya-level baseline (before roster effects)

| income (weekly) | amount |
| --------------- | -----: |
| JSA fixed operational grant | ¥70,000 |
| gate redistribution (neutral ratio) | ~¥50,000 |
| oyakata salary income (JSA-model transfer) | ¥300,000 |
| **fixed-transfer subtotal** | **¥420,000** |

| expense (weekly) | amount |
| ---------------- | -----: |
| fixed operating overhead base | ¥250,000 |
| staff (per member) | ¥6,000 |
| facilities upkeep (level-scaled) | varies |
| infrastructure maintenance | varies |
| recruitment budget (discretionary) | ¥100,000 |

The baseline margin before roster costs and koenkai/sponsor income is therefore
**+¥170,000/wk minus staff/facilities/recruitment** — thinly positive at best, and the
recruitment budget alone nearly zeroes it.

## The recruitment clamp is cosmetic — intake is NOT financially coupled

`calculateHeyaWeeklyFinances` charges a ¥100k/week "recruitment budget" and clamps it
away when income < totalBurn. **Correction after tracing the intake pipeline: nothing
reads this budget.** Neither `TalentPoolNPCRecruitment` nor `TalentPoolMaterialization`
references funds, runway, or affordability — candidate generation, suitor competition,
and signing proceed identically for rich and poor stables. Offers are suitor-competition
events, not big signing-fee transactions. The clamp therefore does NOT mechanically
convert financial stress into intake starvation; the economy↔intake coupling, if real,
must arise elsewhere (roster-collapse closures dispersing/removing rikishi, demographic
generation-vs-retirement balance, or roster-target dynamics). This is exactly the kind of
mechanism error the measurement pass exists to catch — the per-channel quantitative probe
(`scripts/measure/probe-heya-economy.ts`) closes the accounting identity before any lever
is chosen.

## The decisive variable: koenkai band

Koenkai income (heya 70% portion, weekly):

| band | ¥/week |
| ---- | -----: |
| none | 35,000 |
| weak | 87,500 |
| moderate | 262,500 |
| strong | 612,500 |
| powerful | 1,225,000 |

The spread is 35×. Stable financial health is effectively a koenkai-strength problem,
and koenkai strength is a prestige/star-power problem — meaning sporting success must
convert to income through exactly one narrow gate: sponsor retention/churn arithmetic.
Nothing rewards winning *directly*; nothing heya-specific scales with gate/attendance
beyond the league-wide redistribution multiplier.

## Candidate rebalance levers (NOT yet applied — for the measurement-driven pass)

1. **Sekitori upkeep contribution**: route a share of sekitori income (kensho cash or
   salary) back to the heya — mirrors real stable economics and directly un-inverts the
   juryo/maegashira sign. Even a 20–30% contribution flips maegashira to break-even-ish.
2. **Koenkai growth coupling**: make band/membership *growth* (not just churn-retention)
   respond to prestige/star-power, so successful stables compound.
3. **Jungyo appearance income**: exhibition participation is currently income-free for
   heyas; appearance fees are a real-world revenue line and a natural sekitori-value channel.
4. **Per-rikishi fixed-overhead share**: ¥20k/wk per body regardless of rank may overweight
   roster size vs rank quality (jonokuchi kids don't each cost a full share of the building).
5. **Recruitment clamp interaction**: if the clamp is the intake-starvation mechanism,
   decide whether NPC recruitment funding should be a separate non-clamped line.

Each lever must be measured with paired pre/post seeds (per D3 scope item 4) — the
structural arithmetic here identifies *where* the sign flips are, not which lever is best.

## Verification status

- Constants and channel structure verified against source @ `7dea12b2e` (links above).
- Arithmetic in the per-rikishi table is exact from constants; the heya-level baseline
  uses the neutral gate ratio.
- NOT yet verified: distribution of actual income across channels in the live sim
  (`measure-breakdown.ts`), 25-year paired diagnostic. Both pending quiet-machine time.
