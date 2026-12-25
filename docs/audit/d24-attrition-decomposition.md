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
