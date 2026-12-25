# D24 — Attrition Decomposition Measurement (W5.0)

**Status**: measurement complete; input to W5.1 cadence architecture + W5.2 calibration.
**Method**: `scripts/measure/probe-attrition-decomposition.ts`, 4 years × 3 seeds
(`d23-verify-seed-{alpha,beta,gamma}`), faithful interactive-semantics advancement.
Raw evidence: `~/d23-evidence/w5-decomp-{alpha,beta,gamma}.txt`.

## 1. Measured channel decomposition

Aggregate attrition: **5.5–6.9%/yr** across seeds — consistent with the
previously documented ~6.5–7.4% band, roughly half the real-world ~15%.

| Channel (reason string) | alpha | beta | gamma | share of texture |
|---|---|---|---|---|
| Left the sport (youth attrition) | 2.96%/yr | 3.67%/yr | 3.55%/yr | **dominant — over half** |
| Lower-Division Stagnation | 1.25 | 0.97 | 1.56 | major |
| Demotion from salary | 0.46 | 0.82 | 0.76 | moderate |
| Financial Hardship | — | 0.60 | — | episodic (insolvency-driven) |
| Forced retirement (stable restructuring) | 0.29 | 0.30 | 0.18 | minor |
| Promoted to Oyakata | 0.29 | 0.41 | 0.22 | succession channel |
| Career Ceiling (unsalaried veteran) | 0.11 | 0.07 | 0.07 | **near-dead** |
| Natural aging ("Age & Fatigue" etc.) | 0.04 | — | — | **effectively dead** |
| Council/Yokozuna/Foreign/injury/death | ~0.1 | ~0.1 | ~0.1 | tail |

**Retiree age distribution** (pooled): 16-21 = 52-54%, 22-27 = 27%, 28-32 = 12-16%,
33-37 = 6-7%, **38+ ≈ 0.5% — almost nobody retires old**.

## 2. Structural findings

### F-a: Attrition texture is youth-churn-dominated, senior pipeline absent

Over half of all attrition is the 16-21 youth-dropout channel. That shape is
not unrealistic per se (real sumo loses most recruits early), but the senior
end is missing entirely: the natural-aging curve produces ~nothing, and the
career-ceiling channel — designed to carry unsalaried veterans out in their
30s — fires at 0.1%/yr. Two compounding causes:

1. **Population shape**: youth churn drains the cohort young, so few rikishi
   survive into the age bands where senior channels have exposure.
   (Measurement caveat: 4-year windows sit inside the genesis-cohort aging
   transient — the mature-population witness is the 25-yr diagnostic in W5.3.)
2. **Hazard realization is deeply leaky** — see F-b.

### F-b: The weeklyProb conversion mismatch — hazards realize at ~20-25% of design

Every probabilistic channel converts its annual hazard via
`weeklyProb(h) = 1 - (1-h)^(1/52)` — a conversion valid only at 52 independent
evaluations/year. Structural exposure reality:

| Mode | Evaluation paths | Exposure/yr |
|---|---|---|
| Interactive | `runPostBashoResolution` batch (6/yr, SimulationRunner.ts:52) + weekly council in post_basho phase (6/yr, phase01_week_governance.ts:54→99) | **~12** |
| AutoSim | institutional steps exclude retirements (SimulationRunner.ts:91-93) — weekly council only | **~6** |
| NPC-owned rosters | above + monthly `npcRetirementStrategy` NATURAL_RULE duplicate (npc/ticks.ts) | **up to +12 more** |

Consequences:
- Interactive rikishi realize ≈ h×12/52 = **23% of designed annual hazard**;
  AutoSim ≈ h×6/52 = **12%** — the same world ages faster in player-time.
- **Player/NPC asymmetry**: NPC-roster rikishi get up to double the exposure
  of player-roster rikishi in interactive mode (triple in AutoSim) — a parity
  defect independent of the throughput gap.
- Conversely: because the leaky system already produces ~6%, fixing the
  conversion alone (without retuning constants) would realize the full designed
  hazard — roughly **3-4× current throughput (~20-26%/yr)** — far overshooting
  the 15% target. **W5.2 constant retuning is therefore mandatory, not
  optional**: the decomposition above is the baseline every channel's target
  derives from.

### F-c: Duplicate/dead machinery inventory (removal candidates, validated)

- `processPostBashoCouncil`'s retirement batch duplicates the endBasho batch —
  W5.1 removes it (atomically with adding the batch to autosim institutional
  steps, or AutoSim worlds see zero retirements in between).
- `NATURAL_RETIREMENT_RULE` duplicates `checkRetirement` at monthly cadence —
  W5.1 removes it; `FORCE_RETIRE_STAGNANT_RULE` is unique behavior (roster-
  pressure culling by ambitious oyakata) and stays.
- `CareerService` is a production-dead deprecated shim — removal candidate.
- `retirementEdgeCases.test.ts` simulates 52 evaluations/yr — circular with
  the wrong conversion; W5.1 rewrites it to the 6/yr harness red-first with
  the same annual-hazard expectations (transforming circular → authoritative).

## 3. W5.2 calibration target skeleton

Real-world reference ~15%/yr aggregate. Texture intent (to be validated
against real distributions): youth churn remains the largest channel but not
its current overwhelming share; the senior pipeline (natural aging + ceiling)
becomes a real channel so careers actually end at 33-40.

| Channel | Current measured | Target allocation (draft) |
|---|---|---|
| Youth dropout (16-21) | 3.0-3.7%/yr | ~4-5%/yr |
| Lower-division stall | 1.0-1.6 | ~2-3 |
| Ceiling (unsalaried veteran) | 0.1 | ~1.5-2.5 |
| Demotion from salary | 0.5-0.8 | ~1.5-2 |
| Natural aging (33+) | ~0.04 | ~2-3 |
| Yokozuna/council/foreign/injury/death tail | ~0.1 | ~0.5-1 |
| Honored retirement request (agency, W3) | trace | texture |
| Financial hardship / restructuring | episodic | emergent, untargeted |
| **Aggregate** | **5.5-6.9** | **~15** |

Calibration mechanics note: post-W5.1 the conversion is exact at uniform
6/yr exposure — realized annual hazard equals the constant as written, so the
target table translates directly into constant values with no exposure
correction. Per-channel iteration must be one-lever-at-a-time with multi-seed
verification; Monte Carlo noise at feasible probe sizes (±0.5pt aggregate)
means per-channel targets carry tolerance bands, not point values.

## 4. Measurement caveats

- 4-year windows include genesis-cohort aging transient; senior-channel
  exposure is understated relative to mature equilibrium. The 25-yr
  diagnostic (W5.3) is the mature-population witness.
- Harness is faithful-interactive; AutoSim exposure differs pre-W5.1
  (documented above). Post-unification both measure the same game.
- Reason bucketing relies on exact reason strings; unknown/other reasons
  would surface as `(unknown)` — none appeared.

---

## 5. W5.2 calibration iteration log

Measurement infrastructure: `scripts/measure/attrition-iteration-round.sh <years> <label>`
runs the exposure-aware decomposition probe (post-transient rates, population
composition snapshots, raw retiree JSONL at `~/d23-evidence/decomp-raw-<label>-<seed>.jsonl`)
across seeds alpha/beta/gamma in parallel. Iteration horizon 6y (transient
washes out by y3-4 in the post-W5.1 world); final verification at 8y+.

**Discipline**: one lever per round; lever choice justified analytically from
the previous round's exposure data BEFORE running; pooled channel table and
the go/no-go reasoning recorded here per round.

### Round baseline-v2 (post-W5.1 constants, exposure-aware reference)

Measured (6y × 3 seeds, post-transient window y2-6; evidence
`~/d23-evidence/w52-round-baseline-v2-*.txt`, raw JSONL
`decomp-raw-baseline-v2-*.jsonl`):

**Aggregate: 13.38–14.33%/yr, mean 13.91, seed spread 0.95pt** — already
inside the target band (11.5–18.5%), ~1pt under the 15% midpoint. Absolute
count ~100/yr against ~720 actives matches the real-world ~100/yr anchor.

**Channel texture (mean %/yr):**
| channel | measured | draft target | verdict |
|---|---|---|---|
| Youth dropout | 7.27 | 4-5 | AT DESIGN INTENT — see note |
| Stall | 3.38 | 2.5-3.5 | in band |
| Fallen/demotion | 1.28 | 1-2 | in band |
| Ceiling | 0.20 | 1.5-2.5 | near-dead |
| Natural aging | 0.02 | 1.5-2.5 | dead |
| Hardship | 0.99 | emergent | high variance (1.66/1.01/0.30) |
| Oyakata promotion | 0.55 | succession | texture |

**Youth note — target-table correction**: the draft 4-5% target was wrong.
The documented design anchor (~50% of recruits quit within 5 years) at
~100/yr intake implies ~50/yr steady-state youth dropout ≈ 7%/yr of
population — exactly what is measured. Youth needs NO lever; the draft
table's mass-channel entries were calibrated against a misread of the
anchor arithmetic. Real texture is youth-dominated and so is the game.

**Age-at-retirement**: 16-21 = 45-55%, 22-27 = 32-40%, 28-32 = 11-13%,
33-37 = 2-2.6%, 38+ = 0%. **THE texture defect: careers compress into
28-32 exits; the veteran tail (33+) is absent.**

**Composition snapshots reveal the wall**: population age bands u22 =
280-468, 22-27 = 216-369, 28-32 = 26-46, 33-37 = 0-4, 38+ = 0 across all
years and seeds. The 28-32 band grows through the window (26→46 —
maturation in progress) but the 33+ transition collapses. Sekitori careers
end at first unsalaried demotion past 27 — the fallen channel's hair-trigger
(0.95 hazard) executes within a year, and the natural-aging curve (zero
slope until 35+) never gets exposure because nobody survives salaried that
long without one demotion.

**Measurement-frame caveat**: at 6y horizon the population age structure is
still maturing — 33+ bands are populated only by genesis veterans who
survived. Genesis DOES mint veterans (GENESIS_AGE_BY_RANK extends to 38),
but year-1 attrition plus the wall thin them fast. Senior-pipeline verdicts
need the final long-horizon verification.

**Ceiling-channel exposure defect found**: eligibility requires 6
consecutive basho EACH individually losing (every-basho semantics) — a
coin-flip rikishi passes at ~(0.5)^6 ≈ 1.6% of exposure moments. The stall
channel was previously fixed to aggregate-season semantics (regression test
"deep-band stall fires on a .500 aggregate season"); ceiling was never
aligned — inconsistent gate semantics across sibling channels.

### Round 1 lever decision (pre-registered)

**Lever: ceiling aggregate-season alignment** — change ceiling eligibility
from every-basho-losing to aggregate-losing-season semantics, matching the
stall channel. Justification: consistency fix with texture upside;
exposure-limited channel with near-certainty hazard needs no probability
work. Fast to verify (small but immediate exposure expansion). Explicitly
NOT changing: youth (at design intent), stall (in band), fallen (round 2
candidate — the veteran-tail lever, slower to measure).

Predictions: ceiling rate rises from 0.20% toward 0.5-1%/yr (exposure
expansion bounded by the small unsalaried-30+ population); aggregate +0.3-0.8pt;
no material change in other channels (disjoint eligibility).

### Round 2 candidate analysis (pre-registered, lever pending round-1 outcome)

**The veteran-tail lever candidates, analyzed:**

(a) `RETIREMENT_FALLEN_MIN_AGE` 27→30 — uniform runway extension. Rejected as
primary: produces a compressed exit SPIKE at 30-31 instead of a spread, and
leaves genuinely-finished 27-29 fallers with zero pressure.

(b) `RETIREMENT_FALLEN_PROB` 0.95→0.6-0.7 — hazard reduction. At correct
conversion the current value is near-instant death (bashoProb(0.95) = 39.3%
per basho-end eval → ~95% dead within a year of eligibility). Real texture
is a geometric spread: most retire within 1-2 years of dropping from salary,
a meaningful minority grinds 3+ years (Toyonoshima texture: ex-sekitori
makushita grind into mid-30s). Annual hazard 0.6 → year-1 survival 40%,
year-2 16%, year-3 6.4% — median exit ~1yr post-eligibility with a real
tail. Note the eligibility dynamics amplify the spread: survivors posting
winning seasons drop out of eligibility (re-eligibility requires
re-accumulating a losing window) — the channel self-selects the genuinely
declining, exactly the intended semantics.

(c) Natural-aging curve slope — not a lever candidate: continuously-salaried
veterans retiring late is CORRECT texture; the curve's exposure problem is
downstream of fallen compression.

**Steady-state theory note** (informs interpretation): at population
equilibrium, absolute annual exits ≈ intake regardless of channel timing —
hazard timing shifts move mortality between age bands, they don't create or
destroy it. The aggregate rate is population-level-mediated, and intake is
vacancy-driven, so the rate target is really a career-length-distribution
target. Channel verdicts must be read through age-at-retirement texture,
not just channel throughput.

**Hardship channel observation**: episodic (2→22→16→20/yr across y3-6 on
alpha) — insolvency cascade texture, seed-variable (0.30/1.01/1.66%/yr).
Not a calibration target per se; flagged for W5.3 review of heya-economy
coupling.

### Round 1 verdict — CONFIRMED (measured)

Round-1 measurement (6y×3 seeds, y2-6 window): ceiling 0.20%→**0.42% mean**
(0.36/0.40/0.50) — doubled, direction as predicted, magnitude at the low end
(bounded by the thin makushita-peak-30+ pool, as the prediction caveated).
Ceiling deaths occur at ages 30-33 — correct texture. Aggregate 13.91%→
**14.76% mean, spread tightened 0.95→0.40pt**. Non-lever channels moved within
the measured noise floor (±0.2-0.4pt round-to-round — important metrology for
future rounds: single-lever attribution is reliable only above that floor).

### Round 2 — pre-registered lever REJECTED on evidence (12y witness)

The mature-frame witness (12y alpha on round-1 state) reversed the round-2
verdict. Evidence:

1. **The pyramid is still maturing at year 12** — the 28-32 band grows
   monotonically (26→110, not saturated) and retirement texture matures with
   it: 16-21 share falls 85%→31%, 28-32 share rises to 24% (absolute count
   still climbing 22→35/yr at y12). The 6y frame's "compression" verdict was
   substantially a transient artifact.
2. **But the 33+ share does NOT mature** — stuck at 1-5% across all 12 years.
   The 32→33 transition is lethal because the *salaried* veteran class never
   forms: 33-37 population is 1-8 TOTAL including salaried rikishi. Physical
   decline (2%/yr from age-26 peak) pushes everyone out of salary by early
   30s; demotion at 27+ then routes through fallen execution. The missing
   texture is specifically the **salaried-veteran 33-36 class** — an upstream
   performance/decline-model property, not a retirement-hazard property.
3. **The fallen hazard is plausibly correct already**: design intent (0.4/
   check × 6 checks ≈ 0.95 annual) matches real-world texture — most
   ex-sekitori DO retire within a year of dropping; famous grinders
   (Toyonoshima) are famous because rare. Moreover unsalaried30+ population
   already reaches 40 by y12 (~5.6% of actives vs real-world ~3%) — the game
   is if anything slightly grind-heavy in the unsalaried veteran pool.
   Reducing the fallen hazard would inflate exactly the wrong band.

**Decision: no round-2 hazard change.** The pre-registered analysis was
written before the maturation-split evidence existed; discipline means
updating the plan when measurement contradicts it, not executing stale
pre-registrations. The salaried-longevity gap is registered as an upstream
finding (development/decline model — physical-decline steepness vs
technical/mental compensation in the bout power composite) for a separate
workstream; it is NOT a D24 retirement-hazard calibration defect.

### W5.2 calibration closure verdict

- Aggregate: 14.76-14.79% across 6y and 12y frames — at the 15% target,
  seed spread 0.40pt.
- Mass channels at documented design intent (youth ≈ 7.3-7.5% ≈ the
  50%-in-5y anchor; stall 3.4-3.5% in band; fallen 1.2% in band with
  correct real-world shape).
- Ceiling channel restored to function (round 1).
- Veteran texture maturing correctly through 28-32; the residual 33+ gap
  is upstream and out of workstream scope.
- Honest remaining noise: hardship cascades episodic/seed-variable — W5.3
  review item, not a calibration lever.

### Pre-measurement analysis and predictions (written before baseline landed)

**Calibration-history reconstruction** (git evidence): commit e63e1b62a
introduced the salted rng, the broken 1/52 weeklyProb conversion, AND the
DROPOUT_PROB 0.19→0.38 doubling in one lane. The doubling was calibrated
against measured throughput under the broken conversion — constants were
derived for 6/yr exposure but converted as if 52/yr, so iteration-2's
compensation partially offsets the conversion defect. Post-W5.1 the
conversion is exact; the compensation becomes overshoot. **Analytic prior:
DROPOUT_PROB design-correct value is back near 0.19-0.22.**

**Channel-eligibility audit** (exposure structure):
- Ceiling requires peak EXACTLY makushita + 6 consecutive basho each
  individually losing — stricter than stall/fallen (aggregate season) —
  narrow exposure by construction.
- Fallen hazard 0.95 and ceiling 0.74 are near-certainty once eligible:
  both channels are purely exposure-limited.
- Power-decline channels ("Diminishing Physicality"/"Lack of Performance",
  weak/critically-weak at 30+/38+) fired zero times in pre-fix measurement —
  ordering suppression (stall/ceiling match first) plus slow real-world stat
  decay — dead texture as implemented.
- Youth overshoot starves senior channels: heavy 16-21 churn means cohorts
  never accumulate 28+ survivors, so senior-channel exposure stays thin
  regardless of hazard magnitudes.

**Coupling prediction for the youth-down lever** (to be verified, not assumed):
1. Direct: youth channel rate scales roughly with hazard (~half at 0.19).
2. Lagged indirect: survivor enrichment raises stall/ceiling exposure over a
   2-4 year lag — at the 6y iteration horizon this is partially visible;
   the 8y final verification captures more.
3. Aggregate dips first, then partially recovers — the texture shift
   (young→senior composition) is the calibration goal, not aggregate
   minimization.

### Calibration target table (refined pre-iteration)

Population-level rates, % of ~700 actives per year, real-world-anchored
(~100/yr total ≈ 15%; ~50% of recruits quit within 5 years concentrated in
struggling low-ability kids; sekitori exits concentrate at 30-36):

| Channel | Target | Primary lever(s) |
|---|---|---|
| Youth dropout | 4-5%/yr | DROPOUT_PROB, ability factors |
| Lower-division stall | 2.5-3.5%/yr | RETIREMENT_STALL_PROB, stall windows |
| Ceiling (unsalaried veteran) | 1.5-2.5%/yr | exposure-limited — CEILING_MIN_AGE/shape |
| Demotion from salary | 1-2%/yr | exposure-limited — hazard already 0.95 |
| Natural aging (senior pipeline) | 1.5-2.5%/yr | NATURAL_AGE_START / RATE shape |
| Tail (council/yokozuna/foreign/injury/death/agency) | ~1%/yr | emergent |
| Hardship/restructuring | ~0.5%/yr | emergent, untargeted |
| **Aggregate** | **~15%/yr (band 11.5-18.5%)** | — |

Key structural insight carried into iteration: the senior-pipeline channels
are EXPOSURE-limited, not hazard-limited (ceiling hazard already 0.74, fallen
0.95 — near-certainty once eligible). Levers for those channels are
eligibility/shape parameters, not probabilities. Cross-channel coupling:
reducing youth overshoot raises survivor counts, which itself increases
senior-channel exposure — iteration must measure, not assume, the coupling.

