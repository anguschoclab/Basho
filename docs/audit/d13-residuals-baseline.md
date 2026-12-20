# D13-residuals baseline — pre-fix measurements (2026-12-20)

Frozen at HEAD `385ab9cdc`+ before any residual-fix work. Every workstream's
before/after evidence references this document. Harnesses: synthetic
`measure:kimarite --bouts 5000 --seed d13r-base`, in-vivo
`probe-bout-endings-invivo --basho 3 --seed e2e-year-of-bashos-v1`,
`probe-bout-endings --count 5000 --seed d13r-base`. Raw outputs archived in
/tmp/d13r-baseline/ (ephemeral — regenerate with the same seeds if needed).

## In-vivo sekitori headline (acceptance-relevant)

sekitori kimarite shares (makuuchi+juryo, 1542 bouts) — emergent-gate comparison ═══
  yorikiri       22.7%  gate 0.17-0.40
  oshidashi      12.5%  
  hatakikomi     9.9%  gate 0.03-0.11
  hikiotoshi     6.7%  
  uwatenage      6.5%  
  ashitori       4.9%  

═══ tactic distribution (share of assignments) ═══
  (no tactics recorded — check world.boutTactics capture)

## In-vivo crisis/edge geometry

crisis: entered 18.2% of bouts, escape rate 4.8%
    from push: 858  from belt: 413

═══ D13 CRISIS GEOMETRY ═══

## Synthetic frequency table — flagged deviations

```
okuritaoshi               298  5.960    1.300  OUT OF RANGE
okuridashi                 78  1.560    4.500  OUT OF RANGE
tottari                    13  0.260    1.000  OUT OF RANGE
```

## Never-observed registry entries (synthetic, this seed)

```
Registry entries never observed (24): oshitaoshi, tsukitaoshi, abisetaoshi, tsuridashi, waridashi, yobimodoshi, nichonage, yaguranage, kotehineri, sakatottari, kubiotoshi, gasshohineri, harimanage, osakate, makiotoshi, uchimuso, sotomuso, omata, mitokorozeme, shumokuzori, koshikudake, tsukihiza, fusensho, hansoku
```

Note seed variance: the `d13-kimarite-post` seed showed 20 never-observed with
several rare techniques appearing once; Poisson noise across seeds is real —
classification must use expected-count reasoning, not single-seed presence.

## Category rollup baseline

CATEGORY ROLLUP
Kihonwaza       53.020   53.150
Tokushuwaza     27.140   22.540
Nageite         12.140   18.850
Hinerite         3.460    5.830
Kakeite          3.140    2.360
Hiwaza           0.940    1.290
Sorite           0.160    0.420

Registry entries never observed (24): oshitaoshi, tsukitaoshi, abisetaoshi, tsuridashi, waridashi, yobimodoshi, nichonage, yaguranage, kotehineri, sakatottari, kubiotoshi, gasshohineri, harimanage, osakate, makiotoshi, uchimuso, sotomuso, omata, mitokorozeme, shumokuzori, koshikudake, tsukihiza, fusensho, hansoku

## Henka baseline

```
    henka_success     0.4%  (hardcoded hatakikomi)
    henka_backfire    0.0%  (hardcoded hatakikomi)
    henka sources: tactic 21  spontaneous 7
```

## Known structural facts established during validation (not re-measured here)

- target table sums to 1.0444 — per-technique bands are independent, never joint
- pulldown conversion path is victim-state-blind at weight AND success layers
- velocity models inconsistent: push shared / belt loser-retreat-only;
  forwardMomentum structurally always zero in belt battles
- no voluntary-retreat/turning state exists in the model
- henka backfire path exists but is scale-dead (henkaScore ~120 vs defenseScore ~70)

---

## Phase C spike sizing (from the instrumented census — 1 basho in vivo)

Measurement source: `/tmp/invivo-census.txt` captured at Phase B instrumentation,
hash-equivalence-verified. Key numbers that size the Phase D constants:

### WS1 victim-momentum graduation curve
Victim forward-momentum distribution at pulldown selection (in vivo):
- hatakikomi: low 71.0%, mid 24.8%, high 3.3%, vhigh 1.0%
- hikiotoshi: low 71.7%, mid 23.6%, high+ 4.7%
- tsukiotoshi: low 94.6% — near-pure low-band

The 0.3 gate admits barely-moving victims at scale — overproduction mechanism
confirmed quantitatively. Graduation curve sizing: conversion multiplier
low×~0.3, mid×~0.85, high/vhigh×1.0 yields expected volume ≈47% of current —
inside the halving needed for hatakikomi 9.9%→2.5–5%. Victim-balance resistance
stacks multiplicatively. Calibration-loop starting point, not final.

### WS2 retreat geometry — statistical allocation confirmed
Belt-exit victim |velocityX| at decisive moment: zero 157/157 (100%). Push exits
mid/high but reflect shared drive intensity, not retreat tendency. No
velocity-keyed discrimination is physically available — the validated plan's
terminal-table allocation is the only honest channel. okuridashi joins the
push-exit candidate table; okuritaoshi volume relocates from the leaked
mid-fight window to terminal production.

### WS9 henka rescale ratio
henkaScore 220–260 vs defenseScore 60–80 — measured ratio ~3.5:1, margin 100%
bigpos (>50). Rescale must bring the contest to comparability: target design
henkaScore ≈ technique+speed blend (~70-100 typical) vs defense ≈
balance+read blend (~70-100) with the jitter fractions harmonized.

### WS5 escape/reversal constants
Escape margins: bigneg 72%, neg 17.9%, close 2.4%, pos 7.7%. Escapes 5.5% of
crisis terminals; reversals 0/473. Per-tick probability currently
pivotFactor × clamp(0.2 + marginRatio×0.5). Sizing: base 0.2→~0.28 extends
nonzero probability into the shallow-neg band (17.9% of entries) — estimated
escape share 7–9%, inside the 6–12% acceptance band. Reversal zero-rate is the
pivot-development-speed problem (2.2+ ticks to threshold vs 1–3 tick stands) —
sizing deferred to WS5 implementation measurement.

### WS4 never-observed mechanism
Zero-conversion census: ushiromotare 242 windows, tsumatori 103, susotori 103,
nimaigeri 68, waridashi 43, izori 42, kakezori 42, okuritsuridashi 35,
tsuridashi 33, utchari 28 — windows wide open, selections ~zero. Mechanism is
weight competition against co-applicable giants, NOT absent windows or dead
conditions. Only sotokomata (hinerite) is absent from the frequency-target
table entirely (weight structurally 0). Correction channel: per-technique
condition/window calibration + possible weighting-architecture adjustment —
the windows themselves are healthy.
