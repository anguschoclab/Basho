# D23 resolution — sanction-exit margin: the grievance-incident ratchet

**Status: RESOLVED 2026-12-24.** The sanction entries:exits imbalance registered
as D23 in the slow-suite triage is fixed — not by retuning welfare constants,
but by repairing the feedback loop that made remediation irrelevant. Every
sanction episode that now starts also finishes: multi-seed measurement shows
100% episode completion with durations inside the documented 16–42 week
design envelope.

## Correcting the diagnosis of record

The D23 registration (and the triage audit) framed the residual thinness as
**delta-math calibration** — a razor-edge equilibrium in the welfare
regression geometry. Weekly-resolution anatomy probing **disproved** that
framing before any constant was touched:

- Applied weekly deltas for trapped stables were already **strongly negative
  (−5 to −15/week)** — unopposed, risk would converge from 100 to ≤45 in
  4–8 weeks. The delta math was never the binding constraint.
- Measured risk instead oscillated violently (63↔100) and never converged:
  external writes of **+5 to +25/week** opposed convergence — write paths
  *outside* `calculateWeeklyWelfareDelta` entirely.

### Write attribution (probe-sanction-attribution, 2y, test seed, 4 trapped stables)

| Stable | unrest incidents | scandal rulings | denials | grants | crisis+chain | avg external pressure |
| --- | --- | --- | --- | --- | --- | --- |
| Takadagawa | 102 | 54 | 300 | 3 | 0 | +9.1/wk |
| Kise | 103 | 6 | 308 | 2 | 0 | +8.5/wk |
| Onoe | 60 | 118 | 298 | 5 | 0 | +4.3/wk |
| Tagonoura | 58 | 3 | 130 | 14 | 0 | +17.3/wk |

The grievance-incident loop carried **all** of the trap pressure; crisis and
chain events contributed zero. Deny:grant ratios of 25–100:1 mean the
per-rikishi request cooldown was **saturated** — every rikishi petitioned
every cycle and was denied every time.

## Mechanism decode — why remediation could never work

1. **Stress is a closed denial-loop system.** The only writers of
   `behavior.stress` in the engine were request denials (+10), grants (−10),
   and incident venting (−15). Training, injury, and losing wrote nothing.
2. **`deniedCount` was cumulative-permanent** — no decay path existed.
   Restlessness carried a floor of `denied × 12` and satisfaction a permanent
   `denied × 6` penalty, forever.
3. **The transfer-request loop self-sustained**: restlessness ≥ 55 regenerates
   `seek_transfer` requests every cooldown; archetype resolution almost always
   denies transfers; each denial deepened the ratchet — *independent of
   anything the stable did about training, diet, or injuries*. A stable that
   reformed completely kept eating +4-per-incident welfare spikes for past
   sins.
4. **NPC resolution was behavior-blind**: `resolveNPCRequest` keyed only on
   oyakata personality — a stable under sanction never actually relented, so
   "remediation" had no channel to reach the rikishi.
5. **Scandal had neither floor nor ceiling**: `reportScandal` never capped the
   score (a trapped stable reached **289**; every other writer clamps 0–100),
   decay excluded sanctioned stables from the faster post-basho path, and
   closure proceedings required a single critical-severity incident — so
   cumulative minor-incident spam produced neither exit nor death. The trapped
   population could only accumulate.

## The fix — four levers, no constant retunes

**Lever 1a — agency memory repair** (`RikishiAgencyService.ts`, `requests.ts`,
`types.ts`): `deniedCount` decays one step per weekly evaluation with no fresh
denial (same-week exempt, idempotent within a week via `lastEvaluatedWeek`,
tracked through the new `lastDeniedWeek` field); a granted request actively
heals one remembered denial. Memory now reflects *recent* treatment. The
negative control is carried by the live stress coupling — sustained harsh
training keeps generating real grievances — not by permanent memory.

**Lever 1b — compliance-aware resolution** (`requests.ts`): stables under
watch/investigation/sanction gain escalating effective compassion (+10/+20/+30)
for **rest** requests only — self-preservation softens even hard drivers.
Transfers remain personality-gated; the hardest drivers (compassion+urgency
below threshold) still drive.

**Lever 2 — cumulative-scandal closure** (`governanceReview.ts`,
`types/heya.ts`, `constants/engine/governance.ts`): `scandalReviewStrikes`
increments at each post-basho review with scandalScore ≥ 70 and resets below;
two consecutive strikes trigger board-imposed custody proceedings — the same
azukari path critical incidents use. Sustained disgrace is now terminal;
genuine reform (decay below threshold) still resets.

**Lever 3 — scandal cap consistency** (`ScandalService.ts`): `reportScandal`
clamps to the documented 0–100 maximum, matching the crisis-registry
`clampStat` discipline everywhere else.

Serialization: `lastDeniedWeek` and `scandalReviewStrikes` are persisted in
the entity codecs.

## Test-first evidence chain

Red capture (HEAD engine + new tests): **14 failed / 9 passed** — remediating
archetype stalled at risk 70 after 42 weeks, never reaching the lift
threshold. Green capture post-levers: **23/23 pass** — including harshest
priming variants (stress 96, deniedCount 6). Red/green captures preserved at
`~/d23-evidence/` in session; committed tests are the durable artifact:

- `tests/unit/engine/rikishiAgency/forgiveness.test.ts` — Lever 1a pins
- `tests/unit/engine/rikishiAgency/complianceGrants.test.ts` — Lever 1b pins
- `tests/unit/engine/governance/scandalConsequences.test.ts` — Levers 2+3 pins
- `tests/unit/engine/welfare/sanctionTrajectory.test.ts` — the archetype
  layer: remediating trap population exits within envelope / sustained-
  negligence control never exits / healthy baseline never drifts

## In-vivo verification (probe-sanction-trap, 3 years × 3 seeds)

| Seed | entries | exits | verdict |
| --- | --- | --- | --- |
| succession-sanction-recovery-seed | 1 | 1 | 100% episodes exit |
| d23-verify-seed-beta | 1 | 1 | 100% — Isenoumi episode: **19 weeks in state**, environmental entry, poor stable (runway critical, recQ 24) — the documented remediation arc realized |
| d23-verify-seed-gamma | 0 | 0 | no pathology to measure |

Contrast pre-fix: entries +6–9/2y with 0–1 exits (6–9:1), episodes pinned at
risk 100 for their entire lifetimes (up to 127 weeks), sanctioned-population
risk p50 = 100.

Supporting gates (all green): `successionAndSanctionRecovery` 3/3,
determinism double-run byte-identical, typecheck exit 0, oxlint
clean, full fast suite zero behavioral regressions (12 failures all shadow-
copy artifacts — missing docs/README/baseline files, confirmed artifact-class
in the prior triage), neighborhood sweep 273/273.

## Observations registered as watch items (not defects)

- **Entry frequency is low** (~1 per 3 seed-years). Entries remain driven by
  sustained negligence and environmental pressure — the lifecycle is exercised
  and escapable, which is the design intent — but NPC adaptation now
  self-corrects most stables in the watch band (population 12–17 of 45
  oscillating) before escalation. This is coherent with the documented
  episode-envelope design and arguably realistic; flagged as a watch item in
  case gameplay wants more sanction texture. Deliberately NOT tuned —
  frequency-chasing would risk re-masking mechanism defects.
- **Stress has no passive relief path** — the only sinks are grants and
  incident venting. Post-fix this is load-bearing-but-benign (restlessness,
  not stress, gates escalation starvation), but the stress system remains
  vestigial-incomplete: training load was clearly intended to write it and
  never did. Registered here for whoever picks up the training-system
  workstream — wiring training→stress would make the agency layer materially
  richer but is a large independent design change.
- **Isenoumi episode minRisk sampling**: per-basho probe samples miss sub-45
  dips (the probe's own known limitation) — exit evidence relies on the
  transition counters, which are exact.

## Interaction finding — attrition throughput gate (measured: noise-class, gate green at ship state)

Mid-verification the `attritionThroughput` slow gate measured **6.8%** on
its CI seed against the documented 7% floor — an apparent interaction
regression (pre-lever CI measurement was 8.0%). Multi-seed paired
measurement (`probe-attrition-seeds.ts`) was run to classify it:

| seed | pre-lever | post-lever (pre-bout-sync shadow) | post-lever (final ship state) |
|---|---|---|---|
| attrition-throughput-seed (CI seed) | 7.30% | 6.8% | **7.40% — green** |
| attrition-seed-b2 | 7.04% | 6.40% | 6.97% |
| attrition-seed-c3 | 6.41% | 6.61% | — |

Reading:

- **At ship state the CI seed measures 7.40% — above the floor and above
  the same-seed pre-lever 7.30%.** There is no regression at all in the
  final tree. The mid-stream 6.8% measurement was taken on a shadow whose
  bout-physics content predated foreign commits that landed mid-session;
  cross-seed variance of ±0.5–0.9pt (c3 was sub-floor *pre-lever* at
  6.41%, and moved *up* post-lever) swamps any lever effect, which is
  directionless jitter across seeds (+0.1 testseed, −0.07 b2).
- Mechanism analysis independently supports innocence: the retirement
  system is purely structural (age/injury/rank/performance); the agency
  `retirementPlanned` write is dead — read nowhere — so the satisfaction
  channel cannot mediate retirements; and the agency rng stream is
  label-independent of the lifecycle stream, so rng-stream divergence
  cannot carry the effect either.
- **Residual fragility is real and registered**: the league metabolism
  runs at ~6.5–7.4% against a 7% aspirational floor (the gate's own header
  documents the league at half the real-world rate), so the CI seed sits
  inside cross-seed noise of the floor — any upstream drift can flip it.
  That is a pre-existing lifecycle-calibration gap, registered as backlog
  workstream **D24** with this measurement evidence. The band is
  documented design intent and is deliberately untouched.

