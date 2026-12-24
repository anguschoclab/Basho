# D13 terminal residuals — calibration-program endgame analysis (2026-12-22)

Terminal measurement state of the kimarite calibration program, 20-basho
in-vivo deep run (43,358 bouts, seed `e2e-year-of-bashos-v1`) at commit
`d408569ad`. This document closes the per-technique calibration campaign and
records *why* the remaining residuals are mechanism-bound, so future work
does not re-attempt mult/window calibration on techniques that cannot respond
to it.

## Final in-vivo ratio table (20-basho deep run)

| technique | n | obs | target | ratio | production split | verdict |
| --- | --- | --- | --- | --- | --- | --- |
| kimetaoshi | 188 | 0.434% | 0.40% | 1.1x | terminal 188 / window 0 | at target — migration correct |
| susoharai | 30 | 0.069% | 0.05% | 1.4x | 14/16 | in band |
| omata | 18 | 0.042% | 0.03% | 1.4x | terminal-dominated | in band |
| tsumatori | 15 | 0.035% | 0.03% | 1.2x | 13/2 | in band |
| chongake | 28 | 0.065% | 0.06% | 1.1x | terminal-dominated | at target |
| nimaigeri | 12 | 0.028% | 0.03% | 0.9x | terminal-only | at target |
| tsuridashi | 32 | 0.074% | 0.10% | 0.7x | 11/21 | noise-band |
| susotori | 7 | 0.016% | 0.03% | 0.5x | terminal-only | noise floor (n=7) |
| uchimuso | 2 | 0.005% | 0.03% | 0.2x | — | noise floor (n=2), unresolvable |
| **abisetaoshi** | **68** | **0.157%** | **0.25%** | **0.6x** | window 58 / terminal 10 | **mechanism-bound residual** |
| **kimedashi** | **73** | **0.168%** | **0.50%** | **0.3x** | window 70 / terminal 3 | **mechanism-bound residual** |

Sample-size caveat: a 4-basho probe of the identical basho sequence measured
kimedashi at 0.34% (0.7x) — the early-basho production rate is roughly double
the 20-basho steady-state average. Roster heterogeneity across the sequence
means short-run measurements are unreliable for rare techniques; treat only
the 20-basho numbers as calibration evidence.

## The exclusivity theory — why the leg family converged and these two can't

Selection weights are frequency-target-scaled:
`weight = KIMARITE_FREQUENCY_TARGETS[id] * SCALE` (then division/drift/era
multipliers). Consequences:

1. In a **shared window**, selection is frequency-proportional — rare
   techniques get their fair ratio *per selection event*, but absolute
   production is bounded by how often their windows open and how rarely they
   co-apply with giants.
2. The **leg family** (susoharai/tsumatori/nimaigeri/chongake/omata/susotori)
   was calibratable because their repaired windows are *exclusive*: the
   noBelt/foot-light/loaded-leg keying describes states where
   yorikiri-family techniques structurally do not apply. Inside exclusive
   windows even a frequency-tiny weight wins selection often, and the
   terminal-table mults then scale production linearly into band. Five of
   six converged (0.9x–1.4x: susoharai, tsumatori, nimaigeri, chongake,
   omata) — see the mult-solve commit `d12c92270`. susotori fell to 0.5x
   at deep-run scale (n=7 — noise-floor, possibly mult-overcorrected).
3. **kimedashi** cannot be keyed exclusive: its honest physics (inside
   arm-lock, victim driven out at the rope) is spatially identical to
   yorikiri's core habitat. Nearly every kimedashi window is also a yorikiri
   window — frequency gap 59x (0.005 vs 0.296). Measured funnel: 1071 windows
   → 119 selections (11%) → 72 conversions. Widening the window to uwate
   grips is *dishonest* physics — outside arm-lock force-outs are already
   tottari's territory (kdgrip census: shitate 827 / uwate 361 / morozashi 0
   in exit-forcing states; the inside-grip keying does not starve the window).
4. The **exit-table path** is equally closed: belt exits are 2.7% of endings
   and the table is frequency-dominated by yorikiri. Contributing even half
   the target through exits alone would need kimedashi drawing ~13% of
   shitate-grip exits, i.e. a flat mult of ~15 against the table's scaling —
   a magnitude that admits the mult is no longer physics but a frequency
   correction, applied bluntly across all shitate exits whether or not the
   lock is genuinely established.
5. **abisetaoshi** shows the same starvation one family over: refined window
   (winner forward-investment ≥ 0.65, victim back-arch ≤ 0.45 on lead-leg
   load, belt + power + victim lean) opens 811 times per 20 basho but
   converts to selection only 8.6% of the time — it co-applies with the
   yoritaoshi/kimetaoshi crush family in every one of those states. Funnel:
   811 → 70 → 59 (conversion 88% is healthy; selection is the squeeze).
   Post-refinement 0.6x is genuine: the 4-basho 1.2x reading earlier in the
   program was small-sample noise (n≈14).

## What would actually fix them (future mechanism work, not calibration)

- **State-conditional finish selection**: model arm-lock establishment as a
  bout state (grip depth/lock quality) rather than flat frequency weights.
  When the lock is established, kimedashi should win selection at high
  probability regardless of frequency scaling — this is how the physics
  actually works, and it is a *feature*, not a constant.
- The same mechanism serves abisetaoshi: a victim already arched backward
  under full body press is not in a generic crush state — the finish is
  nearly determined; selection should reflect that.
- Until such a mechanism exists, these two techniques will sit at 0.3–0.6x.
  That is an acceptable honest residual: they remain present in the
  distribution at the right order of magnitude, correctly classified, with
  correct physics-gated windows — the deficit is frequency fidelity of two
  rare techniques, not wrong outcomes.

## Noise-floor population — closed without repair

uchimuso (n=2), susotori (n=7), tsuridashi (borderline n=32): at 20-basho
scale the Poisson noise floor dominates these counts. Resolving them needs
60+ basho runs or sekitori-scoped sampling; neither is justified against
current program value. uchimuso's window keys (yotsu victim-lean nearCenter,
weight 2) are documented in kimariteStrategies.ts if a future deep-run
program revisits it.

## Methodology lessons (for future measurement work)

- 4-basho in-vivo probes are noise-dominated for techniques under ~0.3%
  frequency — the early-basho production heterogeneity compounds it. Use
  20-basho runs for calibration evidence.
- Census-before-repair paid off every time it was used (abisetaoshi victim
  arch, kdgrip grip distribution, leg-family passengers). The one time the
  census surface silently dropped data (kdgrip keys missing from the report
  filter — fixed in `d408569ad`) it cost a full 20-basho run.
- The synthetic probe (`probe-bout-endings.ts`) is byte-deterministic and
  the correct regression harness for behavior-preservation checks, but its
  population mix diverges from in-vivo for edge-population techniques —
  in-vivo is always the arbiter for calibration truth.
