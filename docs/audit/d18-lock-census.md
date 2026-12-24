# D18 lock/arch establishment census — mechanism-design evidence

**Run**: `bun scripts/measure/probe-bout-endings-invivo.ts --basho 20 --seed e2e-year-of-bashos-v1`
**Population**: 44,731 bouts over 20 basho, 48,466 evaluated side-ticks.
**Census instrumentation**: measurement-only `bumpEndingDiag` keys (zero rng consumption), added in D18.0 — `censusKimedashiLockSignals`, `censusAbisetaoshiLeanSignals` in `KimariteSelectionEngine`, belt-exit lock census in `boutSpatial.classifyEdgeExitKimarite` adjacency.

## Current production state (the residuals this workstream attacks)

| technique | window | sel | conv | conv% | obs | target | ratio | terminal vs window |
|---|---|---|---|---|---|---|---|---|
| kimedashi | 704 | 89 | 66 | 80.5% | 0.152% | 0.50% | **0.3x** | 2 terminal / 66 window |
| abisetaoshi | 542 | 68 | 66 | 97.1% | 0.179% | 0.25% | **0.7x** | 14 terminal / 66 window |
| kimetaoshi (guardrail) | — | — | — | — | 0.423% | 0.40% | 1.1x | 184 terminal / 5 window |

**Reading**: conversion-when-selected is already high for both techniques
(kimedashi 80.5%, abisetaoshi 97.1%). The deficit is in **selection rate
inside open windows** — exactly the flat-static-weighting defect the
escalation mechanism targets. Inside a window, kimedashi's static weight
(50) competes against yorikiri (2960 × 0.8 makuuchi kihon-penalty = 2368) —
a ~47x disadvantage — so selection is a ~1-2% per-tick lottery regardless of
how perfectly the lock is established.

**Terminal-path deferral confirmed**: kimedashi terminal production is 2/68
(3%). D18.3 (terminal-table realignment) is **deferred** per the plan's
evidence gate — do not build it without new evidence.

## Kimedashi lock-signal census (habitat vs at-selection)

Population gate: belt battle, victim within 2m of the tawara, attacker grip
not none/outside. `hab` = window-open habitat ticks; `win` = ticks where
kimedashi itself was in the applicable set.

### Depth × inside-count — the separation-power-bearing channel

| bucket | hab | win |
|---|---|---|
| deep i1 | 902 | 381 |
| maemitsu i1 | 1372 | 114 |
| standard i1 | 825 | 209 |
| deep/maemitsu/standard i0 | — (not emitted in this population slice) | — |
| **i2 (morozashi, both-inside)** | **0 — NEVER OBSERVED** | **0** |

**Critical structural finding**: inside-count maxes at 1 across the entire
census — morozashi (both arms inside) does not occur in near-edge belt
states. Every kimedashi window is a single-inside shitate state. Design
consequences:

1. The arm-lock integrator will almost always accrue at the one-inside-hand
   rate (0.5x inside factor). Provisional constants must be sized so that
   HALF-rate accrual still establishes within realistic belt-bout durations
   (belt-fall duration census: 69% of belt battles are long), or the inside
   factor for one hand must be less punishing than 0.5. Flagged for the
   D18.4 measurement campaign — iterate accrual constants, not the window.
2. `reach_short` is universal (3099/3099 hab) — shitate's shallow reach is
   the only reach state in windows, so reach carries no separation power.
   The integrator correctly ignores it.

### Grip-strength reserve — real variation, separation power confirmed

| bucket | hab | win |
|---|---|---|
| weak (<0.3) | 1689 | 387 |
| mid | 507 | 130 |
| strong (≥0.6) | 903 | 187 |

Grip strength varies across the full range within windows — the integrator's
strength factor discriminates. Note the weak-heavy mass (55% of habitat) —
long belt grinds erode reserves, so establishment rate will often be
strength-limited. This is honest physics (a worn-down grip cannot clamp)
but means deep+strong+inside states are the minority — escalation must ramp
through the mid band rather than requiring perfection.

### Torque margin — NO separation power

| bucket | hab | win |
|---|---|---|
| dominant | 2661 (86%) | 584 |
| ahead | 146 | 28 |
| even | 275 | 77 |
| losing | 17 | 15 |

Torque dominance is nearly universal in near-edge belt states — it cannot
discriminate established from marginal locks. The integrator correctly does
NOT consume torque directly; dominance acts through grip-break evolution.

### Victim state at window

vmove retreat 2448 / stall 651; vlean upright 2430 / arched 661 / forward 8.
Retreating upright victims dominate — consistent with drive-out physics, no
design input for kimedashi escalation (victim arch is abisetaoshi's key).

## Abisetaoshi arch-signal census

Population gate: belt grip + power ≥ 70 + victim balance ≤ 74 (the base keys).

### Victim arch depth (signed forwardLean) × current verdict

| verdict | arching (-0.1..-0.03) | deeparch (<-0.1) | upright |
|---|---|---|---|
| accept | 430 | 112 | — |
| reject | 382 | — | 565 |

**Reading**: within ACCEPTED windows, moderate arch (arching) outnumbers
deep arch 4:1. The escalation curve must ramp meaningfully through the
arching band — a curve that only lifts deeparch would modulate 1/5 of the
production population and miss the frequency target. Victim-load buckets
confirm vl2 (0.3–0.45) dominance; winner forward investment is common
(wpress invested 812 / pressing 112 / level 565).

abisetaoshi ratio 0.7x is much healthier than kimedashi — moderate cap
(order 50-100x per V21 arithmetic: static kimetaoshi:abisetaoshi weight
ratio is only 40:25 = 1.6x) with a curve reaching full escalation in the
deep band and partial escalation through arching.

## Belt-exit lock census (terminal-path evidence)

| bucket | count |
|---|---|
| deep i1 | 355 |
| maemitsu i1 | 335 |
| deep/maemitsu i0 | 241 |
| standard i1 | 177 |
| standard i0 | 34 |
| victim arched at exit | 1142 |

Inside grips DO survive edge crisis at high rates — terminal keying would
have signal to key on — but terminal kimedashi production is 2/68, so the
path is negligible regardless. Deferral stands.

## The V21 escalation-magnitude arithmetic (committed for reviewers)

Static in-window weights: yorikiri 2960 × 0.8 (makuuchi kihon penalty) =
2368 vs kimedashi 50 → **47.4x static disadvantage**. For ~90% selection
share head-to-head the escalation multiplier must satisfy
`50 × M / (50 × M + 2368) ≈ 0.9` → `M ≈ 427` — **cap order ~500x**, not the
30-60x a naive reading of the frequency ratio (3.3x production deficit)
would suggest. The production deficit is small BECAUSE windows are rare and
selection is a per-tick lottery; inside each window tick the weight
competition is what escalation must win. The cap is large by necessity —
the curve SHAPE (exponent 2-3) is what keeps marginal states frequency-
ordered: at lock 0.3, exponent 3 yields multiplier ~1 + 499 × 0.027 ≈ 14x,
still losing to yorikiri's 47x edge — no dishonest production.

abisetaoshi: static kimetaoshi 40 vs abisetaoshi 25 → 1.6x disadvantage.
Cap order 50-100x yields ~97% dominance at deep arch — physically correct
for a victim already bent like a bow — while the curve keeps marginal arch
honest.

## Escalation design parameters committed from this census

- **kimedashi keys**: attacker arm-lock integrator ONLY (depth × inside ×
  strength, temporally integrated). Torque excluded (no separation power),
  reach excluded (no variation), victim state excluded (not the mechanism).
- **abisetaoshi keys**: victim arch depth (signed forwardLean magnitude in
  the backward direction) modulated by winner forward investment — both
  channels already plumbed (forwardLean on bodies, leadLegLoad in ctx).
  No new substrate needed for abisetaoshi.
- Integrator constant sizing is flagged: one-inside accrual is the universal
  case, so either ARM_LOCK_ACCRUAL_RATE or the one-hand inside factor is a
  measurement-campaign iteration target. Establishment must be reachable
  within the 69%-long belt-battle duration distribution.


---

## D18.4 measurement iteration log (2026-12-24) — campaign outcome

The escalation mechanism shipped through four measurement iterations, each
diagnosed from census evidence and iterated test-first. All runs:
`probe-bout-endings-invivo --basho 20 --seed e2e-year-of-bashos-v1`.

| iteration | lever | kimedashi | abisetaoshi | diagnosis |
|---|---|---|---|---|
| baseline | — | 0.3x | 0.7x | pre-mechanism production |
| 1 | cubic cap 500/80 initial curves | 0.2x | 1.7x overshoot | lock census added: values never exceeded 0.4 in vivo, mass 0.02-0.15 — establishment starvation |
| 2 | accrual 0.03 → 0.10; abi cap 80 → 25 | 0.2x | 1.2x converged | distribution shifted (habitat mid+ 46 → 869) but window lockvals stayed low — strength channel throttling |
| 3 | strength factor removed from accrual | 0.6x | 1.2x | establishment reached windows (mid+ lock 512/757 window ticks vs 69); cubic under-lifted the mid band |
| 4 | thresholded quadratic (exact-neutral below 0.1 formation) | **0.8x converged** | 1.2x | selection rate inside windows 7.2% → 30.5% campaign-wide |

### Iteration-2 evidence — establishment starvation confirmed

First lock-value census (at kimedashi windows): zero 242 / low 436 / mid 3 /
high+full 0. The integrator never reached escalation-relevant values: real
clamp establishment is seconds-scale, not the 100+ tick project the initial
accrual implied, and single-inside half-rate accrual compounded it.

### Iteration-3 evidence — the strength double-count

Window-tick grip-strength census: weak 437 / mid 140 / strong 173 — 58% of
windows at weak reserve. Strength was double-counted: it already prices
into whether inside position can be HELD (grip-breaking); once held, the
clamp is skeletal leverage, not squeeze strength. Removing the factor
tripled production in one iteration (0.2x → 0.6x).

### Iteration-4 evidence — curve shape, and the side-pick filter

The cubic both lacked a formation floor (5% lock produced nonzero lift —
physically the arm still moves freely) and under-lifted the census-dominant
mid band. The thresholded quadratic is exactly neutral below 0.1 formation
and lifts [0.1, 1] quadratically. Unit-level shares run below naive weight
algebra because the side-pick filter (high-difficulty techniques lose the
setup-time race more often) is mechanism-real — documented in
kimariteEscalation.test.ts's band-structure pin, which is why exact share
magnitudes are deliberately unpinned at unit level and in-vivo production
is the convergence arbiter.

### Final frequency table (iteration 4, 20 basho)

| technique | observed | target | ratio | verdict |
|---|---|---|---|---|
| kimedashi | 0.402% (n=176) | 0.50% | **0.8x** | converged — residual decomposition below |
| abisetaoshi | 0.297% (n=130) | 0.25% | 1.2x | converged |
| kimetaoshi | 0.431% (n=189) | 0.40% | 1.1x | guardrail stable — no crush-family contamination |
| susoharai | 0.048% | 0.05% | 1.0x | leg-family guardrail on target |
| tsuridashi | 0.018% | 0.10% | 0.2x | pre-existing residual — lift family, not lock; out of D18 scope |
| tsumatori | 0.057% | 0.03% | 1.9x | pre-existing residual — elevated before D18, unchanged |
| uchimuso | 0.002% | 0.03% | 0.1x | pre-existing residual |

yorikiri share stable across the campaign (8.4-8.6% sekitori) — the
escalation redistributes inside shared windows without eroding the
force-out family further.

### Honest residual decomposition for kimedashi's final 0.8x

1. **Structural window-sharing ceiling**: yorikiri itself sits at 8.6% vs
   its 29.6% target — force-out windows are scarce relative to BOTH
   techniques' targets. The same physical windows cannot fully satisfy
   both; escalation redistributes within an honestly-bounded population.
2. **Side-pick difficulty filter**: kimedashi's high difficulty loses the
   setup-time race more often — mechanism-real physics, present in vivo.
3. **Conversion gap**: 79% vs yorikiri's 91% — a lock-conditional
   conversion channel (the clamp IS what makes the throw high-percentage)
   is physically motivated but beyond D18's selection-escalation scope;
   registered as a follow-up candidate.

### Isolated-harness divergence note (measure:kimarite)

The isolated random-pairing harness flags abisetaoshi 4.04% vs 0.25% target
and kimedashi 1.11% vs 0.50% — both escalation techniques overproduce there
while converging/under-producing in vivo. Consistent-direction divergence,
mechanistically explicable: random pairings create physically mismatched
bouts at far higher rates than real matchmaking, overproducing the extreme
states (deep arch, established locks) escalation keys on. The in-vivo probe
— matched opponents, emergent windows — is the primary evidence per the
campaign design; the isolated harness's substrate distribution is not the
real bout population. compare-engines --count=100 passes all validation
checks; determinism double-run passes both horizons byte-identical.
