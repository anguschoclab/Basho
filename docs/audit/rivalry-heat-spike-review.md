# Rivalry heat-spike noise — measured review (watch item closeout)

Date: 2026-12-22
Trigger: deferred-backlog watch item — "~10.9k of ~20.7k events in a sim year
are RIVALRY_HEAT_SPIKE, so the threshold-crossing definition may be too noisy
to be meaningful as a 'spike'. Review when the rivalry system next gets
attention." The rivalry system received structural attention under D12
(byte-equivalent delta accumulation), so the review came due.

Harnesses (both survive as reusable measurement tools, measurement-only):

- `scripts/sim/probe-rivalry-spike-noise.ts` — per-year spike census over a
  3-year autosim: volume, threshold composition, first-crossing vs re-fire
  split.
- `scripts/sim/probe-rivalry-heat-distribution.ts` — end-state heat
  distribution across all pairs in a mature world.

## Measured facts

### 1. Volume: spikes dominate the event stream

3-year autosim, seed `rivalry-spike-probe-v1`:

| year | spikes | all events in log | stream share |
|------|--------|-------------------|--------------|
| 2026 | 13,234 | 14,820 | 89.3% |
| 2027 | 13,740 | 15,881 | 86.5% |
| 2028 | 7,812  | 17,826 | 43.8% |

The early-year shares are inflated by a survivorship artifact (see fact 3):
non-durable events roll off the 10k live-log cap while spikes do not, so the
log composition of earlier years progressively overstates spike density.
Even the least-distorted recent window is ~44-53% — consistent with the
watch item's original measurement. The generation rate is ~13k spikes/year.

### 2. Composition: threshold-25 is a census milestone, and the higher tiers are not rare either

2027 (full middle year): t25 = 12,328 (89.7%), t50 = 1,072 (7.8%),
t75 = 340 (2.5%).

- Per-bout heat gain for a sustained pairing is ~12-21+ (base 6 + repeat
  bonus up to 10 + closeness up to 10 + situational bonuses), so any pairing
  that meets 2-3 times crosses 25 structurally. The bottom tier measures
  "these two rikishi have met a few times" — a census fact, not news.
- Even the 50/75 tiers produce ~1,300 events/year combined — far beyond any
  plausible attention budget. Heat gain outpaces decay for active pairings
  (per-meeting +12-21 vs inter-basho decay ~6-8), so sustained pairs climb
  toward the 100 cap and cross every tier as a matter of course.

### 2b. The heat distribution inverts the inflation hypothesis — crossings are transient fluctuations

3-year mature world, seed `rivalry-heat-dist-alt` (12,038 pairs):

| heat band | all pairs | active pairs (met within 52w) |
|-----------|-----------|-------------------------------|
| 0-9   | 62.3% | 48.0% |
| 10-24 | 22.4% | 30.8% |
| 25-39 | 8.5%  | 11.9% |
| 40-49 | 2.5%  | 3.5% |
| 50-59 | 1.7%  | 2.4% |
| 60-74 | 1.3%  | 1.8% |
| 75-89 | 1.2%  | 1.6% |
| 90-100 | 0.0% | 0.0% |

- 81.5% of pairs never pass 2 meetings (Swiss matchmaking rotates opponents);
  decay easily outpaces accumulation for shallow pairings.
- **No pair ever reaches 90+** — the cap-climb hypothesis is disproved; heat
  is not inflationary, it is transient for most pairings.
- The census consequence is worse than inflation would have been: pairs
  cross 25 (or even 50) during a hot basho and then *decay back below*
  within weeks. The crossing event does not even indicate a durable state —
  it measures a transient fluctuation. Of the ~12k first-crossings in year
  1, only 1,834 pairs (15.2%) sit above 25 at any given time.
- Genesis seeds initial rivalries at heat 20-45 (`RIVALRY_INITIAL_HEAT_MIN/
  MAX`) — inside the noise band — manufacturing trivial crossings from the
  first basho.

The genuinely rarefied states are real but rare: 1.2% of pairs above 75.
Crossings into 75 are the closest thing to meaningful signal the scheme
produces (~300/year, under one per day).

### 3. Importance mis-tier captures durability — the log-distortion and save-bloat lever

The bout-path producer (`src/engine/narrative/rivalry/bout.ts`) logs every
spike at `importance: "headline"`. Two independent consequences:

- **Prominence inversion**: the dashboard `EventFeed` styles by importance,
  and headline is the highest visual tier (destructive/red border) — census
  noise renders as the most alarming events in the player-facing feed.
- **Durability capture**: `isDurableEvent` (src/engine/events/events.ts)
  keeps all headline-importance events permanently — they never roll off
  the 10,000-entry live-log cap. Spike events therefore accumulate
  monotonically: measured mean serialized size 409 bytes/event × ~13k/year
  ≈ **5.1 MiB/year of permanent noise accumulation (~127 MiB over a
  25-year sim)**. This is exactly the save-bloat disease the cap was built
  to cure ("serialized world grew ~12MB per basho, which OOMs the
  renderer's save/sync paths"), reintroduced through the durability back
  door. It also progressively crowds real events out of the retained log —
  the survivorship artifact visible in the year-composition table above.

### 4. Re-fire oscillation is real and growing

Re-crossings (same pair re-firing the same threshold after cooling):
8.9% of spikes in year 1 → 18.1% year 2 → 23.6% year 3. Inter-basho decay
(~6-8) roughly matches per-meeting gain for marginal pairings, so pairs
hover around the bottom tier and re-cross it repeatedly — the oscillation
mechanism hypothesized in static analysis, confirmed in steady state.

### 5. Producer incoherence

Three producers emit RIVALRY_HEAT_SPIKE with three different semantics and
importance schemes:

- `narrative/rivalry/bout.ts` — per-bout threshold crossings, headline
  importance. **The only live volume producer** (all measured volume above).
- `events/domains/basho.ts` `rivalryHeatSpike` (EventBus) — tiered
  importance (major if heat > 75, notable otherwise). No production callers
  outside EventBus registration — effectively dead surface.
- `bard/dramaGenerator.ts` — oyakata grudge formation, heat hardcoded to 15
  and no threshold field at all. A semantically different event (grudge
  formation) reusing the spike type.

## Diagnosis

The threshold-crossing definition is noise at every tier, not just the
bottom one, because heat is a monotone-ish accumulation for active pairings:
level is mostly a census of how often two rikishi have met, not a measure of
escalation. Meaningful rivalry news is about *change* — exceptional
single-bout escalation (upsets, kinboshi, title-stakes drama) or arrival at
genuinely rarefied heat — not level-crossing per se.

The importance mis-tier is an independent defect that compounds everything:
it inverts player-facing prominence and captures durability, reintroducing
the save-bloat disease the event-log cap exists to prevent.

## Fix shape (decision)

Two bounded defect repairs landed 2026-12-22, plus a documented redesign
direction:

**FIX-1 — importance re-tier (landed).** The bout-path producer converged
onto the (previously dead) EventBus producer's scheme: `major` when the
crossing reaches heat > 75, `notable` otherwise — never `headline`. This is
measurement-independent defect repair: no distribution shape justifies
census-frequency events at maximum visual prominence, and the durability
capture (5.1 MiB/year of permanent save weight, projected ~127 MiB over a
25-year sim) is eliminated outright — notable/major events roll off the
live-log cap normally. Verified: no simulation logic consumes spike events
or their importance (output-only texture), determinism double-run
byte-identical, narrative/events/bard suites 1,650/1,650.

**FIX-2 — census tier elimination (landed).** `HEAT_SPIKE_THRESHOLDS`
dropped the 25 tier ([25,50,75] → [50,75]). Justified by the distribution
evidence: t25 crossings carry zero durable-state information (transient
fluctuations of shallow pairings) while producing ~90% of volume. Expected
effect: spike volume falls from ~13k/year to the t50+t75 residual of
~1.3k/year — still above attention budget but no longer stream-dominating.
Post-fix volume measurement (same harness, same seed, 3-year autosim):
stream share **71.7% → 2.7%**; 410 surviving spike events vs 34,789
pre-fix. Composition of survivors: t50 340 / t75 69, re-fire rate 0.2%
(was 8.9%→23.6% growing pre-fix) — the surviving events are almost
entirely genuine first-crossings into hot territory. Measurement caveat:
because spikes are no longer headline-durable, they now roll off the 10k
live-log cap like normal noise — the per-year retrospective breakdown only
sees the most recent window (the zero rows for 2026/2027 are a retention
artifact of the fix itself, not zero generation). The clean-window share
(409/11,985 = 3.4%) is the honest like-for-like comparison against the
pre-fix 43.8% recent-window figure — roughly a 13x stream-share reduction,
with the residual being the documented redesign target rather than noise.

**REDESIGN DIRECTION (documented, not implemented).** The residual noise is
structural to threshold-crossing on a transient metric: even t50 crossings
often decay back. The meaningful rivalry-news semantics would be either
(a) sustained presence — heat above a threshold continuously for N weeks,
i.e. a *durable* state transition rather than a fluctuation — or
(b) dramatic single-bout escalation texture (upset/kinboshi/title-stakes in
an established pairing), which is what actually makes sumo rivalry news.
Either is a redesign workstream of its own with contract tests first; the
producer incoherence cleanup (three producers, one dead, one semantically
misusing the type for oyakata grudge formation) belongs to that workstream.

## Verification evidence

- probe-rivalry-spike-noise.ts: 3-year autosim census (numbers above)
- probe-rivalry-heat-distribution.ts: mature-world heat distribution
- serialized-size probe: mean 409 bytes/spike event, 1,668 spikes in a
  single measured basho
- static chain: bout.ts `importance: "headline"` → ImpactBuilder.logEvent
  respects the option → isDurableEvent keeps headline events past the cap
