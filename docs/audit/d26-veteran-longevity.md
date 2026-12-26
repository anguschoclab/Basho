# D26.0 — Veteran-Longevity Baseline Measurement

**Status**: measurement complete; baseline go/no-go adjudicated to the
pre-registered **ambiguous-evidence branch — human judgment required, no
implementation yet**. This audit is evidence provenance only. It does not
authorize the H1 curve change, and it does not reject it: the pre-registered
statistical tests neither confirm curve-binding nor prove performance-
independent demotion. The mechanistic evidence assembled below is the input
to the human judgment call.

**Method**: `scripts/measure/probe-veteran-longevity.ts` (commit `c17eefc14`),
20 years × 3 seeds (`d26-alpha/beta/gamma`), label `pre`, faithful
interactive-semantics advancement (`advanceDaysFaithful`) with a read-only
daily observer for retirement/demotion detection and weekly forced `Bun.gc`.
All three seeds completed 1040/1040 weeks with exact probeDay 7280 (no
freeze), 112 contiguous basho-end ordinals each, zero `activeAge45` /
`activeOver45` violations in every row, peak RSS ≤ 2.3 GiB. Basho ends per
probe-year alternate 6/5 — pure window-binning texture, evenly distributed
across all six basho names (19/19/19/19/18/18), no detection gaps. Raw
evidence: `scratch/measure/d26/`; machine-readable summary:
`veteran-longevity-summary.json` (schemaVersion 1, analyzer validation green —
ordinals exact, invariants held, trailing open-tail outcomes 27 rows total
correctly watermark-excluded).

## 1. Baseline go/no-go adjudication (exact, pre-registered)

Cohort: salaried→unsalaried demotions detected at exact integer age 29–36 in
probe years 15–20, pooled across seeds — **n = 291** demotions, **287** with
valid non-sentinel prior-basho win rates (4 no-bout sentinels excluded).
Evidence volume is far above the sufficiency floors (20 / 10).

| Test | Threshold | Measured | Result |
|---|---|---|---|
| Premise already false? | salaried 33–36 occupancy ≥ 8% | **6.46%** pooled (seeds 4.9 / 5.5 / 8.9%) | **not fired** — the veteran class is indeed missing |
| Performance-independent demotion? | median power CE ≥ 55 **and** median speed CE ≥ 55 **and** median win rate ≥ 0.48 | power CE **59**, speed CE **57**, win rate **0.267** | **not fired** — win rate is far below 0.48 |
| Curve-binding evidence? | median power CE **or** speed CE < 55 | power **59**, speed **57** | **not fired** — medians stay above the heuristic |
| Insufficient/ambiguous? | ceilings high while win rate low | exactly this shape | **FIRED** |

**Adjudication: ambiguous evidence → human judgment, not implementation.**
The demoted veteran is, by the measurement, a rikishi whose physical ceilings
sit at 57–59 (above the "competitively plausible" heuristic floor of 55) yet
who posts a ~4–7 record (0.267 median) and drops out of salary. The
pre-registered tests cannot classify this, exactly as the plan anticipated:
*"a variance/composite/competitiveness question the curve alone cannot
answer."* The plan also notes the 55/0.48 values are *"design heuristics …
not external actuarial constants"* — the measurement below bears directly on
whether those heuristics were miscalibrated.

**Heterogeneity disclosure**: gamma's per-seed 33–36 occupancy is 8.94% —
individually above the 8% premise-false boundary — while alpha/beta sit at
4.9/5.5%. The pooled 6.46% is the pre-registered evaluation basis and the
premise stands, but one of three seeds individually grazing the boundary is
honest texture, not noise to hide.

## 2. Mechanistic evidence pack for the judgment call

The statistical tests classify cohort medians. The artifacts support a deeper
mechanism reading, assembled here because the ambiguity branch exists
precisely for evidence this shape.

### E-1: Demoted veterans sit exactly AT their ceilings — the ceiling is the binding constraint

Across all cohort rows (every window, n = 614): power/speed/technique gaps
between current stat and effective ceiling are **zero at median**; in the
mature window 104/104 alpha rows are within 5 points of ceiling on power.
Training is not failing these veterans, and the proportional decay channel is
not eroding them below ceiling — they train to ceiling and sit there. Whatever
sets the ceiling sets their competitiveness. **The ceiling is the maturity
curve.** Mechanistically the curve is therefore the binding constraint on
veteran competitiveness — the go/no-go's `< 55` construction merely fails to
detect it because the competitive waterline is higher than the heuristic
assumed (E-3).

### E-2: The win-rate cliff coincides exactly with post-peak onset

Salaried win rate by age (alpha, years 15–20; beta/gamma corroborate):

| age band | win rate | bouts |
|---|---|---|
| 24–28 (prime plateau) | 0.507–0.524 | 3230–3717/yr-age |
| **28→29 transition** | **0.507 → 0.458** | — |
| 29–35 | 0.435–0.473 plateau | 317–2974 |
| 36–38 | 0.562–0.608 **inversion** | 74–152, few individuals |

Physical peak is 26; the first post-peak decline years are 27–29. The win-rate
cliff opens exactly there and never recovers. The 36+ inversion is survivor
selection: only elite-PA residue survives that long, and they win — small-n
(5–11 individuals), consistent with selection rather than rejuvenation.

### E-3: The competitive waterline is far above the 55 heuristic

Salaried realized power means by age (alpha window): prime plateau **68–72**
at ages 24–31, falling to 61 at 33, 58 at 35, ~48 at 37. Speed tracks the
same shape (61 prime → 45 at 37); technique holds ~62 until 32 then drops;
mental is flat ~46 **at every age** — the mental-below-ceiling observation is
global texture (mental training is hardcoded-throttled at a 0.2 multiplier
in TrainingMath.ts), not a veteran-selective drag, so it cannot explain the
age-graded win-rate cliff.

The demoted cohort's ceilings of 57–59 are roughly **10–13 points below the
prime competition they face**. A 0.45-or-worse record at those levels is
competitively consistent — the heuristic assumption "ceiling ≥ 55 ⇒ still
competitively plausible" is empirically false in this engine's salaried water:
55–60 is already below the waterline. The curve-binding test's threshold was
miscalibrated, not its logic.

### E-4: Floor-masking is real — the true tail is worse than the medians

22% of cohort rows (135/614) have current speed **above** their speed
effective ceiling — division floors (makuuchi 45 / juryo 40) prop up stats the
curve has already pulled below the floor. 6% for power. The pre-demotion stats
overstate true competitiveness for a substantial minority; the ceiling-based
evidence design was necessary, and the weak tail is more curve-eroded than
even the medians suggest.

### E-5: Exit texture — demotion-driven, correctly timed, graveyard at capacity

- **83%** of sekitori-career-peak retirements carry reason "Demotion from
  salary" (alpha 93/112; corroborated across seeds). Aging proper ("Age &
  Fatigue") is a trickle (4/112). The exit path is: lose salary → linger
  unsalaried → the fallen/demotion hazard retires them at 30–35.
- Retirement ages spread 27–38 with median ~30–31 — not a too-early-exit
  texture in absolute terms; what is missing is **salaried continuity** into
  the mid-30s, not career length per se.
- age-33+ sekitori retirement share is **already 29.6%** pooled — inside the
  post-H1 target band [20, 45]% — because unsalaried persistence carries them
  into their 30s before the hazard fires.
- age-38+ share is **1.2%** — just below the [2, 12]% target band.
- Unsalaried 30+ actives: **8.15%** pooled — marginally **over** the [2, 8]%
  no-graveyard ceiling even at baseline. The grinder population is at
  capacity now; any post-H1 texture that shifts demotions later must not
  expand it further.

### E-6: H1 counterfactual arithmetic (what the curve change would mechanically do)

H1's convex physical curve (base 0.008/yr, acceleration 0.0025/yr² after
grace year 4) versus current linear 0.02/yr, as ceiling multipliers at the
cohort ages:

| age | current | H1 | lift |
|---|---|---|---|
| 30 | 0.920 | 0.968 | +5.2% |
| 31 | 0.900 | 0.9575 | +6.4% |
| 32 | 0.880 | 0.942 | +7.0% |
| 33 | 0.860 | 0.9215 | +7.2% |
| 34 | 0.840 | 0.896 | +6.7% |
| 35 | 0.820 | 0.8655 | +5.6% |
| 36 | 0.800 | 0.830 | +3.8% |

For the cohort-median veteran (ceiling 59 power at demotion), H1 lifts the
same-PA rikishi's ceiling to roughly 62–65 through the exact ages where the
win-rate cliff bites — still below the ~70 prime mean, but plausibly above
the demotion waterline at the bottom of the salaried distribution. Whether
that converts a 0.45-record veteran into a 0.50-record salary-holder is
**exactly the design bet the curve test could not pre-prove** — and exactly
what the post-H1 acceptance targets ([8, 18]% salaried 33–36 occupancy etc.)
exist to verdict. Meanwhile the late-career steepening (41: 0.70 → 0.5775;
44: floor-bound 0.4) tightens the implausibly durable late tail the plan's
design intent also targets.

### E-7: What H1 does not explain or fix

- Mental training's global throttle is untouched — correctly out of scope,
  and now evidenced as age-neutral anyway.
- The graveyard ceiling (E-5) is a coupled constraint: if H1 delays demotion
  without changing fallen-hazard retirement, unsalaried persistence could
  breach 8% in the other direction. The post-H1 gates already cover this.
- Attrition is mid-band now (15.3% raw-comparable); H1's delayed exits pull
  it downward toward the 11.5% floor — the gate watches this.

## 3. Baseline texture summary (the post-H1 comparison baseline)

| Metric | Baseline pooled | Post-H1 target |
|---|---|---|
| salaried 33–36 occupancy | **6.46%** (4.9/5.5/8.9) | 8–18% |
| salaried 37+ occupancy | 0.36% | 0.5–5% |
| salaried 37+ distinct rikishi | 5 | ≥ 3 ✓ already |
| sekitori age-33+ retirement share | 29.6% | 20–45% ✓ already |
| sekitori age-38+ retirement share | 1.2% | 2–12% |
| unsalaried 30+ share | 8.15% | 2–8% ⚠ already marginal-over |
| raw-comparable attrition | 15.27% | 11.5–18.5% ✓ already |
| age-45+ actives | 0 everywhere | 0 ✓ already |

Two targets are already met at baseline (retirement-share band, attrition
band) and one more is nearly so (37+ distinctness) — they are guardrails
against regression, not gaps. The actual gap is concentrated exactly where
the design intent predicted: salaried occupancy at 33–36 and 37+, plus the
thin 38+ exit tail.

## 4. Instrumentation quality notes

- Probe: ordinal sequences exact 1–112 contiguous per seed; all row
  invariants held in vivo across 336 basho-end rows; demotion payload uses
  prior-day cached snapshots (pre-publication, pre-training) as specified —
  verified semantically live (win rates real, e.g. 0.067/0.25 texture, not
  reset zeros).
- Analyzer: malformed-input contract verified (missing → exit 2; corrupt →
  exit 2; empty-but-valid → `insufficient_horizon` exit 0); trailing-fragment
  tolerance verified; watermark exclusion of trailing outcomes (27 rows)
  worked as designed.
- Memory: weekly forced `Bun.gc` held peak RSS to 2.2–2.3 GiB across 20-year
  runs (vs ~2.9 GiB at year 4 uncontrolled in the anatomy experiment);
  the 4 GiB abort guard never approached.
- Known bookkeeping item (out of this lane's scope): live-heap growth of
  ~40–122 MiB/yr contradicts the D22 register's "~10 MiB/yr steady-state"
  projection — registered for audit bookkeeping, does not affect measurement
  validity.

## 5. Decision required

Per the pre-registered branch structure, implementation does not proceed on
agent judgment. The human call, with the evidence above:

1. **Proceed with H1 as specified** — the mechanistic chain (at-ceiling
   demotions + cliff-at-peak-onset + waterline miscalibration evidence) reads
   as curve-binding even though the median test cannot say so; post-H1
   measurement is the arbiter of sufficiency.
2. **Modify H1** — e.g. if the +4–7% lift is judged too marginal, a stronger
   mid-30s plateau is a plan amendment requiring explicit signoff.
3. **Stop** — accept the missing salaried-veteran class as texture and close
   D26 as measured-not-defective.

No curve tests or code exist yet. The measurement infrastructure, baselines,
and this audit are permanent assets regardless of the branch taken; the
`pre` artifacts are the comparison baseline for any future post-H1 rerun
with identical seeds and label `post`.
