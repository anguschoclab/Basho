# D22 retention-policy revisit — measured numbers vs the decision matrix (2026-12-28)

**Verdict: the decision matrix STANDS — no verdict flips. But the register's
gc-comfort argument is weaker than stated for interactive play, and memory
capacity planning must use the measured live-heap rates, not the retired
projection. One residual watch item registered.**

## The revisit question

The original matrix (2026-12-25) reasoned partly from a marginal-heap-growth
projection (~10 MB/yr and decelerating). The D26-era memprobe measured
materially higher: **40–122 MiB/yr live-heap growth in years 1–4**,
decelerating. The register instructed a revisit with measured numbers.

## Per-verdict re-examination

**1. Cold rivalry pairs — PRUNE (shipped).** Unaffected: the verdict was
consumer-driven (zero consumers of dead pairs, substrate preserved in cold
storage), not memory-driven. The pruning's 37% year-6 mass reduction is
additive benefit, not the justification.

**2. Permanent population — RETAIN.** Unaffected: the verdict is structural —
oyakata/personIdentities ARE the identity backbone that succession, elder
stock, and every historical record key into. No retention policy is possible
without deleting game content. Memory measurements cannot flip a structural
verdict; they can only inform capacity planning.

**3. Durable events — RETAIN.** Unaffected: growth measured slow (~1.2k
entries/yr), and these are the game's actual history. No measured number
approaches a mass that would justify deleting game history.

## The honest correction — gc-comfort is probe-only

The register note's comfort — "weekly forced `Bun.gc` halves RSS" — requires
a correction: forced gc exists **only in measurement-probe harnesses**
(`probe-retention-decomposition.ts`, the D26 probes). Nothing in production
forces gc. Interactive play relies on the browser/Electron collector, which
handles unreachable churn fine but cannot help with *retained* mass — and
the 40–122 MiB/yr figure is precisely retained mass. The correct interactive
planning number is therefore the live-heap growth itself, unmitigated.

Even so: with deceleration, cumulative multi-year footprints remain inside
the 4 GiB probe-validated envelope for 20-year horizons, and no evidence
suggests interactive play diverges upward (if anything headless autosim
accumulates MORE per game-year because no interactive-path cleanup runs in
some lanes). The verdicts stand on structural grounds regardless.

## Residuals registered

1. **Capacity-planning baseline correction**: the ~10 MB/yr projection is
   retired. Any future memory budgeting uses the measured 40–122 MiB/yr
   early-years range with documented deceleration.
2. **Watch item — interactive long-campaign memory**: 20-year memory
   evidence is headless-only. A long interactive campaign's real footprint
   (renderer GC behavior, digest/UI-layer retention) has never been
   measured. No scheduled work; revisit if players report long-campaign
   memory pressure.
