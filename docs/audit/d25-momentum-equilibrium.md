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

---

# Part II — Post-Migration Measurement (atomic commit `a0b1330be`)

**The migration landed and all six pre-registered acceptance gates pass.**
Wave: identical seeds `d25-alpha`, `d25-beta`, `d25-gamma`, 4 years each,
label `post`, run in a shadow tree at exactly `a0b1330be` (the atomic
migration commit). All three seeds completed cleanly: 208/208 weekly rows
each, first row simWeek exactly 1, contiguous ordering, zero schema or
invariant violations. Probe memory texture transformed by the GC mitigation:
year-1 RSS ~235 MiB vs ~930 MiB pre-mitigation; no seed approached the guard.

## 7. Gate verdicts — six of six pass

| gate | pre-registered criterion | measured | verdict |
|---|---|---|---|
| 1 zeroCorruptSamples | post corrupt samples exactly 0 | **0** (pre: 97,724) | **PASS** |
| 2 bashoEndMedianInBand | pooled post basho-end median in [−1, +1] | **+0.456** | **PASS** |
| 3 dynamismGte10pct | ≥10% of post basho-end samples at \|momentum\| ≥ 0.5 | **89.6%** (40,509/45,186) | **PASS** |
| 4 saturationWithinCaps | basho-end ±5 rail shares ≤ 20%; intra-basho ≤ 30% | +5: 17.3%, −5: 12.7%; intra +13.7%/−9.6% | **PASS** |
| 5 incidentVolumeBounded | post incidents ≤ 1.25×pre + 2 per year | post 0.0/yr vs pre 0.0/yr (cap 2.0) | **PASS** |
| 6 tacticDisputesAlive | post generated tactic disputes > 0 | **13,075** across 12 seed-years | **PASS** |

## 8. The corruption is gone — the scale now means one thing everywhere

The pooled basho-end momentum distribution moved from the corrupted shape
(pre: median **5.79**, mean 9.02, per-row medians reaching **43** — legacy
magnitude samples polluting outright, physically impossible on the canonical
scale) to a centered canonical distribution (post: median **+0.456**, mean
+0.380, per-row medians tightly bounded in [0, 1]). The mild positive lean is
honest selection texture: wrestlers who win more populate the measurement
window longer because weakness exits the career population.

Dynamism is the strongest evidence of repair: **89.6%** of basho-end samples
sit at |momentum| ≥ 0.5 against a 10% floor — the integrator is alive
everywhere, not niche. Saturation passes within caps but is the texture most
worth watching: 17.3% of basho-end samples pin at the +5 rail (cap 20%).
Win-streaks saturate the integrator exactly as designed; the share is high
because the canonical ±1/2-per-basho deltas reach the rail within a few
tournaments. This is registered as measurement texture, not a defect — the
caps are the pre-registered verdict and they pass.

## 9. The intended-correction signatures fired exactly as pre-registered

The validation pass pre-registered two upward stress/incident pressures as
*intended correction texture*, and both are visible:

- **Stress roughly doubled**: basho-end median 0.0 → 5.66, mean 16.1 → 32.4.
  This is the relief-valve removal: pre-migration, legacy momentum ~50
  permanently satisfied the canonical form-stress reader's `>= +2` hot-streak
  branch, granting every rikishi −2 stress/week forever. Post-migration,
  momentum centered near zero hits neither branch — relief is now earned by
  genuine form only. The doubling is the correct-scale equilibrium, not a
  regression.
- **Tactic disputes rose** 9,922 → 13,075 (+32%) and **seek_transfer nearly
  doubled** 9,478 → 18,218. Validation explicitly disproved the
  strict-decrease prediction: the canonical integrator reaches the dispute
  gate within a few tournaments where the corrupted scale almost never could.
  Elevated restlessness texture in a higher-stress world lifts transfer
  seeking. Both volumes are diagnostic evidence of live features, not
  direction gates — and gate 6's dead-feature test passes decisively.
- **Satisfaction is scale-stable**: median 90.2 → 93.4, mean 71.8 → 70.3.
  The `deriveDisposition` canonicalization (corrupt input treated as
  saturated +5, never raw-50×scale) holds the disposition surface inside its
  domain exactly as pinned.

## 10. The incident machine remains dead — downstream-relevant texture

Gate 5 passes trivially (0.0/yr post vs 0.0/yr pre, cap 2.0/yr), but the
deeper texture deserves honest registration: **doubling league-wide stress
did not produce a single incident in 12 seed-years.** The escalation
conjunction (restlessness ≥ 80 ∧ stress ≥ 80 ∧ same-week denial ≥ 1) remains
too narrow for the elevated-stress equilibrium to ever reach. The migration
repaired the scale; it was never scoped to revive the incident pathway. This
is load-bearing evidence for the downstream T0/W6.5 culture lane: agency
incidents are an input to the welfare/sanction feedback loop, and that input
is empirically inert in vivo — any culture-feedback measurement must treat
the incident channel as absent texture, not as a signal source.

## 11. What the post-migration measurement authorizes

1. **The D25 lane's behavior work is complete.** Corruption eliminated
   (gate 1), scale centered (gate 2), integrator dynamically alive (gate 3),
   saturation bounded (gate 4), no incident regression (gate 5), dispute
   feature live (gate 6). All gates evaluated on pooled post rows over
   identical seeds against the pre-registered criteria — no criterion moved.
2. **The canonical momentum scale is now the single meaning** across
   writers, readers, persistence, and display, enforced at the codec
   boundary (save 1.28.0 rejects out-of-band momentum) and by the contract
   test suite landed in the atomic commit.
3. **Downstream lanes inherit honest baselines**: the T0 post-D25
   confirmation run measures culture texture against a world where momentum,
   stress, and satisfaction mean what they say. The dead incident channel
   (§10) is registered texture the W6.5 verdict matrix must not misread as
   a tuning target.
