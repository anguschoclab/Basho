# D13 Phase C — bounded mechanism spike results

Date: 2026-12-20. Harness: `scripts/measure/spike-d13.ts` (2,000 isolated synthetic bouts/seed `spike-d13-v1`, determinism double-run hashed per experiment) + `probe-bout-endings-invivo.ts --basho 1` lever passthrough. Raw captures: `/tmp/d13-spike/` (ephemeral) — this document is the persistent record.

Control reproduction: edge involvement 28.1% ≈ baseline 28.2%, belt_exit 14.7% ≈ 15.3% — harness sound. All experiments DETERMINISTIC ✓ (double-run hash equality). Determinism hash of the default (all-flags-off) path byte-identical pre/post scaffolding: `b7ab46848b752d809dce3bfee86a27d7` bytes=40517827. RED matrix intact: exactly 24/24 pins failing, zero collateral.

## Single-lever verdicts (synthetic, vs control)

| Lever | Involvement | Crisis entries | Key read |
|---|---|---|---|
| control | 28.1% | 345 | escapes 0, suddendeath 100%, teleport 84.3% |
| L1 orderBoundaryFirst | 28.1% | 534 | involvement-neutral; converts same-tick coincidences from falls-at-edge into crisis entries (spatial share 15.7%→45.5%); push falls then land 99% nearedge — the push race is CLOSE (within 1m) |
| L6 noTorqueTeleport | **13.5%** | 54 | catastrophic alone — teleport is a crutch masking collapse dominance: belt falls jump 988→1264 when removed. MUST pair with race repair |
| L2 beltEffectiveDrive | 27.8% | 342 | inert alone — magnitude distribution unchanged, sign consistency only matters once scaled |
| L2 ×2.0 displacement | **35.1%** | 345 | belt falls shift mid→nearedge/atedge (79.7%/20%); yorikiri 18.4→33.5%; uwatenage 12.0→8.8% correcting toward real 6.1% |
| L4 instabilityRecovery 0.5 | 28.1% | 347 | inert ALONE — but large in combination (see combos) |
| L5 glancingCogFalloff | **32.1%** | 394 | push falls convert toward atedge (96.1%); hatakikomi 4.2→3.0%; glancing destabilization was a major collapse driver (42% of push falls glancing) |
| L3 sharedTranslation | 28.1% | 345 | outcome-neutral; physical coherence only — include as cheap correctness (pairwise separation stops drifting apart) |
| L7 dynamicCrisisPressure | 28.1% | 345 | escapes still 0 alone — units necessary but insufficient: pivot develops too slowly vs toe progression |
| L8 multiTickEscape | 28.1% | 345 | suddendeath eliminated; ALL terminals forced; **multi-tick rope phase exists**: 2tick 58.8%, 3plus 41.2%, zero timeouts — bounded stands geometrically proven |
| L7+L8 | 28.1% | 345 | escapes still 0 — pivot rate ×1 develops ~0.11 rad over a 3-tick stand vs 0.4 threshold; force parity never reached |

## Pivot-rate sensitivity (L7,L8)

| pivot scale | escapes | margin distribution |
|---|---|---|
| ×1.0 | 0% | bigneg 100% |
| ×3.0 | 1.4% | pos 1.0% |
| ×6.0 | **8.4%** | bigneg 80.1%, pos 5.7% — genuinely spread |

**Sizing verdict**: the rope pivot is an explosive committed move, not gradual rotation — it must develop within the 1–3 tick stand window. Phase D design: pivot-as-race (pivot development vs toe progression), not force-threshold comparison.

## Combination experiments

combo-b = L1,L2,L5,L6,L7,L8 scale2.0 pivot4.0; combo-c = combo-b + L4; combo-d = combo-b at scale3.0 (degenerate — yorikiri 50.7%, recrisis churn; scale 3.0 too much).

| metric | combo-b | combo-c | control |
|---|---|---|---|
| plan-operational rope-region endings | — | **66.8%** syn / **50.6%** in-vivo | syn ~28% / in-vivo ~30% (literal rope only) |
| literal rope endings | 33.7% | 34.5% syn / 24.7% in-vivo | 28.1% / — |
| escape rate (of crises) | 15.2% | 27.3%→**2.8–4.2%** after repositioning | 0% |
| yorikiri (synthetic) | 34.8% | 35.8% | 18.4% |
| uwatenage | 7.6% | 7.0% | 12.0% (real 6.1%) |
| hatakikomi | 0.4% | 0.4% | 4.2% (starved — Phase E calibration item) |
| timeouts | 0 | 1 (0.1%) | 0 |
| crisis lengths | multi-tick dominant | 1tick 25–35% / 2tick 40–54% / 3plus 14–21% | 1tick 100% |

**L4 is NOT inert in combination** — with the race repaired, reversible instability is the difference between mid-ring noise-collapse and rope arrival (involvement 39.1→46.7% pre-repositioning).

## Escape-aftermath repositioning (invented mid-spike, RED-pinned)

Without inward repositioning, escapes re-enter crisis instantly (entries 861 ≫ bouts-with-crisis — the escape-accomplishes-nothing churn). With pair-preserving inward repositioning (~1.8m): entries normalize 861→636, escapes drop to genuine events (2.8% syn / 4.2% in-vivo of crises — plausible band; pivot rate is the Phase E calibration dial), endings-at-rope roughly unchanged. **Repositioning is mandatory mechanism**, not optional polish.

## Mechanism verdicts for Phase D (all confirmed)

1. **L2 effective drive + belt displacement ~×2** — the race-ratio repair. Effective signed torque drives both instability and displacement (sign-split defect removed); scale ≈2.0 (ratio 7.1→14.2 ≈ required 14.6); 3.0 overshoots degenerately.
2. **L4 reversible instability** — pressure reversal erodes CoG offset at reduced ratio (0.5 sized); large combination effect.
3. **L5 glancing cog falloff** — off-axis destabilizes less, matching displacement.
4. **L1 boundary-first arbitration** — same-tick fall+boundary coincidences are rope events. Design nuance: eats the at-edge collapse channel (hatakikomi starvation 0.4%) — Phase D must arbitrate genuinely-simultaneous cases rather than blanket reordering (collapse already past threshold before the crossing tick should still fall).
5. **L6 teleport removal** — viable ONLY with race repair; never enter crisis center-ring.
6. **L7 force-units pressure** — attacker driving force vs defender force × pivot quality; dimensionally honest escape contest.
7. **L8 multi-tick rope phase** — no sub-threshold sudden death; pivot evolves during the stand (explosive rate ≈ ×3–4 initial guess); toe progression vs pivot development is the rope race; bounded naturally (timeout rate ≤0.1%).
8. **Escape aftermath inward repositioning** — pair translates inward preserving separation, attacker momentum retention 0.4 (existing constant).
9. **L3 shared translation** — outcome-neutral but physically coherent; include at winner-follows-full.

## In-vivo confirmation (1 basho, 2,335 bouts, combo-c + repositioning)

- plan-operational rope-region endings **50.6% vs ~54% anchor** — gap closed within calibration distance
- crisis entries 100% spatial, 22.5% of bouts; lengths 1t 25% / 2t 54% / 3t+ 21%; escapes 4.2%
- residual calibration items: belt_fall channel still 40.4% (closer in-vivo matchups → noise-collapse; Phase E), attempt_decisive 31.6% of bouts (pre-rope forceout attempts 678 near-edge — legitimate per plan band but the dominant labeled channel), hatakikomi starvation, yorikiri sekitori share 34.7% inside gate 0.17–0.40.

## Calibration tensions handed to Phase E

- yorikiri synthetic 35%+ overshoots the 28–30% target band while sekitori in-vivo sits inside gates — calibrate on IN-VIVO, not the synthetic fixture.
- hatakikomi 0.4% ≪ real ~5% — the at-edge collapse channel needs re-opening (same-tick arbitration design + push collapse rebalancing).
- escape rate dial = pivotRateScale (2.8% at ×4 with repositioning; target band plausibly 5–15% of crises — pick in Phase E with the redesigned pivot mechanics, not the spike multiplier).
- involvement metric can exceed 100% under heavy recrisis churn (scale 3.0) — escapes count rope contact; endings-at-rope is the primary series, involvement the upper bound.
