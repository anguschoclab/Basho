# Heya economy structural analysis — D3 income-side starvation

> Status: ANALYSIS — mechanism-level, constants-verified 2026-12-05 @ `7dea12b2e`
> **STALENESS NOTICE:** point-in-time structural analysis; figures may be superseded by later economy tuning.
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

## Measured reconciliation @ HEAD (`4936cb9ef`) — 2026-12-05

The verification step overturned the "structural starvation" framing. Two instruments:

**1. Weekly-breakdown probe** (`scripts/measure/probe-heya-economy.ts`, canonical
`advanceOneDay` path — an early version used `advanceDaysFast`, which skips daily
micro-phases outside basho; artifact caught and fixed): across the first 3 years the
*average* heya is rich and getting richer — funds ¥48.8M → ¥120M, operating net
+¥1.5M/week, **0% of sampled heya-weeks operating-negative in every bucket**, and
sponsor tier income (~¥2M/week average) dominates all other channels even for
`none`-band koenkai heyas. But actual funds deltas diverge from explained operating
channels by roughly **−¥0.9M/week** — money is leaving through channels outside the
weekly model: NPC facility/infrastructure investment, loan cycles, one-offs.

**2. Canonical 10-year diagnostic** (`diagnostic-25yr-sim.ts`, runAutoSim path, HEAD):
insolvency reproduces exactly as the backlog documented — 5 → 10 → 15 → **19** insolvent
heyas over the first four years, then declining 11 → 10 → 4. The insolvent set matches
the structural signature predicted above: Isegahama chronically insolvent with a 34–40
rikishi roster and 1–4 sekitori (big-roster cost trap), multi-sekitori stables
(Tatsunami 5sek, Kokonoe 5sek, Yamahibiki 4–5sek, Kise 5sek — the sekitori inversion),
and persistent thin-roster never-escapees (Shikoroyama, Oshiogawa, Nakamura, Nishiiwa).

**Reconciled mechanism — not starvation, but a shakeout plus an investment ratchet:**
- Heyas do not starve on operations. Operating income is positive nearly everywhere.
  They go bankrupt through the residual channel — discretionary NPC investment
  (facility upgrades carry 1.5×–4× cost multipliers at level 40/60/80) and loan
  cycles, spending cash faster than operations replenish it, then getting stuck with
  an elevated permanent upkeep base.
- The pattern is non-monotonic (peaks year ~4, then recovers) because it is partly an
  **initial-conditions shakeout**: heyas whose founding roster/finance structure
  doesn't fit the cost model go under, close, and survivors accumulate. Yet a chronic
  band of 4–11 insolvent heyas persists — consistent with the backlog's later-years
  evidence — so the shakeout is not the whole story.
- Sponsor income is winner-take-all compounding: averages accumulate while the tail
  starves. Distribution, not mean, is the right frame.

**What this changes for lever design:** the fix is unlikely to be income-side grants.
Candidate levers in priority order: (a) NPC investment discipline — the auto-investment
runway test uses an honest all-in burn (fixed in an earlier wave) but evidently still
permits bankrupting spend, so examine the cash-reserve floor it keeps; (b) the loan
cycle's interaction with investment timing; (c) the sekitori inversion — non-sanyaku
sekitori are structural cost centers with no heya share of kensho/prize money;
(d) sponsor-income concentration — whether churn/retention produces the skewed tail.

**Attribution measurement COMPLETE — 2026-12-05** (`probe-residual-attribution.ts`,
6-year canonical-path run, 13,995 heya-weeks): the residual is decomposed.

### Where the money actually goes

- **Total residual −¥12.3B, mean −¥880k/week** per heya across the population.
- **Loans: never observed.** NPC heyas take zero loans in 6 years — the loan-spiral
  hypothesis is dead.
- **Infrastructure commissioning: never observed.** Dead end too.
- **Facility-purchase weeks (13% of heya-weeks) carry 71% of the negative residual
  volume** (−¥8.8B; mean −¥4.98M in those weeks). Estimated facility spend covers
  ~48% of it — the rest is coincident invisible bleed — but discretionary facility
  investment is the largest single identifiable cash sink.
- **Quiet weeks (87%, no investment/loans/infra) still bleed −¥290k/week mean.**
  This is the invisible fixed drain — and it is now explained by source reading:

### The invisible channels — the canonical breakdown lies by omission

`FinanceCalculator.calculateHeyaWeeklyFinances` is the only breakdown source the
player ever sees, but material cash channels bypass it entirely and hit
`heya.funds` directly in monthly-boundary processing:

1. **Staff wages are double-charged.** Weekly: `staffCount × STAFF_UPKEEP_PER_MEMBER`
   (¥6k/wk = ¥24k/month per member) inside the canonical breakdown. Monthly:
   `wageYen` per staff member (~¥40k + skill×¥30k + noise ≈ **¥70–110k/month each**)
   deducted direct from funds in `tickMonthlyStaffContracts`. True staff cost is
   4–5× what the player-facing sheet shows — a 5-staff heya bleeds ~¥380k/month
   invisibly. Either the two lines are redundant (a double-counting bug) or the
   split is unlabeled and undisclosed (an honesty bug); both need repair.
2. **Koenkai demand fees** — supporter-club demands cost ¥100k–250k per complied
   demand, direct from funds, invisible in the breakdown.
3. **Facility wear repairs** — condition degradation triggers repair costs direct
   from funds (`tickFacilityCondition`), also invisible.

### The insolvent-heya anatomy (seed probe-residual-v1)

HY-EC797F77 (roster ≤15, sekitori ≤1): lifetime residual −¥384M; ~¥109M across 46
facility-purchase weeks **plus −¥212M in quiet weeks** (−¥682k/week — more than
double the population mean, consistent with staff-wage and koenkai-demand exposure
scaling). Operations were positive (+¥1.59M/week explained) and could not keep up
with the combination of discretionary investment and invisible fixed bleed.

### Revised lever priorities (evidence-backed)

1. **Honesty first: route all monthly cash channels through the canonical
   breakdown** — staff wages, koenkai demand fees, facility wear must appear in
   FinanceCalculator (or a documented monthly complement). No balance judgment is
   legitimate while the player-facing ledger omits the majority of true expenses.
2. **Resolve the staff double-charge** — pick the intended cost model (wages as
   the real cost; upkeep as redundant or explicitly distinct) and make it singular.
3. **NPC investment discipline remains validated** — discretionary facility spend
   is the largest residual sink even after the 3-month reserve floor; examine
   whether NPCs value the investment return correctly (capability converted vs
   income foregone).
4. **Koenkai demand frequency/compliance economics** — a heya's own supporter club
   is a net cost center at current fee magnitudes for exactly the heyas that can
   least afford it.

**Ledger-honesty migration LANDED — 2026-12-05** (same day, post-attribution):

The invisible channels identified above are now routed through the canonical
weekly breakdown, and the double-charge is resolved:

1. **Staff cost unified** — `FinanceCalculator` now carries the ACTUAL wage bill
   (`monthlyWageBill` amortized weekly; legacy unwaged staff keep the old flat
   rate as fallback). `tickMonthlyStaffContracts` no longer deducts wages — it
   only processes contract expiry. The flat per-member upkeep line is gone as a
   separate charge: staff cost is single, visible, and honest. Net effect is a
   real cost DECREASE versus the de facto double-charged era.
2. **Food migrated** — per-rikishi diet cost now accrues inside the weekly
   breakdown (sum of diet × 7); `phase01_daily_economy` no longer deducts it
   daily (kept only as transient-delta surfacing).
3. **Rank-keyed overhead migrated** — sekitori/non-sekitori overhead now accrues
   inside the weekly breakdown (monthly ÷ 4); `processHeyaEconomics` no longer
   deducts it monthly (JSA salaries to rikishi untouched — correctly not a heya
   cost). The monthly runway-band sync now derives from the canonical burn
   instead of the old partial measure.
4. **npcInvestment burn honest by construction** — the manual food/overhead
   additions removed (they became double-counts); the investment runway test
   now evaluates against true all-in burn automatically.

Cash-flow shape change: lumpy monthly/daily deductions are now smooth weekly
charges. Total cost is identical in expectation for food/overhead; staff cost
dropped to the intended single charge. What remains episodic and outside the
recurring projection BY DESIGN: facility wear repairs, koenkai demand fees,
signing fees/severance, facility investment, fines — these are event-driven
one-offs, surfaced through the event/digest system when they occur.

**Second defect found and fixed — NPC facility pricing parity** (`73428aa3f`):

The weekly NPC execution path (`applyFacilityUpgrade` in npc/execution.ts) charged
a flat **¥20M per facility point** — unreconciled legacy drift from before the
level-scaled pricing table existed. The player pays ¥200k–800k per point through
`investInFacility`; NPCs paid 25–100× that for the identical good. The path now
routes through the canonical `investInFacility` itself, so parity holds by
construction. Provenance: the flat price predates the Oct-27 reorg; the monthly
auto-investment system (canonical pricing) landed Nov-6 and was supposed to
supersede it.

**Attribution corrections (honesty notes):**

- The staff-wage attribution for the quiet-week drain was partly wrong. After the
  migration, quiet weeks still bleed ~−¥310k/week mean — so the drain is dominated
  by channels that were never wages: episodic koenkai demands, facility wear,
  signing/severance, fines, cultural actions, scout missions, physio.
- Cross-seed probe comparisons are invalid for magnitude (sponsor distributions
  dominate variance). Valid measurement requires same-seed paired runs.
- Methodological clarification: since `phase01_week_economy` moves funds by exactly
  `revenue − expenses`, the probe residual IS the sum of non-canonical mutations
  plus snapshot noise (roster/rank/membership changes mid-week) — not a mystery
  in the canonical model itself.

**Decisive verification in flight:** the paired 10-year diagnostic (same scenario
as the pre-fix baseline: insolvency 5→10→15→19 peak then chronic 4–5 band) run
against the post-fix tree. If insolvency collapses, the two landed fixes +
reserve floor are validated as the mechanism; if not, the episodic-channel
attribution becomes the next measurement.

**Paired 10-year verification — post-fix vs pre-fix baseline** (same diagnostic,
same scenario; pre-fix captured before the ledger migration, post-fix after both
fixes landed):

| year | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| ---- | - | - | - | - | - | - | - | - | - | -- |
| pre-fix insolvent  | 5 | 10 | 15 | 19 | 11 | 10 | – | 4 | 4 | 5 |
| post-fix insolvent | 5 | 6 | 10 | 10 | 13 | 6 | 5 | 4 | 2 | 4 |

Verdict: **measurable improvement, not a solution.** Peak insolvency reduced
19→13 (−32%), late-era chronic band 4–5 → 2–4, year-2/3 escalation halved.
But the escalation shape persists, **6 heyas still close permanently of
financial insolvency** over 10 years (vs 8 succession_no_heir), and the
signature cases are unchanged — Isegahama at 33–35 roster still insolvent,
multi-sekitori stables (Tamanoi 9 sekitori!, Dewanoumi 5, Kokonoe 5) still
dominate the insolvent lists.

**What this proves by elimination:** the accounting defects and investment
pricing were real but secondary. The primary residual mechanism is the
**sekitori inversion** — income does not couple to sporting success. A heya
with 5–9 sekitori carries the highest overhead in the game yet earns no
heya share of kensho/prize money, and koenkai membership growth from rikishi
success is evidently too weak to compensate. Heyas are passive cost centers;
sporting success is a cost, not an asset. That is backwards versus real sumo
(sekitori are a stable's revenue engine) and produces exactly the observed
signature: the more successful the roster, the faster the bankruptcy.

**Evidence-ordered next levers:**

1. **Income-side coupling (the inversion fix)** — quantify and strengthen the
   channels by which sekitori success feeds heya income: koenkai membership
   growth per winning sekitori, gate/merchandising distribution keyed to heya
   drawing power, sponsor tier response. Until success pays, no cost-side fix
   can be more than a palliative.
2. **Roster-bloat channel** — Isegahama reaching 33–35 implies a bypass outside
   ordinary vacancy allocation (academy intake or merger absorption). Measure
   which; then decide whether discipline belongs there.
3. **Episodic-channel economics** — the quiet-week residual (~−¥310k/wk mean)
   is koenkai demands, wear, signing/severance, fines. Instrument direct funds
   mutations if #1 and #2 don't close the gap.

**Lever #1 — the sekitori inversion measured and root-caused** (probe:
`scripts/measure/probe-sekitori-roi.ts`):

Direct measurement across 7,020 heya-weeks confirms the inversion and exposes
its mechanism. Net weekly position by sekitori count: 0sek +¥1.3–1.7M/wk,
1sek +¥1.6M, 2sek +¥1.3–1.6M, then falling steeply — 4sek +¥117k, 5sek +¥536k,
6sek +¥30–866k. **Each marginal sekitori beyond the second destroys net
position** — the more successful the roster, the leaner the heya. The only
income line that scales with sekitori is the JSA subsidy; the koenkai income
line is flat ¥35k/wk (= the "none" band rate) across ALL buckets in EVERY
probe variant.

Root-cause chain for the dead success ladder (prestige → koenkai band → income):

1. **Eligibility defect (fixed, committed):** the band-upgrade recruitment
   filter required `!s.active`, but every sponsor is permanently `active:true`
   — worldgen creates them active, the entrant trickle creates them active,
   and churn deliberately keeps them active as free agents. The filter passed
   literally nobody. Fixed to seating-based eligibility (unseated = eligible);
   the league-wide `claimedSponsorIds` prefill already prevented double-seating,
   making the flag check redundant as well as wrong. Regression coverage added
   in SponsorshipService.test.ts (41/41 green).
2. **Feedstock starvation (fixed, unverified):** the worldgen pool was sized to
   almost exactly seating demand (240 sponsors vs ~225 seats) — even with
   correct eligibility there is nobody to recruit. Pool now sized 1.4×
   (336 at scalar 1) so a free-agent market persists.
3. **Entrant trickle too thin:** 0.35/basho × 1 sponsor ≈ 2/year league-wide
   against upgrade demand capped at 2/basho PER HEYA. If the worldgen surplus
   erodes, this becomes the binding constraint — self-regulating entrants
   (spawn when unseated T1–T3 count is low) is the designed followup.
4. **Measurement-path caveat:** pure `advanceOneDay` tick sims never invoke
   `runPostBashoInstitutionalSteps` (churn + band adjustment) — the live game
   runs them at interactive endBasho and AutoSim calls them explicitly. Probes
   must wire the institutional steps at the active_basho → post_basho
   transition or they measure a dead ladder regardless of correctness.

**Verification still owed** (blocked at measurement time by concurrent
generation-refactor breakage in the working tree): re-run probe-sekitori-roi
with wiring + both fixes; confirm koenkai income rises with sekitori count and
bands track prestige targets. Then calibrate magnitudes if mid-tier success
still doesn't pay, and run the paired 10-year diagnostic.


**Verification complete (runAutoSim harness, 3-year slices):** the ladder
fires end-to-end — 0% band/target mismatch across 132 heya-year samples,
monotonic income scaling: koenkai ¥35k/wk (0sek) → ¥96k (2sek) → ¥437k
(6sek) → ¥918k (7sek) → ¥1.2M (8+sek). Net position positive at ~6+
sekitori; elite composition (2+ sanyaku, prestige 70) +¥387k/wk vs
journeymen −¥411k/wk. **The inversion is inverted — success now pays.**

Newly exposed: the bottom of the pyramid is all net-negative (−¥187k to
−¥377k/wk for 0–5 sekitori). Partly correct realism, partly calibration:
member acquisition capped at 2/basho/heya (successful heyas hold only 2–3
members after 3 years vs old worldgen-seated 5–7), and the measurement was
taken while worldgen seating was mid-refactor (duplicate seating — 216
slots referencing 7 unique sponsors; all-none initial bands), starving the
member-income baseline. Calibration queue once generation stabilizes:
member acquisition rate, band income magnitudes, crossover point (~6
sekitori is too steep — real stables profit from 1–2), paired 10-year
diagnostic.

**Calibration complete — equilibrium measured with correct initial conditions**
(constants in economyExtended.ts; machinery in sponsorshipMutations.ts):

Two structural defects exposed and fixed: churn thresholds were unattainable
(hardcoded 20/50/100 vs attainable satisfaction ~10-40 — even a 2-maegashira
stable lost every sponsor at first review) and recruitment fired only on
upward band transitions, so stable-band heyas could never refill post-churn
depletion. Thresholds recalibrated (local 5 / national 25 / patron 50 /
default 10); organic capacity fill added (none 1 / weak 3 / moderate 5 /
strong 7 / powerful 10 members, +2/basho pace, oscillation-safe satisfaction
gate). Worldgen defects also fixed: the "unknown" prestige literal that
forced all-none initial bands, and deterministic duplicate seating (220
slots referencing 7 unique sponsors).

Post-calibration equilibrium (3-year autosim probe, 132 heya-years):

| sekitori | 0 | 1 | 2 | 3 | 4 | 5+ |
| -------- | - | - | - | - | - | -- |
| net/wk   | −203k | −132k | **+198k** | **+884k** | **+888k** | +895k–2.6M |

**Crossover moved from ~6–8 sekitori to exactly 2** — the design target.
Member economy alive: counts scale 0→10 across buckets, member-tier income
reaches ¥1.5–2.3M/wk for successful stables. Elite compositions (2+ sanyaku)
net +1.7M/wk vs journeymen +109k/wk — quality still matters. Success is now
the economic engine it is in real sumo.

**Remaining calibration question — the floor:** 0-sekitori heyas bleed
−¥203k/wk (~¥10.6M/year), 1-sekitori −¥132k/wk. Starting funds ¥15M implies
bankruptcy in ~1.5–2 years for a stable that never develops sekitori. Whether
this is correct depends on the intended failure timescale — folding a
hopeless stable in 2 years is too fast; 5-10 years is realistic. Candidate
levers if the diagnostic confirms mass extinction: maegashira/juryo subsidy
calibration (−200k/−150k per month per body on the subsidy channel today),
none/weak band capacities, or the baseline cost floor.

**Final paired verification — the D3 economy repair is validated** (10-year
diagnostic, same scenario across all three states):

| state | trajectory (insolvent heyas per year) | financial closures |
| ----- | ------------------------------------- | ------------------ |
| pre-fix | 5→10→15→**19**→11→10→4→4→5 | 6 of 14 total |
| post-accounting fixes | 5→6→10→10→**13**→6→5→4→2→4 | 6 |
| post-income calibration | 4→5→6→4→4→5→5→**7**→4→4 | **3** of 12 |

The escalation shape is gone — flat chronic band of 4–7 instead of the climb
to 19. Financial closures halved (6→3). Most insolvency is now transient and
recoverable rather than terminal. And the signature inversion is gone: the
pre-fix insolvent lists were dominated by multi-sekitori stables (Tamanoi
9sek, Kokonoe/Tatsunami/Dewanoumi 4-5sek); post-calibration the insolvent are
zero-to-low-sekitori stables (Futagoyama 0sek, Tokitsukaze 0sek, Kise 0sek,
Nishonoseki 1-2sek). **Failure costs, success pays — as in real sumo.**

The repair arc in order of causality: ledger honesty (staff double-charge,
food/rank overhead into canonical breakdown) → NPC investment discipline
(reserve floor, canonical pricing parity) → success-ladder mechanics
(seating-based eligibility, free-agent feedstock, prestige-descriptor
worldgen, unique seating) → member-economy calibration (attainable churn
thresholds, organic capacity fill).

**Still open:** foreign-slot bypasses (16 in 25-yr evidence; 8 in the 10-yr HEAD
diagnostic) not yet investigated; succession funnel mapped but not measured against
this economy. The population-decline question (691→593 active rikishi) intersects
the intake economics — recruits are net-negative until sekitori, and the invisible
bleed raises the carry cost of every prospect.

---

## Postscript: demographic funnel measurement (succession-closure upstream)

After the economy repair, `succession_no_heir` became the dominant closure cause (9 of 12). The demographic investigation measured the intake/replacement loop directly (`probe-demographic-funnel.ts`, `probe-intake-funnel.ts` — both reusable instruments).

### Measured findings (5-year funnel probe, seed probe-demo-v1)

| year | active | target | gap | retired/yr | intake/yr | heyas |
|------|--------|--------|-----|-----------|-----------|-------|
| 2026 | 699 | 555 | 0 | 12 | 118 | 45 |
| 2027 | 696 | 555 | 0 | 33 | 30 | 45 |
| 2028 | 685 | 559 | 0 | 32 | 20 | 44 |
| 2029 | 649 | 564 | 0 | 47 | 10 | 42 |
| 2030 | 618 | 548 | 0 | 57 | 24 | 40 |

End-state roster distribution: min=6, p25=8, **med=13**, p75=19, **max=60**.

### Corrected diagnosis — the decline is convergence, not starvation

1. **Population stays ABOVE target the entire time** (618 vs 548 even in year 5). The observed decline is the world shedding worldgen overshoot toward the equilibrium target — correct controller behavior (`gap = max(0, target − active)` = 0 throughout, so no vacancies are allocated).
2. **The funnel is demand-limited, not supply-limited.** INTAKE_DIAG per year: ~7,800 visible candidate-views, ~15,000 bids placed, but `b_void_vacancy` voids ~15,000 bids/yr (99%) for lack of vacancies. Hidden-reserve supply is cap-driven (800 total across high_school/university/foreign, refilled fortnightly) — generation is nowhere near binding. When demand exists (year-1 windows), conversion delivers 113 signings. The pipeline works.
3. **Retirement accelerates on the worldgen cohort mortality curve** (12 → 57/yr by year 5, ~9% of actives). At target equilibrium (~555) expect ~50/yr replacement need. Whether vacancy-driven intake sustains that at equilibrium is structurally likely (supply is abundant; systemBackfill bypasses bid policies) but NOT yet measured — population had not converged even after 5 years.

### Genuine defects exposed

- **Mega-stable concentration**: `findMergerTarget` deliberately ignores roster size ("Real JSA has no roster cap" — mergers.ts:272). Result: one heya at **60 rikishi** vs median 13. Real-world practical maximum is ~40. Concentration compounds: thin stables close → rosters merge into large targets → league contracts (45→40 heyas in 5 years).
- **Worldgen overshoot**: initial actives (~590, growing to ~700 in year 1 via window flush) vs target 555 — the entire first decade is convergence dynamics, masking equilibrium behavior in every measurement. Calibration question, not a defect per se.
- **Succession heir-production failure in thin stables** (the actual closure driver): the heir bar (12 makuuchi or 20 sekitori basho) is unreachable for chronically thin lower-division stables — they never produce sekitori, hence never produce heirs, hence close at the master's 65th. This is realistic in kind (real small stables do close) but the rate (9/12 closures in 10yr vs real-world ~2-3/decade) is high. Candidate relief levers, in realism order: ichimon caretaker/transfer arrangements, the sanyo extension-to-70 mechanism (verify it fires), heir-loan activation (mechanism exists but fired zero times in 10 years — legends-first succession makes it vestigial).

### Open measurements for the next session

1. Equilibrium test: extend funnel probe to 12-15 years — does population stabilize AT target, and does vacancy-driven intake match the ~50/yr retirement rate?
2. ~~Why heir loans never fire~~ — RESOLVED, and the resolution inverts the premise. Instrumented measurement (HEIRLOAN_DIAG, 8-year probe) shows loans DO fire: 15 cliff events → 10 had heirs → 5 heirless → 2 non-viable (correctly excluded) → 3/3 viable rescues executed (100% rescue rate). The earlier zero-loan reading was a measurement artifact — the diagnostic output never logs individual heir_loan events in greppable form. One genuine divergence was found and fixed: hasQualifiedHeir's legend fallback lacked the over-65 age exclusion that findEligibleSuccessors applies, so geriatric unchaired legends (which accumulate under 100% myoseki saturation) would permanently satisfy the gate and block rescues in legend-rich eras. Rare early (hqh_legend hit once in 8 years) but structurally incorrect — fixed to mirror the canonical eligibility. CORRECTED CONCLUSION: succession closures are the realistic terminal outcome for non-viable dying stables, not a machinery failure. The thin-stable pipeline (why stables become non-viable) is the economic/prestige question already addressed in the D3 repair; whether the closure RATE is realistic is a balance judgment about dying-stable frequency, not a defect.
3. Sanyo extension firing rate (outgoing masters exit at 65 median — the 5-year grace appears unused).
4. Foreign-slot bypasses (15 in the 10-year diagnostic) — still open from the earlier audit list.

### Equilibrium verdict (12-year probe, seed probe-demo-eq) — replacement loop healthy

Extended measurement decisively answers the open question. Population converges from worldgen overshoot (696) to a stable equilibrium band (559–565 vs target 527–544) by year 7, then holds. The intake controller is demand-responsive as designed: intake collapsed to 6/yr at peak overshoot (2029) and ramped 40→46→45→61/yr as population approached target — matching retirements (43–55/yr, ~9% annual turnover ≈ 10-year mean careers, realistic). Heya count oscillates in a 37–45 band rather than monotonically contracting: foundings partially offset closures.

**Conclusions:**
1. The demographic replacement loop needs no fix — it is healthy end-to-end. Population collapse is not the mechanism behind succession closures.
2. Succession closures are correctly re-attributed to **heir-production failure in thin stables** (a career-outcome distribution issue) compounded by the structural near-impossibility of heir loans: the loan viability bar equals the closure bar, so stables that need loans are exactly the ones excluded from receiving them; and the legends-first fallback covers the remaining space until it doesn't. Relief levers are institutional (ichimon caretaker succession), not demographic.
3. Mega-stable concentration is persistent but stable at equilibrium (4–7 stables at 25+, max ~60) — a design-balance judgment, not a runaway failure.
4. Worldgen overshoot (~590 initial vs ~530 equilibrium target) distorts the entire first decade of every measurement — worth calibrating if early-game fidelity matters, cosmetic for long-run analysis.

### Academy pipeline parity fix (this session)

`promoteIntake` existed only on the player command path — NPC academies could be built, intake generated prospects, development ran weekly, but no NPC ever graduated anyone. Measured pre-fix: **zero cumulative academy graduates** across multi-year diagnostics despite 23-33 NPC academies existing. Fix: NPC auto-graduation in `phase01_week_academy` at the development ceiling or age-20 aging-out, one per heya per week (multi-promotion in a pass would collide on last-write-wins academy state). Post-fix measurement (`probe-academy-pipeline.ts`): graduations begin year 4 (16 → 53 → 98 cumulative by year 6), matching the age-20 aging-out prediction for the first cohorts.

Self-regulation analysis: level-1 academies hold 3 prospects and intake halts when full, so steady-state flow is ~0.6-1 graduate/yr per academy (~18-30 league-wide at current adoption) — inside the ~50/yr replacement scale. Roster cap 30 is the backstop. The post-fix demographic equilibrium probe verifies population stability.

### Foreign-slot enforcement — verified clean, item closed

Worldgen seeds 31 foreigners across 31/45 heyas (0.69 occupancy, matching the real-sumo calibration target) with zero multi-foreigner heyas. The bidding path enforces the slot twice (b_skip_slot at bid time even under systemBackfill, b_void_slot at resolution), the organic fill path gates too, and merger absorption is legally grandfathered (the Isegahama rule is modeled explicitly). The historical "bypass" count most plausibly counted grandfathered post-merger rosters, which are legal by design.

### Academy demand-coupling fix (post-graduation measurement)

The post-academy-fix demographic probe (seed probe-demo-postacademy) exposed that auto-graduation as first implemented was **demand-insensitive**: population never converged (701 → 741 vs target 555–580), the replacement gap stayed 0 for all 10 measured years, intake persisted at 24–78/yr regardless of need, mean roster drifted 15.5 → 17.7, and 25+-man stables doubled (5 → 12). The academy pipeline — keyed only to the hard roster cap (30) — injected ~40–70 graduates/yr outside the population controller, displacing the vacancy/scouting/bidding recruitment loop entirely (gap never opens → allocateVacancies never fires → talent-pool gameplay vestigial league-wide).

Repair: NPC auto-graduation is now gated on the heya's own rosterTarget headroom — academies substitute for vacancy intake in thin stables rather than inflating full ones. Aging-out prospects (effective age 20) with no headroom wash out of the sport — realistic, and the intended investment risk of the academy system. The player heya keeps manual control: overshooting target remains the player's economic decision, priced by roster overhead. Regression coverage extended to 7 pins in phase01_week_academy.test.ts.

### Worldgen "overshoot" — resolved as realistic equilibrium, not a defect

Static trace of the population-sizing machinery: genesis caps stables AT their bare `rosterTarget` (Σ ≈ 555–585), but the monthly organic recruitment path (`evaluateVacancies` in npcRecruitmentStrategy) targets `rosterTarget + personality bonuses` — ambitious masters +4, traditionalist +2. The year-1 intake surge (+110–130) is the league-wide land rush from genesis sizing up to appetite equilibrium. Population then floats at the appetite equilibrium (~640–700), permanently above the vacancy controller's nominal 555 target, which is why the backfill gap rarely opens.

The inversion: **real ozumo carries ~650 active rikishi across ~45 stables (~14–15/stable)**. The measured post-coupling equilibrium (~613–660, mean roster 13.6–14.6) is real-sumo-accurate — the personality bonuses accidentally correct the too-low nominal default (13). Conclusion: do NOT "fix" the overshoot by tightening appetite — the equilibrium is the realistic one. The genuine (cosmetic) inconsistency is that the nominal controller target and the appetite targets disagree, leaving the systemBackfill path mostly dead — a harmless dead-code state since organic conversion covers replacement demand. Optional polish only: reconcile the two targets so the backstop means something.

Also verified in the trace: retirement-vacancy windows (post-basho) and the monthly organic loop are both demand-coupled correctly; insolvency freezes intake only at the critical tier with a skeleton-roster rescue path — the design is coherent throughout.

### Multi-seed verification — demographic workstream closed (final)

Three independent seeds, 10 years each, post demand-coupling. All reproduce the healthy equilibrium:

| seed | population convergence | mean roster | max roster | closures/10yr | foundings/10yr |
|------|----------------------|-------------|------------|---------------|----------------|
| probe-demo-postacademy | 697 → 613 (target 551) | 13.6 | 39 | **3** | 3 |
| probe-seed-b | → 569 (target 520) | 13.8 | 40 | ~4-6 net-negative | few |
| probe-seed-c | → 613 (target 559) | 13.6 | 33 | ≥1 | ≥1 |

Resolved items:

1. **"Zero closures" observation — REFUTED.** The decomposition instrumentation (heya-id set tracking added to probe-demographic-funnel.ts) shows closures still occur at ~3/decade — exactly the real-sumo band — but were masked in net heya counts because foundings offset them 1:1 in the first seed. League churn is realistic: thin stables fold, founders establish new ones.
2. **Mega-stable concentration — organically resolved.** Max roster moderates to 33–40 across seeds (vs 56–60 pre-coupling), inside the real-world outlier range (Isegahama ~33, JSA 2026). No cap needed; the demand coupling starves the absorption channel of its fuel (chronically thin closing stables) rather than the channel itself changing.
3. **Roster distribution healthy end-state**: med 12, p25 7-8, p75 18 — a realistic spread with a tail of small stables rather than systemic collapse.

The demographic replacement / succession-closure investigation that began with "9 of 12 closures are succession_no_heir" is now fully closed: succession machinery correct, heir loans firing, foreign slots clean, academy pipeline live and demand-coupled, population equilibrium realistic, league churn realistic.

### Engagement reconciliation — the D3 workstream executed (2026-12-19)

The deferred-economy workstream (backlog D3) has now been executed end-to-end as a
measurement-driven repair series. Each repair was validated with paired-seed
measurement before landing; this section records the final state and the full
25-year paired validation.

#### What was repaired, in causal order

**1. Retirement-cadence mechanism defect (the frozen-metabolism root cause).**
`checkRetirement`'s rng was keyed `retirement::{id}::{year}` — year only — so each
rikishi drew ONE effective Bernoulli lottery per year regardless of the weekly
evaluation cadence, and the draw was a fixed lottery for the whole year. Repaired
to week-salted draws with explicit annual→weekly hazard conversion
(`1-(1-H)^(1/52)`), and the hazard constants re-expressed as the annual rates
their own documentation always intended. Measured (tick-faithful probe, 3-yr
window): attrition 26.3 → **49.3/yr** (~7.5% of ~660 actives — real-world band
floor met), composition correctly youth-dominant. (commit `e63e1b62a`)

**2. The sekitori inversion (economy).** In-vivo measurement showed the first
sekitori DEEPENED a weak stable's bleed (−47.5k/wk marginal) because the heya
absorbed full attendant/facility overhead while the sekitori's salary bypassed it.
Repaired per real-world cost structure: sekitori overhead reduced to the heya's
true marginal cost (juryo 350k→100k, maegashira 600k→150k monthly; sanyaku+
prestige costs preserved), plus a floor lift for hopeless stables (koenkai
none/weak band income + low-rank subsidy uplift) after Lever-A-only measurement
proved it necessary. In-vivo: 0-sekitori median bleed −152k→−87k/wk (runway
~1.9y→~3.3y — development-time viable), 1-sek −140k→−66k, the 2-sekitori positive
crossover PRESERVED (+75k→+308k) exactly as the guardrail required.
(commit `37b8e834f`)

**3. The succession funnel (the closure epidemic's proximate cause).** Autopsy
measurement showed every closure was forced-early, decomposing into
insolvency-masked closures (deeply negative-funds stables dying as
`succession_no_heir` because the loan ladder only engaged at the age cliff) and
viable age-cliff heirless closures. Repairs: heir-loan engagement extended to
board-mandated exits, donor-depth protection made symmetric, founding-equilibrium
floor saturation implemented as long documented. Paired 10-yr diagnostic:
succession_no_heir closures 7→3, trustees 2→**0** (zombie path eliminated —
heir-share 24/24), `trigger_board=6` confirmed in vivo. (commit `e0fcfba15`)

**4. The welfare sanction trap (the closure epidemic's root cause).** The decisive
discovery of the engagement: welfare risk was a pure integrator — the only
downward channel required literally zero injury pressure, a near-never state in a
contact sport. Measured pre-repair: **0% exit rate** across 18 episodes, league
prevalence ratcheting 20%→40%→56% in three years, and the poverty hypothesis
refuted (a ¥257M/recovery-79 stable trapped identically). Since persistently
sanctioned stables are unrescuable BY DESIGN, this was the effective closure
conveyor underneath everything else. Repaired with downward-only mean reversion
(10%/week toward a healthy baseline of 12, scaling with excess). Verified:
prevalence equilibrates at ~10–12%, exit episodes resolve at 16–42 weeks (the
real-world Miyagino cadence), sanctioned stable-years 195→49 per decade. Residual
deep-poverty non-exiters are institutionally correct doom-loop outcomes, not trap
artifacts. (commit `17b529b6a`)

**5. Mega-stable capacity decay.** Merger capacity was a permanent lump elevation.
Replaced with per-man slot tracking (`absorbedRikishiIds`); effective target =
immutable base + absorbed men still present. Decay is automatic through roster
stripping, verified in vivo (Oshima 22→20, Isenoumi 18→17). The measurement also
reframed the problem: absorber rosters overshoot targets so massively at merger
time that the elevation never bound as a recruitment driver — the visible 30+
concentrations were driven by transfer volume + ungated academy/talent-pool
intake. The academy half of that bypass was subsequently repaired by coupling
NPC graduation to rosterTarget headroom (`c46643d28`). (commits `82e22e8aa`,
`c46643d28`)

**6. Sanyo advisory — audit claim REFUTED.** The audit's "the grace appears
unused" was an early-window artifact. 10-yr registry-diff measurement: **23 sanyo
entries, 100% funnel conversion** — every 65+ eligible exit produced an advisory
entry; live population equilibrates at ~20 concurrent advisors; the expiry sweep
fires in vivo (18 completions, first wave exactly 5 years after the entry wave).
No repair needed. (commit `95cb9a9fd`)

#### Full 25-year paired validation (seed sim-25yr-diagnostic-v2)

Same-seed before/after: pre-engagement `229423c51` vs post-repair HEAD.

Same-seed paired run, pre-engagement `229423c51` vs post-repair HEAD,
`diagnostic-25yr-sim.ts` full 25 years (batch harness; see the harness-validity
note — within-harness pairing is the valid comparison). Benign artifact: the
harness double-snapshots one year-boundary (2038 appears twice in both runs);
symmetric and comparison-neutral.

| metric (24yr window) | before | after | verdict |
|---|---|---|---|
| closures total | **21** (succession 19 / financial 2) | **9** (succession 5 / financial 4) | 0.9 → 0.4/yr, real-world band is ~0.2–0.3/yr — epidemic repaired; residual composition correct (balanced, properly reclassified) |
| league contraction | 45 → **37** mid-run (recovers only via foundings) | holds **44–46 throughout** | integrity restored |
| insolvent heyas, endstate | **13** | **0** (zero negative-funds heyas) | starvation repaired |
| active population | 699 → **972** and inflating | 704 → **~506**, stabilized | inflationary non-equilibrium → convergence |
| population shape, endstate | jonokuchi **406** + jonidan 240 = 66% bottom-two divisions | mk 41 / ju 28 / ms 118 / sd 153 / jd 107 / jk 59 | before: structurally deformed swamp; after: essentially the real-world pyramid |
| rosterMax | inflates to **82**, persists | peaks 49 in year 3, decays to **25** | concentration mean-reverts (Commit-9 decay + academy coupling working as designed) |
| rosterMedian | 15 → 20 (rising) | 15 → 9 | thin side of realistic — see residuals |
| avgFunds endstate | ¥38M (min −3.5M) | ¥91M (min **0.0M**) | healthy, arguably rich — see residuals |
| engine errors / foreign violations / yokozuna-vacant basho | 0 / 0 / 0 | 0 / 0 / 0 | integrity holds in both; D1 stays resolved |
| retirement metabolism (batch) | 19/yr yrs 1-3, inflating to ~100 by 2049 | 38/yr yrs 1-3, stable ~50-55 mid-run | per-capita endstate: before 10.1%, after 10.9% — the repair is composition + timing, not volume inflation |
| kimarite (last-5yr all-division) | hatakikomi 19.6% / yorikiri 10.3% | hatakikomi 18.3% / yorikiri 8.7% | ⚠️ PRE-REPAIR MEASUREMENT (annotation 2026-12-22): the "inversion untouched — Phase 4 scope" verdict is historical — D13 resolved the inversion 2026-12-20 (`cdf72c0f0` and the shared-race repair series; sekitori hatakikomi now 5.9%/yorikiri 22.8% inside gates per the D13 resolution entry). This row remains as the measurement context of the economy analysis, not current kimarite truth. Original verdict: **inversion untouched — orthogonal system, Phase 4 scope** (targets ~7% / ~28-30%) |



#### Harness-validity note (batch vs tick)

The batch harness (`runAutoSim`/`simulateEntireBasho`) was verified against the
tick-faithful path on the same seed and window: batch runs ~38/yr realized
retirements vs tick-faithful 42.3/yr — a ~10% compression, consistent with the
structural finding that `simulateDay` is bout-only: no `advanceOneDay`, no daily
micro phases inside the 90 basho days per year (~25% of calendar time), so every
daily-micro-driven channel (welfare incident pressure, sponsor/drama events,
weekly-gate cadence) runs slightly cold. Within-harness paired comparisons (as
used throughout this workstream) are valid; absolute batch rates read ~10%
below player-experienced reality. No evidence of qualitative divergence —
composition, ordering, and direction all match.

#### Residuals honestly carried forward

1. **Kimarite inversion — ✅ RESOLVED 2026-12-19** (Phase 4, commit
   `cdf72c0f0`). Was: hatakikomi 18.3% vs real ~7%, yorikiri 8.7% vs real
   ~29.6%. Ending-channel instrumentation + census measurement isolated the
   mechanism: NOT physics, NOT archetype distribution — but NPC tactical AI.
   `counterForFamily("belt")` returned HENKA with deterministic adoption
   whenever an opponent model read belt-dominant (speed ≥ 40, near-universal);
   since the belt family dominates observed wins league-wide, most opponent
   models read belt-dominant, so most NPCs henked most of the time — and every
   tachiai henka resolution is hardcoded hatakikomi, bypassing all frequency
   calibration (6.2% of ALL bouts ended this way — nearly the entire real
   hatakikomi budget by itself). The counter now returns DEFENSIVE_PULL — the
   realistic anti-yotsu implementation flowing through the calibrated mid-bout
   channels. Post-repair sekitori shares: **hatakikomi 5.9% (gate 0.03–0.11 ✅),
   yorikiri 22.8% (gate 0.17–0.40 ✅)** — both inside the emergent bands.
   Supporting calibration in the same commit: spontaneous-henka constants
   halved, base-roll HENKA residual compressed 5%→1.5%. Measurement
   infrastructure landed in `4e787316a`/`b1f24a2aa` (the latter also repaired
   a kimarite-stats double-counting defect — every match counted exactly 2×).
   Residual documented: belt_fall endings still dominate in-vivo resolution
   (~44%) because center-mass collapse ends belt battles before torque
   progression reaches the rope (edge-crisis entry ~16% of bouts vs real-world
   exit share ~48–50%, and crisis escapes are literally 0%) — yorikiri's
   remaining gap to ~28% lives there, deferred to a future dedicated
   battle-physics pass.
2. **Population equilibrium undershoot**: ~506 stabilized vs in-game target
   ~530 (intake ~48/yr total vs attrition ~52/yr in the late window — note the
   diagnostic's `debutsThisYear` counts only formal maezumo debuts, not total
   intake; controller backfill channels supply the rest). Slight undershoot,
   stable not collapsing — a calibration question for the demographic-funnel
   workstream, not a regression (the alternative on record is inflationary
   non-equilibrium).
3. **Roster median 9** — thin side of realistic (real-world small stables run
   4–10, so within the band's edge, but the distribution center has drifted
   low). Same workstream as the undershoot.
4. **Late-run wealth accumulation** (avgFunds ¥91M, zero insolvency by the
   2040s): the early/mid-game tension is intact (1–5 insolvent/yr in the
   player-relevant first decade), but long-run NPC compounding may be too
   forgiving. A soft watch-item for economy tuning, not a defect — chronic
   insolvency was the disease; the cure overshooting into affluence at the
   20-year horizon is the better failure mode but worth a future pass.
5. **Batch-harness compression** (~10% cold on daily-driven channels): noted
   for measurement interpretation; not a player-facing defect.

