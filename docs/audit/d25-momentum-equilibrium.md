# D25.0 — Momentum-Equilibrium Baseline Measurement (post-D26 codebase)

**Committed as the D25 measurement-gate baseline.** Measurement instrument:
`scripts/measure/probe-momentum-equilibrium.ts` + analyzer, committed in
`0dc91f73f`. Wave: seeds `d25-alpha`, `d25-beta`, `d25-gamma`, 4 years each,
label `pre`, run in the shadow tree synced to `0dc91f73f` — the post-D26
codebase exactly as the lane contract requires (pre-D26 momentum evidence
would not be a valid control). All three seeds completed cleanly: 208/208
weekly rows each, first row simWeek exactly 1, contiguous ordering, zero
schema/invariant violations, zero probe/world integrity failures. Analyzer
validation: all population invariants held in every row (`total =
ephemeral + careerActive`, momentum/satisfaction/stress sample accounting
exact, satisfaction bands sum exactly, deltas nonnegative integers).

One infrastructure note: alpha peaked at 3001 MiB RSS — inside the 4 GiB
abort guard but above the 2.5 GiB lane budget. The D25 probe predates the
weekly-forced-GC mitigation validated in the D26 memprobe; the mitigation is
harness-only (behavior-transparent) and belongs in this probe before the
post-migration wave.

## 1. The corruption is massive, continuous, and exactly as registered

Across 12 seed-years (408,369 career-rikishi weekly samples):

| corruption class | pooled count | share |
|---|---|---|
| momentum samples missing/non-finite or outside `[-5,+5]` | **97,724** | **23.9% of all weekly samples** |
| — of which `aboveMax` (finite, > +5) | the bulk — 18.7% of basho-end finite samples | |
| — `belowMin` / `missing` | ≈ 0 | corruption is legacy-scale, not absence |

The basho-end anatomy shows the two populations coexisting exactly as the
register describes: median momentum estimate **5.79** with row medians
ranging **3 to 43** — genesis/recruit cohorts carry the legacy 0–100 scale
(~50 neutral) while basho-end integration writes canonical-scale values for
tournament participants. `atPlus5` alone is 34% of basho-end samples —
winners saturating the canonical clamp — while a fifth of the population
simultaneously sits above the band entirely. Neither scale means anything
coherent league-wide; meaning depends on which writer last touched the
rikishi, exactly the registered defect.

## 2. The scale confusion is a live satisfaction drag — the load-bearing question is real

`deriveDisposition` reads `(momentum − 50) × 0.2`. Post-migration-neutral
canonical values are read as catastrophic legacy form: a wrestler at
canonical `+5` contributes −9 satisfaction; canonical `−5` contributes −11;
canonical `0` (the intended neutral) contributes **−10**. Legacy-50 wrestlers
contribute 0. The drag is league-wide, constant, and hits hardest exactly on
the rikishi whose momentum is most correctly written — inversion texture,
not merely noise. Whether this accidental drag is load-bearing for
satisfaction/restlessness equilibrium is precisely what the post-migration
probe verdicts; the removal is an intended structural correction per the
lane contract, not a tuning target.

Observed satisfaction texture at basho-end (heavily grant-inflated in
vivo — `grantedCount` never decays while `deniedCount` is forgiven):
median estimate 90.2, bands loyal/wavering/restless/discontent =
28,880/6,200/5,019/4,855 pooled. The discontent population is substantial
(~11%) despite the inflation.

## 3. Request churn is enormous; the incident machine is dead in vivo

Pooled generated requests across 12 seed-years:

| type | count | /seed-year |
|---|---|---|
| request_rest | 61,120 | 5,093 |
| mentor_request | 10,473 | 873 |
| tactic_dispute | 9,922 | 827 |
| seek_transfer | 9,478 | 790 |
| request_intensity | 4,785 | 399 |
| retirement_consideration | 26 | 2 |

**Incidents: exactly zero — 0.00/year pooled, zero scandal, zero welfare,
in every seed.** This is legitimate texture, not instrument failure:

- The counter wiring is proven end-to-end: request deltas flow in vivo
  (thousands per year) through the same AGENCY_DIAG mechanism, and the
  red-first unit tests pin exact branch-selection arithmetic in vitro.
- The escalation conjunction is three-way: restlessness ≥ 80 AND stress ≥ 70
  AND deniedCount ≥ 1 simultaneously. Stress ≥ 70 populations exist in vivo
  (peaks of 99–129 rikishi per seed; 9.0% of basho-end samples) and denial
  logic is real (transfers almost always refused, hard drivers refuse rest)
  — but the *simultaneous* conjunction with restlessness ≥ 80 requires
  extreme stress plus extreme low satisfaction plus fresh denial memory in
  the same week, and grant-healing/forgiveness erosion works against
  accumulation. In young (≤ 4 year) worlds the conjunction legitimately
  never completes.

**Gate-5 consequence, pre-registered for the post-migration review:** with
pre incidents at 0.00/year, the gate-5 cap is `1.25 × 0 + 2` = **2.0
incidents/year**. If the migration's intended corrections (removal of the
accidental −2 stress/week relief valve that legacy momentum ~50 permanently
triggered through the canonical form-stress reader, and removal of the
heya-morale inflation) push incident texture above 2/year, gate 5 will
breach — and per the lane contract that breach, carrying these signatures,
is intended-correction texture routed to human review, not evidence the
migration is wrong. The baseline establishes that any nonzero post-migration
incident texture is *created* texture: the machine is entirely dead today.

## 4. Tactic disputes are alive — the gate-6 baseline

Pooled 9,922 generated tactic disputes over 12 seed-years (2,549–3,814 per
seed). The feature is strongly alive pre-migration; gate 6 requires only
`> 0` post-migration, but this is the diagnostic volume baseline — the
corrupted dispute gate (`momentum ≤ 25` on the legacy scale, which
canonical-negative wrestlers satisfy spuriously while legacy-scale wrestlers
never do) means today's volume partially measures scale confusion rather
than design intent. Post-migration volume *changes* in either direction are
expected texture; only a dead-zero count fails.

## 5. Dynamism and saturation texture (the gate-3/4 reference shape)

Basho-end pooled: `absAtLeast0_5` covers 95.9% of finite samples (dynamism
is not the pre-migration problem — runaway magnitude is); `atPlus5` 34.2%
saturation at the top boundary vs `atMinus5` 2.6% at the bottom — massive
positive-boundary pile-up from basho-end integration of winning records,
far above the post-migration 20% cap. This is the texture the canonical
writer clamps and rescaled integrator are designed to reshape; the
asymmetry (top-heavy) reflects winning-record integration dominating while
legacy-scale corruption inflates the mean.

## 6. What the baseline authorizes

Per the lane contract, measurement precedes implementation and this audit
is the control the post-migration wave compares against. The baseline
confirms every premise the migration is built on:

1. Corruption is real, massive, continuous, and two-scale (§1) — the
   migration target exists.
2. The satisfaction drag inversion is live texture (§2) — the
   canonicalization is a correction, not a cosmetic.
3. The incident machine is dead and stress texture is substantial (§3) —
   the intended-correction watch items are correctly pre-registered.
4. The dispute feature is alive (§4) — gate 6 is meaningfully testable.

**The lane is clear to proceed to test-first construction** (the atomic
migration commit), exactly as sequenced: inventory freeze → contract/fixture
test migration with red capture → atomic production migration → verification
→ post-migration probe wave on identical seeds.
