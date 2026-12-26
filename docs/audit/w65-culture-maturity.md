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
