# D22 — Long-horizon state retention: consumer audit, decision matrix, and the rivalry-pair pruning

Date: 2026-12-25
Status: decisive for question 1 (rivalry pairs — implemented); documentary for questions 2-3
Evidence: `scratch/measure/` memory probes, isolated before/after pairprobe runs (`/tmp/pp-iso-*.jsonl`,
copied to `scratch/measure/d22/`), consumer audit of 47 files referencing `rivalriesState`

## The three decision questions (from the backlog register)

1. Do cold rivalry pairs have consumers? (media, HOF, folk memory)
2. Does permanent population accumulation have a retention policy? (person identities, oyakata, candidates)
3. Do durable events need a retention policy?

## Consumer audit — rivalry pairs (question 1)

Method: enumerated all 47 non-test files referencing `rivalriesState`/`RivalryPair`, classified each
by read pattern (scan-all vs point-lookup) and by filtering behavior (heat threshold, active-roster
membership, or none). Then read every scan-all consumer's actual semantics.

### Finding: zero consumers read dead-pair data

A "dead pair" = both members retired/archived, or one member retired (they can never meet again;
heat decays monotonically to zero and never rises). Every consumer falls into exactly one of:

| consumer class | examples | why dead pairs are invisible |
|---|---|---|
| heat-threshold scans | LeaguePerception (heat<40 skip), MediaPreBashoService (heat>30 gate), digestProjections (heat≥40), rivalriesProjections hot-lists (heat≥55), AdvisorService, planOutcomes | dead pairs sit at heat 0 permanently — heat only decays, never regenerates without meetings |
| active-roster filtering | perception.ts (heya.rikishiIds), harmony.ts (`world.rikishi.get` both members), weekly/agents.ts (same), planOutcomes (ids set) | retired members leave heya rosters at retirement and the active map at year-end summarization |
| point-lookup for active fighters | DramaMatchmaker (`pairs[pairKey]` for two active bout participants), bout.ts onBoutResolved | a bout between two actives never involves a retired member |
| write-path seeding | seeding.ts initial/sparring seeding | seeds from active-population cross-product; never re-seeds a pair whose member can't spar/fight |

The one apparent scan-all consumer with no filter (`rivalriesProjections` stats counting) is UI chrome
whose only dead-pair effect was inflating a total count the player never meaningfully acts on.

### The substrate survives pruning

Each retiring rikishi's **full record** — including the cumulative per-opponent `h2h` map and bout
history — is archived to cold storage at retirement (`archiveRikishiToColdStorage`). Any future
folk-memory or career-retrospective feature can reconstruct head-to-head rivalry texture from the
archived records of both members. `rivalriesState.pairs` is a **denormalized cache of live narrative
state**, not the primary historical record. Pruning dead pairs loses nothing that is not already
preserved in a more authoritative form.

### The accumulation mechanics (why the legacy cull never fires)

The pre-existing cull required ALL THREE of: heat < MIN, meetings < MIN, weeks-since-met > LONG.
Heat decays to zero within a year or two of the last meeting — but `meetings` never decreases.
Any pair with a real history (meetings ≥ the floor) could **never** cull, even decades after both
members retired. Measured pre-change: 17,613 entries by year 6, growing linearly ~+2k/year, with the
dead-pair fraction climbing monotonically (see measurement below).

## Decision matrix

| question | verdict | rationale |
|---|---|---|
| 1. Cold rivalry pairs | **PRUNE at retirement** — implemented this lane | zero consumers; substrate preserved in cold-storage h2h; the one clearly unbounded non-population structure |
| 2. Permanent population (oyakata, personIdentities, candidates) | **RETAIN — structural** | these ARE the game's legacy texture: elder stock/succession reference oyakata permanently; personIdentities are the identity backbone every historical record keys into. No pruning is possible without deleting actual game content. Growth is modest and decelerating (measured: marginal heap growth 20→14→10 MB/yr over years 1-6) |
| 3. Durable events | **RETAIN — already bounded by design** | the live log is capped at 10k non-durable entries; durable categories (career/basho/milestone/discipline/promotion/headline) are the game's actual history — the input to retrospectives, HOF texture, media memory. Measured growth slow: ~12k→19k entries over 6 years (~1.2k/yr). Deleting them would delete the game's soul for a few MB |

## Measurement (isolated before/after, 6-year faithful sim)

Design: two worktrees at the same commit (`5c6b05421`), differing ONLY in
`phase01_week_rivalries.ts` (9 diff lines — the pruning block). Same seed (`pairprobe`),
weekly samples of pair counts split by member-liveness. This isolates the pruning effect from
the D18-tail bout changes that contaminated the first (discarded) run.

Results (313 aligned weekly samples per run, complete 6-year horizons):

| sim-week | BEFORE total | BEFORE active | BEFORE dead | AFTER total | AFTER active | AFTER dead | active Δ |
|---|---|---|---|---|---|---|---|
| 0 | 12 | 12 | 0 | 12 | 12 | 0 | +0 |
| 52 | 7,800 | 7,332 | 468 | 7,332 | 7,332 | 0 | +0 |
| 104 | 11,154 | 10,139 | 1,015 | 10,139 | 10,139 | 0 | +0 |
| 156 | 11,683 | 9,585 | 2,098 | 9,585 | 9,585 | 0 | +0 |
| 208 | 14,597 | 10,915 | 3,682 | 10,915 | 10,915 | 0 | +0 |
| 260 | 14,829 | 9,459 | 5,370 | 9,459 | 9,459 | 0 | +0 |
| 312 | 16,629 | 10,498 | 6,131 | 10,498 | 10,498 | 0 | +0 |

Three decisive findings:

1. **Behavioral equivalence is exact, not approximate.** The both-active pair count is identical
   in every one of the 313 aligned weekly samples (max |delta| = 0). The living world evolves
   bit-for-bit the same with or without pruning — empirical proof of the zero-consumer audit
   finding, stronger than the static analysis alone. (Note: pair-state participates in the
   serialized world, so any dead-pair read anywhere in the simulation would have perturbed
   this trajectory. Nothing did.)

2. **The dead-pair accumulation is real and accelerating through mid-game.** Before-world dead
   marginals: +468/+547/+1,083/+1,584/+1,688/+761 per year. The year-6 deceleration is the
   legacy triple-condition cull finally claiming low-meeting dead pairs; the high-meeting
   residue accumulates regardless. Final before-world total 16,629 pairs at year 6 corroborates
   the backlog's earlier 17,613 measurement (different seed/era, same magnitude).

3. **The pruning eliminates 37% of year-6 pair-state mass** (16,629 → 10,498 entries) and the
   share grows monotonically with horizon — dead pairs are a one-way ratchet in the unpruned
   world. At ~311 serialized bytes/pair the year-6 saving is ~1.9MB of serialized state rising
   to ~4MB by year 10 and ~11MB over 25 years at the measured rates, plus the weekly
   spread-copy cost of every dead row in the decay loop (allocation churn eliminated, the
   perf angle) — modest against the structural masses, but pure waste eliminated at zero
   behavioral cost.

## Implementation

`phase01_week_rivalries.ts`: in the weekly decay loop, skip copying a pair to the next state when
either member is retired (`isRetired`) or absent from the active rikishi map (already summarized
to historical/cold storage). No heat/meetings conditions — a pair that can never meet again is
pure history regardless of how storied it was, and the history lives in cold storage.

Test-first: 3 correct-direction reds (retired-member cull despite high heat+meetings; absent-member
cull; sibling-preservation), plus characterization pins (active-active pairs survive regardless of
meeting count; decay arithmetic unchanged for survivors). Two pre-existing decay tests needed
fixture repair — they had never populated the active rikishi map, which production semantics now
(and honestly always did) require for a living pair.

Verification: typecheck clean; fast suite green on owned files; determinism byte-identical
both horizons (basho 23.1MB, year 41.7MB); zero slow/perf-test exposure to rivalriesState
(scan-verified); the full-suite failure set is entirely foreign in-flight lanes
(transfers/recruitment/cognition — each failure individually attributed: npcWeekly snapshot
drift in recruitment sections, functionLengthBudget all four in foreign files, lintConfigDrift
foreign `transfers` subdir, designBible foreign palette violations, factoryDiscipline foreign
transfers test, architectureBaseline foreign TRANSFER_* command additions).

## Honest residuals

- The pruning removes pairs at the FIRST member's retirement, not the second. A one-member-active
  pair can never meet again either, so this is correct — but it means "active rival's retired
  legend" texture in UI depends on the heat-decay tail of a pair that no longer exists. No consumer
  ever surfaced that texture (verified), so nothing is lost in practice; the retirement events
  themselves carry the narrative.
- Behavioral equivalence rests on the consumer audit plus the empirical both-active tracking check
  (measurement section). It is not provable by determinism harness, which validates same-code
  reproducibility, not cross-version equivalence.
- Memory impact is real but modest: pairs are ~300-500 serialized bytes each; at measured rates the
  pruning removes a mid-single-digit-MB-per-decade accumulation. The dominant retention masses
  (career accumulation in active years, permanent population) are structural and untouched by design.

---

## Measured-numbers revisit (2026-12-28) — the register-mandated re-adjudication

The priority table directed: "Revisit the retention-policy decision with the measured
numbers, not the projection." The D26 memprobe anatomy measured 40–122 MiB/yr live-heap
growth against the ~10MB/yr projection the verdicts above were made under — but that
anatomy was (a) pre-pruning and (b) unattributed: the counted collections are thousands
of entries while the heap holds millions of strings, so no verdict could be re-tested
against it directly. Two instruments closed the gap:

- `scripts/measure/probe-retention-decomposition.ts` — 4-year faithful sim post-pruning
  (seed "memprobe", same as the pre-pruning baseline), quarterly forced-GC snapshots:
  heapStats plus a recursive world-graph walker attributing object/string/array mass to
  depth-2 segment paths, with exact censuses of the decision classes (durable vs
  non-durable events by the production `isDurableEvent` derivation; pair liveness by the
  exact pruning predicate).
- `scratch/droptest.ts` — the leak-discrimination experiment: heap measured with the
  2-year world alive in-scope, then after the reference drops and frames unwind.

### The leak question is settled first: there is no leak class

| measurement | heap | strings |
| --- | --- | --- |
| baseline (post-setup, no sim) | 10 MiB | 21k |
| in-scope, 2-year world alive | 279 MiB | 2.83M |
| **post-drop same-tick** | **45 MiB** | **178k** |
| after drain / after allocation churn | 45 MiB | 172k |

~234 MiB of the in-scope heap dies with the world reference — the growth is
world-descendant logical retention plus pinned-transient churn that releases on frame
unwind (JSC conservative-stack behavior under allocation pressure), not permanent
module-level accumulation. The genuine non-world residual is ~17 MiB/yr — real but an
order of magnitude below the world mass, and partly one-time interning. Consequence:
the retention policy's true stake is the world graph, which is also exactly what gets
serialized into save files — **save weight, not just heap** (67M string chars in the
world at year 4 ≈ 60–70 MB of save JSON).

### Measured decomposition (post-pruning, years 1→4)

Heap 152→432 MiB (~93 MiB/yr). World-graph string chars 32M→67M (~+12M chars/yr);
the remainder of heap growth is allocation-churn pinned transients (see findings).
Per-class string-chars trajectory, year-end snapshots:

| segment | y1 | y2 | y3 | y4 | shape |
| --- | --- | --- | --- | --- | --- |
| rikishi.almanacRecord | 21.1M | 31.3M | 36.4M | 38.8M | decelerating — cap fill-in |
| narrative.events | 3.8M | 4.7M | 6.4M | 7.7M | **linear, accelerating** |
| historicalRikishi.almanacRecord | 0.9M | 3.2M | 3.3M | 4.7M | cohort-aging fill-in |
| rikishi.history (MatchResultLog) | 1.0M | 2.0M | 2.9M | 3.8M | linear fill-in |
| history.ledger | 0.5M | 1.0M | 1.7M | 2.4M | **linear** |
| rikishi.h2h | 0.7M | 1.3M | 1.7M | 2.2M | fill-in toward equilibrium |
| oyakata.memory | 0.65M | 0.9M | 1.1M | 1.3M | linear, modest |
| narrative.rivalriesState | 0.5M | 0.7M | 0.7M | 0.9M | **flat — pruning holds** |
| personIdentities | 45k | 57k | 69k | 81k | noise-scale |

### Re-adjudication of the three verdicts

**Cold rivalry pairs — PRUNED verdict CONFIRMED, quantitatively.** Zero dead pairs at
every one of 17 quarterly samples across 4 years; both-active counts oscillate
7k–12k with seasonal texture; segment mass stable under 1M chars. The pruning is live
and the eliminated class stays eliminated.

**Permanent population — RETAINED verdict CONFIRMED.** +11k chars/yr is noise-scale;
the population was never the mass. No action.

**Durable events — premise falsified; re-adjudicated as a cold-archive question.**
The original matrix retained durable events as "already bounded by design." The
measurement falsifies that premise: durable entries are exempt from all trimming by
design (`isDurableEvent` — headline importance plus career/basho/milestone/discipline/
promotion categories), so they accumulate linearly forever — 3,875 → 8,179 → 12,822 →
18,345 over four years, and accelerating (+4.3k/+4.6k/+5.5k per year). Meanwhile the
consumer audit is unambiguous: every reader of the events log uses small recent windows
(limit 20/120 — holiday narrative, selector recency, digest projections); zero consumers
in history/media/narrative scan the deep tail. The durable tail is **write-only
accumulation** in hot memory.

*Reconciliation with the parallel revisit (`docs/audit/d22-retention-revisit.md`,
committed concurrently with this measurement):* that document reaffirmed RETAIN on
values grounds — durable events are the game's actual history, and the D4 closure ruled
exact historical prose part of the game's soul — and corrected the gc-comfort argument
(forced `Bun.gc` is probe-harness-only, nothing in production forces it; adopted here).
Two of its factual premises do not survive measurement, however: the durable growth rate
is not "~1.2k entries/yr" but **+4.3k→+5.5k entries/yr and accelerating** (direct
quarterly census), and the verdict was reached without the consumer audit — the
write-only finding is new evidence. The synthesis both documents support: nothing here
argues for *deleting* history — the question is hot-memory/save-weight retention versus
cold-archival. Cold storage exists and already archives basho substrate; extending it to
aged durable events bounds hot mass while deleting nothing and losing no soul. The
retention horizon remains a product decision (folk-memory depth), but it is now
correctly informed: at +5.5k entries/yr accelerating, a 25-year campaign carries
~100k+ durable events in the save file under the status quo. Registered as retention
workstream candidate R1 below.

### New classes the original matrix never evaluated

**R2 — almanacRecord notableBouts: the dominant static mass.** Two-thirds of the entire
world's string mass at year 1. Mechanism, measured per-field: `notableBouts` is 9.2M of
10.3M chars in a sample decomposition; each entry copies the bout's ephemeral PBP
`narrativeLines` (~1,200 chars) into the permanent record, and the notability gate
passes nearly every bout (`excitementScore > 30` is the loose leg — the heaviest sample
rikishi carried 40 entries after ~2.5 bashos ≈ every bout fought). Caps (50 bouts/100
highlights) bound per-rikishi mass at ~60k chars, so the ACTIVE roster plateaus near
~39M chars and retirement summarization drops the field entirely — verified in
`buildRetiredRikishiSummary`. This is not a growth driver; it is a structural-mass
driver sitting in every save file. The levers (gate tightening, per-bout line caps,
cap reduction) are gameplay-texture decisions, not pure retention policy — registered,
not prescribed.

**R3 — basho ledger hot window miscalibrated.** `HISTORY_MAX_ENTRIES = 500` binds at
year 83 — decorative at any real horizon. Each ledger entry is heavy (~100k chars):
`keyBouts` embed full BoutResult objects including PBP. Cold storage already archives
the basho substrate at basho time (`archiveBanzuke`), so the hot window's deep tail
duplicates archived content. Consumer audit: nearly all readers take `ledger[len-1]` or
`slice(-6)`; the one genuine deep-read is `hofProjection`'s yusho list scan — data that
could be denormalized into the HoF state at induction time. Registered as workstream
candidate with the denormalization prerequisite noted.

**R4 — MatchResultLog per-rikishi history: bounded, deprioritized.** Hard-capped at a
500-entry rolling window per rikishi (`RIKISHI_BOUT_HISTORY_MAX` ≈ 5.5 years of bouts —
corrected here; the revisit initially misread it as uncapped) and dropped entirely at
retirement summarization; consumers read aggregates already denormalized in `h2h` or
the last-5 meetings window. Linear growth during the measurement window is the
young-roster fill-in, not a true unbounded channel.

**R5 — oyakata.memory planHistory/decisionHistory: minor unbounded, foreign-lane.**
+200k chars/yr; observations are capped at 10 but plan/decision history arrays are not.
Flagged to the cognition lane — their call, their semantics.

**R6 — allocation churn is the hidden second driver.** `ImpactResolver` copies the
entire events log (`[...result.narrative.events.log]`) for every event-appending batch
— at year 4 that is a 27k-entry array copy per logging impact, multiple impacts per
week. Combined with JSC conservative pinning, this churn plausibly explains the heap
growth not attributable to world-graph mass growth (world +12M chars/yr vs heap
+93 MiB/yr). The EventsState type's own comment already flags the aging-drift cost
class. Cross-registered to the perf lane — it is a tick-cost finding as much as a
memory finding.

### Where this leaves the policy

The original three-verdict matrix was directionally right but evidentially incomplete:
it evaluated the classes it could see and missed the ones that matter. The measured
hierarchy of retention concern is now, in order: (1) write-only durable events tail,
(2) ledger hot-window miscalibration, (3) notableBouts structural mass (product
decision), everything else noise. R1/R2/R3 are registered in the backlog as a single
retention-policy workstream with the measured evidence inline; the pruning shipped in
this document stands confirmed as the correct template — consumer-proven, substrate-
preserving, exact.

## Post-fix measurement confirmation (2026-12-28, probe at 70d32a9cf)

The R1/R3 fixes were verified in-vivo with the same decomposition probe and seed,
run in a clean worktree at `70d32a9cf` (R1 + R3 both landed) for 5.8 faithful years
against the pre-fix 4-year baseline. Cross-run caveat: foreign engine commits between
the runs diverge same-seed worlds — durable-event production in the after-run is
~8% higher (foreign-lane texture), so absolute cross-run mass comparisons are
confounded; the structural verdicts rest on envelope shapes, which texture cannot fake.

### R3 ledger hot window — CONFIRMED working as designed

The trim fires mechanically at every year boundary. Evidence is the sawtooth the
pre-fix run never shows: post-trim minimums at wk169/221/273 (1.38M / 1.51M / 1.58M
chars), intra-year peaks at wk208/260/299 (2.07M / 1.89M / 2.00M). The peak-to-trough
object-count ratio 1.47 matches the theoretical 18/12 exactly (12-entry window plus
6 intra-year appends before the next trim). Secular comparison: pre-fix grew
monotonically +0.64M chars/yr with no sawtooth; post-fix peaks are flat year-over-year
(2.07M → 1.89M). Counterfactual divergence at year 5 is ~1M chars (pre-extrapolated
~2.9M vs actual 1.89M) and widens linearly forever. One honest nuance: post-trim
minimums drift +0.07–0.13M chars/yr — per-entry keyBouts composition texture as the
world matures, not count growth (object counts prove 12-entry floors). The oscillation
envelope itself is inherent to year-boundary trimming: 12-entry floor, up to 18
entries pre-trim.

### R1 durable-events aging — CONFIRMED firing in-vivo

The first aging pass is directly visible: durable hot-log count went 24,668 (wk260) →
22,399 (wk273) — net −2,269 in a quarter whose production is +1.2–1.5k, implying a
~3.6k-event 2026 cohort archived in one pass. Growth then resumes at production pace
until the next boundary. The hot log is now bounded at ~4 calendar years of production
rather than growing linearly forever.

**Ordering finding (reported to the foreign lane, their call):** effective retention
is 4 calendar years, not the nominal `DURABLE_EVENT_HOT_HORIZON_YEARS = 3`. The year
increment in `phase06_yearly_boundary` is a *queued* write (`builder.updateWorldField`),
so `ageDurableEvents` reads the pre-increment year; at the pass ending year Y the
cutoff is Y−3 evaluated against a year still valued Y−1's successor, and events from
Y−3 survive. Structurally harmless — it shifts the steady-state envelope by one
cohort — but the constant's documented intent and the effective semantics differ by
one year. Separately: the first pass in a fresh campaign cannot fire before the
boundary crossing into year 6 of play, so saves younger than ~5 years see no aging
at all — inherent to any multi-year horizon, worth knowing for support reasoning.

### Heap and string mass — deceleration visible, attribution honestly mixed

Post-fix steady state shows heap-string count plateauing across the post-aging rows
(6.37M peak → 5.84M flat across wk273–286) and heap growth decelerating hard
(+95 MiB in year 4 → +19 MiB in year 5). Attribution caveat: the same deceleration
shape appears pre-fix (the almanac caps saturate — the largest single mass class is
structurally self-limiting), so heap-level deceleration cannot be cleanly credited
to the fixes from this measurement. The clean fix-attributable evidence is the two
envelope shapes above. Cross-run heap comparison is additionally texture-confounded
(foreign lanes produce ~8% more events), yet the after-run still ends year 5 at
465–522 MiB against a pre-fix year-5 extrapolation of ~520–530 MiB while carrying
that extra event mass.

### Anomaly resolved (2026-12-28, same day): the +21M was a measurement artifact, not mass

The wk299 single-quarter jump (+21M walker chars) was segment-resolved the same day
and is **fully explained as transient live-basho state**, not retention of any kind.
`competition.basho` holds 15–18.6M chars while a tournament is active — per completed
bout roughly 5.5k chars of structured `log` plus 7.3k chars of `pbpLines`, times
~1,250+ completed bouts by day 8 — and zero outside it. Across all 24 quarterly rows
the segment oscillates 0 ↔ 15–18.6M in exact lockstep with the basho calendar (5 rows
mid-basho, 19 empty); wk299 simply landed inside the tournament. The initial
mass-retirement-cohort hypothesis was wrong. Crucially, this mass is the *accepted
cost* the D4 closure priced and affirmed (2026-12-23, user decision: exact historical
prose is part of the game's soul — frozen text ~4–5KB/bout vs ~22KB/bout for bit-exact
input capture) — visible here in transient form before the basho-conclusion cascade
copies keyBouts into the (now-windowed) ledger and drops the rest. It is not a
retention channel, not a leak, and not fixable without re-litigating a decided
product call; the retirement-cohort texture hypothesis is dead.

**Instrumentation fix shipped with this correction** so the artifact cannot recur:
probe rows now carry `cyclePhase`/`bashoDay` annotations, and
`scripts/measure/analyze-d27-postfix.py` warns when a compared row is mid-basho and
reports persistent walker chars excluding the transient segment. Future retention
measurement must attribute growth only to rows in matching basho-cycle states (or
subtract `competition.basho` before comparing).

### Instrumentation notes for future runs

- Multi-year horizons bind late by design: R1's first pass fires at the boundary
  crossing into sim-year 6. A retention probe meaningfully testing aging must run
  ≥5.5 years — the initially-planned 4-year window missed the first pass entirely
  (caught before analysis, rerun at 5.8).
- `scripts/measure/analyze-d27-postfix.py` aligns before/after rows by simWeek;
  run artifacts live in `scratch/measure/d22/` (pre: `retention-decomp.jsonl`,
  post: `postfix-decomp.jsonl`).
