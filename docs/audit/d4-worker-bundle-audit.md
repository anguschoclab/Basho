# D4 — engine.worker bundle composition audit (2026-12-22, commit adc909697)

Measurement-first audit of the worker bundle weight problem. Production build
`bunx vite build --sourcemap`, artifact `dist/assets/engine.worker-*.js`,
span-attribution via the `source-map` library's eachMapping in GENERATED_ORDER
(minus unmapped runtime helpers). Method validated against the register's
prior measurement: chainRegistry attributes 42kB here vs 41.6k reference.

## Headline — runway is measured in days

| measurement | bytes |
|---|---|
| worker artifact at HEAD | **1,239,539** |
| budget cap (interim re-baseline) | 1,250,000 |
| headroom | **10,461 (0.84%)** |
| growth since Dec-3 measurement | 1,182,403 → 1,239,539 = +57,136 over 19 days (~3.0k/day) |

At the measured growth rate the cap blows in **~3-4 days**. The bundleBudget
gate lives in tests/slow (nightly), so the breach fails the nightly before it
blocks PRs — but the treadmill re-baseline option is explicitly rejected by
the register, and every foreign-stream engine addition now lands within 1% of
the ceiling.

## Composition (span-attributed, 1,186kB of 1,200kB accounted)

| share | module group |
|---|---|
| 207kB (17.2%) | engine/bout |
| 117kB | engine/npc |
| 94kB | engine/generation |
| 77kB | node_modules — **of which @nhatnguyet astrology libs: 69kB** |
| 72kB | engine/events |
| 58kB | engine/tick |
| 47kB | engine/core |
| 44kB | engine/economy |
| 41kB | engine/lifecycle |
| 38kB | engine/banzuke · 38kB engine/uranai · 36kB governance |

Top files: chainRegistry 42kB, bout aftermath 26kB, eventPresentation 22kB,
bout stakes 22kB, kimariteStrategies 16kB, idIntegrity 14kB, SponsorGenerator
13kB, am-lich/tu-vung 13kB, bout narrative/context 12kB, LoopDecisionEngine
12kB, kimariteEnrichment 12kB, bat-tu/ve-svg 11kB.

## Lever analysis

### Lever 1 — narrative/prose relocation (~134kB theoretical, architectural)

Worker-live prose generation totals ~134kB: bout narrative (aftermath 26 +
stakes 22 + context 12 + frames 10 = 70kB), chainRegistry 42kB,
eventPresentation 22kB. Verified worker-liveness: bout resolution imports
boutNarrative → narrateAftermath during result composition, and results carry
the generated text inside `pbpLines`/narrative fields persisted into world
state. Relocating prose rendering to the main thread means re-contracting
BoutResult to structured-only data — a save-format-affecting architectural
change. This is the ONLY lever with triple-digit-kB upside, and it is
genuinely big work.

### Lever 2 — nhatnguyet dependency surgery (69kB present, 10-25kB recoverable)

`@nhatnguyet/bazi` is a one-line `export * from "@nhatnguyet/bat-tu"` barrel.
The engine uses exactly one function — `castBaZi` — for four-pillars chart
calculation in uranai. Barrel-chain re-exports (`export *`) defeat fine-grained
tree-shaking: the namespace is treated as potentially-live wholesale.

Measured dead/near-dead weight inside the 69kB:
- **ve-svg.js 11kB — definitively dead**: SVG chart-*drawing* infrastructure;
  the engine never renders SVG in the worker. Imported by en.js (castBaZi's
  module) for sibling exports the engine never calls.
- **tu-vung.js 13kB — probably dead**: Vietnamese interpretive vocabulary for
  localizeBaZi's rich-text path. The engine consumes only structured pillar
  data (stem/branch/elements/dayMaster), never the prose localization, and
  passes no `lang` — but whether the structured labels route through the
  vocabulary tables needs runtime verification before removal is safe.
- residual am-lich English-API surface — unmeasured, same barrel problem.

Recovery paths are all unattractive: deep imports are blocked by the package
`exports` map (only `.` is exported); patch-package/vendoring carries
maintenance cost; upstream fix possible but out of our control. **Realistic
recovery 10-25kB at moderate fragility cost** — worth doing only if the
architectural lever is deferred, since 20kB merely doubles a 10kB runway.

### Lever 3 — everything else: diffuse, worker-live, honest weight

generation 94kB is logic-heavy services (SponsorGenerator 13k, RosterFactory,
candidate/recruitment machinery) needed continuously for intake — no data-
table externalization win available. npc 117kB is the weekly AI loop —
worker-core. No dead subsystems identified in the top-50 files.

## Verdict / recommendation

1. There is **no cheap lever**. The composition is dominated by worker-live
   engine logic plus prose that is architecturally embedded in the result
   contract.
2. The decision is really **when**, not whether, to do the narrative-relocation
   architecture work — every week of delay costs ~20kB of additional
   accumulation that the relocation then has to cover.
3. Interim triage options, in descending honesty: (a) nhatnguyet surgery for
   +10-25kB runway at moderate fragility; (b) re-baseline the cap once more
   with an explicit sunset date tied to the architectural work; (c) freeze
   non-critical engine feature growth until relocation lands (socially
   expensive, technically free).
4. Whatever lands must be verified with `bench-pipelines` + the bundleBudget
   gate, and byte-level determinism is unaffected by any of these levers
   (they move code, not logic).

## Addendum 2026-12-22 (evening) — full-surface census correction

Re-measurement with per-file span attribution over the complete
`bout/narrative/` directory (`scripts/measure/probe-worker-bundle-composition.ts`,
artifact 1,220,474 bytes, headroom 29,526 / 2.4%) corrects the lever census
upward. The original top-file list missed the tail modules:

| file | bytes |
|---|---|
| aftermath.ts | 26.7kB |
| stakes.ts | 22.1kB |
| context.ts | 12.7kB |
| frames.ts | 10.1kB |
| interview.ts | 6.9kB |
| prelude.ts | 4.5kB |
| postbout.ts | 4.4kB |
| helpers.ts | 2.1kB |
| resolution.ts | 2.1kB |
| pipeline.ts | 1.1kB |
| ceremony/personGeography/boutNarrative | 1.4kB |
| **TOTAL bout-narrative surface** | **94.0kB** |

plus eventPresentation 22.2kB and the almanac-closure narrativeEnrichment
3.9kB — **total honest relocation lever ~120kB**, not the ~134kB originally
estimated (which included the non-relocatable chainRegistry 42.6kB) nor the
~70kB bout-only top-file figure. Individual module disposition (interview/
ceremony may have non-bout consumers) is Phase-2/3 inventory work in the
approved relocation program.

## Resolution 2026-12-23 — program CLOSED: events landed, bout relocation declined (status quo)

The relocation program executed through measurement-driven completion and is
closed by user decision:

**Landed:**
- **Phase 0** — sunset re-baseline (cap 1.25MB→1.35MB) + full-surface census.
- **Phase 1 — events surface** (`ab39a7e82`): eventPresentation fully excised
  from the worker (22.2kB→0.0kB attribution; artifact 1,220,474→1,200,477,
  −19,997 bytes net). Events ship structured-only across the worker boundary;
  `data._names` enrichment at apply time; all text resolution render-side via
  `resolveEventText`. Dedupe re-keyed onto structured-content hash (strictly
  more precise — documented behavioral improvement). Verified by the
  byte-for-byte matrix oracle (93/93 over frozen pre-relocation reference vs
  snapshot resolution, 26 combos / ~90 real payload instances) plus the
  reframed corpus-characterization drift tripwire.

**Declined — bout narrative (user call, 2026-12-23):** the relocation premise
inverted under measurement. Bit-exact input capture weighs ~22KB/bout
(~14MB/basho serialized — composition: thin standings-scan closure 9.4KB,
heya entities 2.9KB, events 2.3KB, standings 2KB) vs ~4–5KB/bout for the
frozen text it replaces — persistence-oriented snapshots are never
cost-positive even optimally slimmed, and participant history arrays are an
unbounded time bomb. The alternatives were ephemeral narrative (exact for
current basho; archived-bout context beats degrade or suppress — contextual
lines are ~70% of text volume and the career page's notable-bout highlights
are the casualty) vs status quo. User chose status quo: exact historical
prose is part of the game's soul, frozen text costs nothing not already
being paid, and post-re-baseline headroom (~150kB at ~3kB/day) is months
of runway. Bout narrative stays in-worker; the 94.0kB surface remains.

**Residual artifacts (zero runtime cost):** capture/resolution machinery
(`src/engine/bout/narrativeSnapshot.ts`, `src/presenters/boutNarrativeResolution.ts`)
remains committed but UNWIRED, oracle-verified (byte-identical mass in-vivo
regeneration; JSON-round-trip invariant), as the documented implementation
path if the calculus ever changes — e.g. save-path compression making
duplication cheap, or ephemeral narrative becoming acceptable. The wiring is
a documented 2-line enablement in boutResolver. The input schema + read-set
teeth test (`narrativeInputReadSet.test.ts` — proxy instrumentation proving
generation reads nothing outside the schema) remain as permanent guards.

**Future bundle pressure** should pivot to non-narrative weight: the largest
remaining composition groups are engine/npc (120.2kB), engine/bout(other)
(117.6kB — physics/kimarite, not narrative), and engine/generation (93.1kB).
