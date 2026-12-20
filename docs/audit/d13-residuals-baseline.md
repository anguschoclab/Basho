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
