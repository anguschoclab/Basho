# D26.0-I — Veteran Win-Rate Sensitivity Investigation

**Status**: investigation complete. This is the magnitude evidence the
pre-registered go/no-go could not supply, commissioned by the human decision
"investigate further first" after the baseline audit (`d26-veteran-longevity.md`)
adjudicated to the ambiguity branch. It answers one question: **how much win
rate does H1's ceiling lift actually buy a veteran?** It does not itself
authorize implementation — it sharpens the evidence for the human judgment.

**Method**: `scripts/measure/probe-veteran-winrate-sensitivity.ts` — Monte
Carlo through the real production bout engine (`resolveBoutPhysics`), 10,000
bouts per configuration (binomial SE ≈ 0.5pp), 43 configurations. Synthetic
profiles are textured from the measured salaried stat distributions (D26
pooled texture, probe years 15–20). Opponent pools sample the measured
salaried age distribution with per-age stat means; H1-adjusted pools lift
post-peak opponents by the exact curve ratios so counterfactuals compare
like-for-like. Everything not under test — weight, height, stamina,
aggression, combat profile — is held constant across all profiles.

## 1. Dose-response: power dominates, speed is nearly irrelevant

Win rate of the age-33 veteran profile vs the full salaried pool, sweeping
one stat at a time (n = 10,000 each):

| power | winrate | | speed | winrate | | technique | winrate |
|---|---|---|---|---|---|---|---|
| 57 | 0.180 | | 46 | 0.210 | | 56 | 0.222 |
| 59 | 0.206 | | 50.8 | 0.225 | | 61.3 | 0.232 |
| 61.5 | 0.219 | | 55 | 0.233 | | 66 | 0.229 |
| 64 | 0.270 | | 59 | 0.229 | | 71 | 0.259 |
| 66 | 0.315 | | 62 | 0.240 | | | |
| 68 | 0.393 | | | | | | |
| 71 | 0.562 | | | | | | |

- **Power slope is strong and convex**: ~+2pp per point in the deep-underdog
  region, steepening toward parity (directly verified at the age-29 operating
  point: +5–6pp per point near winrate 0.5: 67.5→70 gives 0.369→0.494,
  70→72 gives 0.494→0.621).
- **Speed is nearly flat** (~+0.2pp per point) across the entire veteran
  range — the speed component of H1's lift contributes little directly.
- **Technique is mild** (~+0.25pp per point, mostly at the high end).

The physics compounding noted in the engine's own comments is real: because
small stat edges compound across every micro-contest of the spatial
simulation, coordinated multi-stat lifts convert at rates well above the
single-stat slopes — and the conversion is strongest exactly where it matters,
near even matchups.

## 2. Counterfactual: H1 veteran vs H1-adjusted opposition

The correct apples-to-apples comparison lifts post-peak opponents too
(pre-peak opposition at 21–26 is essentially unchanged; ages 27–34 lift
+1–7% by the exact curve ratios). Win rates vs the H1-adjusted pool:

| profile | current curve | H1 | delta |
|---|---|---|---|
| age 29 texture | 0.361 | 0.535 | **+17.4pp** |
| age 33 texture | 0.207 | 0.276 | **+6.9pp** |
| age 36 (synthesized) | 0.174 | 0.195 | **+2.1pp** |

Three findings inside one table:

1. **The benefit concentrates exactly at the demotion-cliff ages.** The
   age-29/31/33 lifts convert big; the age-36 lift barely registers — a
   deeply-collapsed base can't be rescued by a small ratio. This is precisely
   the design intent: extend the early-veteran competitive window, do not
   prop up the deep tail. The convex late curve handles the tail separately.
2. **Near-parity conversion is much stronger than deep-underdog conversion**
   (the convexity). In-vivo veterans sit at 0.44–0.47 — near parity — so the
   age-33 harness delta (+6.9pp, measured at a deep-underdog operating point)
   is very likely a lower bound for in-vivo conversion; the age-29 row
   (+17.4pp at a near-parity operating point) is the more representative
   read for the plateau ages.
3. Naive counterfactuals that forget to lift the opposition overstate the
   benefit by ~2× (+12.9pp vs +6.9pp at age 33). Any future sensitivity work
   in this codebase must adjust both sides.

**Translation to in-vivo texture**: the 29–32 win-rate plateau of 0.44–0.47
would, at even the conservative conversion, move into the 0.51–0.55 range —
crossing the approximate-even-record line that separates salary retention
from demotion pressure. The magnitude question is answered: **H1's lift is
sufficient in principle to close the competitive gap at the cliff ages.**

## 3. Composite-channel audit — what is NOT the mechanism

Investigated and ruled out as primary drivers of the age-graded win-rate
cliff:

- **Injuries**: in-bout penalties are real (multiplicative, 6/14/25% by
  severity, area-targeted — boutResolver.ts `applyCompetingInjuryPenalty`),
  but injury incidence is training-load- and bout-driven with no age
  dependence found in InjuryService/health constants. An age-independent
  channel cannot produce an age-graded cliff. Registered as a texture
  amplifier at worst, not the mechanism.
- **Mental stats**: flat ~46 at every age in the salaried population (mental
  training is hardcode-throttled at a 0.2 multiplier) — not veteran-selective,
  cannot explain the gradient. (Global mental underdevelopment is a separate
  texture observation, out of scope here.)
- **Experience**: does not enter the bout physics at all — no veteran
  compensation channel exists through experience. Whatever the curve takes,
  the curve takes in full.
- **Weight**: declines post-peak (0.005/yr linear, unchanged by H1) and mass
  matters in the physics — a genuine composite channel H1 does not touch.
  Unmeasured in the D26 texture (the probe doesn't capture weight); held
  constant in this harness. Registered as residual uncertainty, bounded: mass
  differences within the salaried population are small next to the 8–12-point
  power gaps measured.

## 4. Harness limitations (registered, structural)

- **Absolute calibration fails by design**: harness veteran-33 wins 0.20–0.22
  vs all opposition models vs in-vivo 0.45. Cause identified: salaried
  physical texture is uniformly strong at every age (young salaried rikishi
  are already near physical peak — power 68+ even at 21), so there is no
  physically-weak opponent pool at salary level in the aggregate texture. In
  vivo, rank-conditioned torikumi matches struggling veterans against the
  weakest slice of the division — opposition the age-aggregated texture
  cannot represent (the probe does not capture stats split by division-rank).
  All conclusions therefore rest on **delta evidence**, which is robust
  across every opposition model tested (pool, young-pool, fixed-prime,
  fixed-marginal — deltas always positive, same ordering), never on absolute
  win rates.
- Composition feedback is unmodeled: if H1 works, more veterans persist and
  the pool itself ages/strengthens, partially eroding the gain. True
  general-equilibrium texture only exists in post-H1 in-vivo measurement.
- Combat profiles neutralized (hybrid, flat preferences) — archetype-matchup
  texture is out of scope.

## 5. Conclusion for the human judgment

The ambiguity branch asked: is the curve the binding constraint, and is H1's
lift sufficient in magnitude? The investigation answers both in the
affirmative with measured evidence:

1. The curve is mechanistically binding (baseline audit E-1: veterans demote
   sitting exactly at their curve-set ceilings).
2. The lift converts to win rate at +5–6pp per power point exactly where the
   in-vivo operating point sits, and the H1 counterfactual gains +7–17pp at
   the demotion-cliff ages — enough to move the 0.44–0.47 plateau across the
   even-record line.
3. The benefit does not leak into the deep tail (age 36: +2pp) — the convex
   shape is doing exactly what the design intent asked.
4. Every non-curve composite examined is either age-independent (injuries),
   age-flat (mental), nonexistent (experience), or bounded (weight).

Residual risks are precisely the ones the post-H1 in-vivo measurement exists
to verdict: composition feedback, banzuke dynamics, the graveyard ceiling,
and the attrition floor. The investigation's recommendation encoded as
evidence: **the magnitude question no longer blocks proceeding with H1 as
specified** — but per the pre-registered branch structure, the decision
remains the human's.

Raw artifact: `scratch/measure/d26-sensitivity/winrate-sensitivity.json`.
