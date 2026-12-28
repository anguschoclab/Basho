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
(grep-verified); the full-suite failure set is entirely foreign in-flight lanes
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
