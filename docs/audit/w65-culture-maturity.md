# W6.5-T0 — Culture-Maturity Baseline Measurement

**Status**: measurement complete; **baseline verdict POSITIVE (form B)** per the
pre-registered matrix in plan-7be69376677f027a. This baseline is provenance only
— it does **not** authorize W6.5 tuning. Tuning opens only if the post-D25
confirmation run reproduces a positive verdict (T0 is upstream of both D26 and
D25 by design).

**Method**: `scripts/measure/probe-culture-maturity.ts` (commit `029bdf324`),
10 years × 3 seeds (`w65-alpha/beta/gamma`), faithful interactive-semantics
advancement with daily observation, weekly forced GC. All three seeds completed
520/520 weeks with exact probeDay 3640 (no freeze) and peak RSS ≤ 1.6 GiB.
Raw evidence: `scratch/measure/w65-baseline/`; machine-readable summary:
`culture-maturity-summary.json` (schemaVersion 1, analyzer validation layer
green — zero trailing rows ignored, zero cross-check failures).

## 1. Verdict-matrix adjudication (exact, pre-registered)

| Gate | Result | Value |
|---|---|---|
| entries per year (mature, pooled) | **in band** | 2.19/yr (seeds 1.29 / 2.43 / 2.86) — inside [1, 3] |
| ever-exit completion | **complete** | 97.2% censoring-aware; zero long-open episodes; zero suspicious short-open censoring |
| watch prevalence (mature) | **low** | 36.8% < 40% threshold |
| transition churn | **high, emergence present** | 86 mature starts; emergence share **27.9%** (> 25% artifact boundary); in-transition prevalence **68.6%** of heya-weeks |
| succession-dominated churn | **not fired** | succession share 72.1% > 50% but emergence 27.9% > 25% — triple test fails on the third clause |
| succession artifact | **not fired** | caretaker/new-traditionalist ratio 10% < 60% (10 known rows) |
| negligence concentration | **not concentrated** | 10 negligence-involved entries; effective-grueling share 40% < 60%; entries not high anyway |
| broad cross-culture entries | **not fired** | entries not high |
| emergence evidence | **live** | mature drift-mean p50 = **−0.479** — the mildness attractor is real in long-horizon play |

**Form (A)** (high entries + negligence/grueling concentration): dead — entries
are in band.

**Form (B)** (acceptable entries + emergence-driven churn by the transition
row): **met** — the operationalized triple test fires (starts 86 ≥ 12,
emergence 27.9% > 25%, in-transition 68.6% > 20%).

**Escalation exclusions**: none fire (exits complete, watch low, no broad
entries, no succession artifact, churn not succession-dominated by the exact
triple test).

**Verdict: POSITIVE baseline, form B.** The knife-edge honesty note: emergence
share is 27.9% against a 25% classification boundary — a 2.9-point margin on a
pooled 86-start sample. The matrix is pre-registered and the verdict stands as
written, but the margin is thin enough that the post-D25 confirmation run can
plausibly flip either way; this baseline should not be read as stronger
evidence than it is.

## 2. Texture findings

### F-1: Churn is a mature-equilibrium phenomenon, not a genesis transient

| Window | in-transition share | transition starts | watch share | entries/yr |
|---|---|---|---|---|
| transient (y1-3) | 23.2% | 64 | 42.0% | 2.89 |
| mature (y4-10) | **68.6%** | 86 | 36.8% | 2.19 |

Culture-transition prevalence nearly triples after the genesis transient
settles. Meanwhile sanction entries *fall* and watch prevalence *falls* — the
churn is not sanction-driven. Two-thirds of mature heya-weeks have a culture
transition in progress: the league's philosophical center of gravity is in
near-constant motion, and succession churn (72% of starts) is the majority
texture even though it does not dominate by the matrix's exact test.

### F-2: Entry causation is injury-led with a real negligence minority

Pooled entry causes (72 episodes): `serious(1)` 36, `serious(2)` 11,
`serious(3)` 2 (injury-driven backbone, 68%), `NONE-VISIBLE(environmental?)`
10, negligence-involved 10 (13.9%), scandal-involved 3.

The negligence minority is archetype-textured: tyrants 5, gamblers 3,
traditionalists 2 — all long-tenured oyakata (9-22 years), zero caretakers.
Notably, 6/10 negligence entries occur at **moderate** philosophy intensity
with intensive/punishing practice settings — the negligence mechanism is not
grueling-philosophy-bound, which is exactly why the concentration test fails.
Negligence entries are textured reality, not a grueling-only artifact.

### F-3: Episodes complete; durations carry a real tail

69 of 72 episodes exited, 2 terminated by stable removal, 1 open at end.
Duration days: p10 = 84, p50 = 112, p90 = 175, max = 567. The ratchet concern
from the original design review is dead at mature horizon — sanctions lift
when compliance is restored.

### F-4: Emergence is self-correcting harshness, mildly

Mature drift-mean p50 −0.479: the emergent feedback loop pushes the league
mild over time. Yet negligence entries keep occurring (F-2) — tyrant/gambler
archetypes sustain harsh practice through negative drift, and succession
constantly re-seeds intensity variance (F-1). The system is a damped-but-driven
oscillator, not a convergent one.

## 3. Measurement conditions (for the confirmation run)

- Probes ran in `/Users/amauricia/sumo-shadow` synced from `git archive
  029bdf324` — a committed, reproducible tree. (The archive method replaced
  the planned rsync because the main worktree carried foreign in-flight NPC-AI
  edits; rsync would have leaked uncommitted state.)
- Weekly forced `Bun.gc` in the probe is behavior-transparent and halves RSS
  (memprobe experiment: year-4 1716 vs 2874 MiB control). Without it the wave
  was infeasible; with it peak RSS was 1.5-1.6 GiB against the 4 GiB budget.
- Side observation for the D22 backlog: probe-harness live-heap growth measured
  40-122 MiB/yr (objectCount 2.0M → 7.9M over 4 years, strings dominate) —
  contradicts the D22 register's "~10MB/yr steady-state" projection. Attribution
  open; registered here so the confirmation run does not re-derive it.

## 4. Consequences for the lane order

1. **D26 proceeds as planned** — nothing in the T0 evidence blocks it.
2. The post-D25 T0 confirmation run is mandatory before any W6.5 tuning, per
   the matrix. If confirmation reproduces positive, the tuning target is the
   emergence-driven share of transition churn — levers documented in
   `trainingCulture.ts` (transition progress rate, drift accumulation,
   succession target-seeding).
3. **Caution pre-registered**: 72% of churn is succession-driven. Emergence-side
   tuning will not move succession churn; if the confirmation verdict turns on
   churn composition, succession seeding (`evolveForSuccessor` target
   overwrite/reset behavior) is the texture to inspect first — it is the
   majority mechanism.

---

# Part II — Post-D25 Confirmation (verdict: NEGATIVE — W6.5 lane closes)

**Confirmation measurement complete. The positive baseline verdict did NOT
reproduce: the pre-registered matrix closes the W6.5 tuning lane as
upstream-resolved. Per the plan, the lane is deleted, not executed by
inertia.** Method identical to baseline: same probe, same seeds
(`w65-alpha/beta/gamma`), 10 years each, run in a shadow tree at exactly
`a0b1330be` — the post-D25 atomic migration commit — writing to
`scratch/measure/w65-postd25/`. All three seeds completed 520/520 weeks with
exact probeDay 3640, schema validation green, zero cross-check failures.

## 7. Confirmation matrix — full adjudication

| row | baseline | post-D25 | matrix read |
|---|---|---|---|
| entries/yr (mature, pooled) | 2.19 — in band [1,3] | **0.76** — below floor | human judgment: too sparse, not automatically a defect |
| ever-exit completion | 97.2%, zero long-open | **78.9%** — below 80%, 1 long-open | **incomplete — escalation texture fires** |
| watch prevalence (mature) | 36.8% — low | 38.7% — low | close_low, no escalation |
| transition churn | starts 86, emergence **27.9%**, share 68.6% | starts 90, emergence **22.2%**, share 60.2% | **openTuning_churn FALSE — form B dead** |
| succession-dominated churn | not fired (emergence 27.9% > 25% saved it) | **FIRED** — succession 77.8% > 50%, emergence ≤ 25%, starts 90 ≥ 12 | escalation texture — but see §9 |
| succession artifact | not fired | not fired (ratio 0%, 2 known rows) | — |
| negligence concentration | not concentrated | insufficient evidence (2 negligence-involved entries) | entries too sparse to evaluate |
| emergence drift evidence | p50 **−0.479** | p50 **−0.288** | mildness attractor measurably weaker |

**Form A**: dead in both worlds (entries never high).
**Form B**: met at baseline, **dead post-D25** — the triple test fails on the
emergence-share clause (22.2% ≤ 25% boundary) while starts (90 ≥ 12) and
in-transition prevalence (60.2% > 20%) still fire.

**Matrix verdict: positive → negative — the lane closes as upstream-resolved.**
No attribution branch is required (attribution is only pre-registered for the
negative→positive regression direction). The tuneable evidence that justified
the conditional lane — emergence-driven grueling churn — no longer meets the
pre-registered classification threshold in the post-D25 world.

## 8. Honest texture — the boundary flip rides on seed-level variance

The same noise-floor discipline the D26 heterogeneity investigation
established applies here, and honesty requires it on record: emergence share
is a small-count statistic with wild per-seed variance in BOTH worlds.

| seed | baseline emergence share | post-D25 emergence share |
|---|---|---|
| alpha | 13% (3/23) | **30%** (8/27) |
| beta | 29% (7/24) | 26% (6/23) |
| gamma | 25% (6/24) | **4%** (1/25) |

Alpha's emergence share *rose* and beta held roughly flat while gamma
collapsed 25% → 4%; the pooled crossing of the 25% boundary (27.9% → 22.2%)
is a swing of 4 emergence starts in a pooled sample of ~90. The verdict
stands exactly as written — the matrix is pre-registered and does not
adjudicate statistical power — but this is a classification flip at
noise-scale margins, not strong evidence that emergence pressure
systematically subsided. The one texture corroboration of real change: the
mature drift-mean p50 weakened −0.479 → −0.288, i.e. oyakata intensity drift
toward mildness is genuinely slower in the post-D25 world, consistent with
the D25 correction removing corrupt positive-momentum inflation from the
culture feedback inputs.

## 9. The escalation textures are real findings — none are culture-tunable

Three adverse textures fire in the post-D25 measurement. Each is registered
for the backlog; **none authorizes culture-constant tuning** (the matrix is
explicit that adverse textures are never tuning authorization), and none
reopens the lane:

1. **Succession-dominated churn** (77.8% succession starts, escalation triple
   test met): total mature churn volume did not subside — starts *rose* 86 →
   90 — but its composition shifted further toward oyakata-turnover-driven
   transition seeding, which the matrix classifies as artifact texture
   outside the culture-tuning levers by design. "Upstream-resolved" is the
   correct matrix label precisely because the remaining churn is not the
   tuneable kind.
2. **Ever-exit completion degraded to 78.9% with poverty-trap concentration**:
   all 4 open-at-end episodes are desperate-runway stables (funds at entry
   −11.7M to −20.5M yen, runway "desperate" in every case — Kataonami,
   Kokonoe, Nishonoseki, Musashigawa). This is the exact signature the matrix
   routes to human judgment ("long tail concentrated only in poverty-trap
   stables"). It is economy texture — stables too broke to satisfy
   sanction-exit conditions — not culture texture, and it plausibly couples
   to the foreign NPC-rescue-economy lane (L3 obligation-modeling landed
   between baseline and confirmation). Small denominators apply (19 distinct
   episodes post vs 72 baseline, because entries collapsed).
3. **Sanction entries collapsed 2.19 → 0.76/yr — below the sparse floor.**
   Same cause family as baseline (serious welfare incidents dominate entry
   causes in both worlds) at roughly one-third the volume. The direction is
   counter-intuitive against the naive D25 mechanism prediction (stress
   doubling plus honest low morale should push welfare pressure *up*), and
   the sample is small; registered as unexplained sparse texture for human
   awareness, not as a defect and not as evidence of resolution.

## 10. What the confirmation closes and what it leaves open

**Closed — deleted per the plan**: the W6.5 culture-maturity tuning lane.
The positive baseline verdict did not reproduce; the matrix admits no tuning
authorization from any other evidence shape, and the lane is not executed by
inertia.

**Registered for the backlog, outside this lane**:
- Poverty-trap sanction persistence (§9.2) — economy-layer texture, candidate
  input to the NPC-finance/rescue-economy workstream.
- Sparse sanction entries (§9.3) — the sanction system fires rarely enough in
  long-horizon play that its episode statistics are noise-dominated; any
  future sanction-system measurement must design around small counts.
- Succession-driven transition volume (§9.1) — if transition churn is ever
  re-measured, the succession/emergence decomposition must be designed-in
  from the start; the pooled share alone is noise-scale at these counts.

**Confirmation artifacts**: `scratch/measure/w65-postd25/` (raw JSONL +
`culture-maturity-summary.json`, analyzer validation green, zero malformed
rows).
