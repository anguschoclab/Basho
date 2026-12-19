# Deferred sumo backlog — consolidated from completed session plans

Canonical companion register to `docs/plans/megaplan.md` §3 and
`docs/audit/bug-registry-v22.md`. This file is for deliberately deferred or
newly discovered work that is **not** part of the live bug-fix queue.

Last session-plan sweep: **2026-12-05**. Eight project-related plans in
`~/.devin/plans/` were reviewed against the current codebase. Completion was
checked, as applicable, against plan closeout notes, commit ancestry, current
source/artifacts, and targeted regression runs; unfinished work is consolidated
below. Horse-racing/stable-lords plans in the same directory belong to a
different repo and were intentionally ignored.

## Open deferred items

### D4 — Engine worker bundle weight reduction ⏸ OPEN (cap re-baselined as interim)

`engine.worker` is a fully self-contained bundling of the static engine. It
measured **1,182,403 bytes** against the former **1,000,000-byte** budget on
2026-12-03; the cap was re-baselined to 1.25MB with the real reduction
explicitly deferred. A current local production artifact is still about
**1.1MB**, so the interim cap is not a solution.

Candidate levers: dead-weight audit inside statically inlined subsystems
(npc/tick/generation), slimmer serialization of hot type unions, lazy-loading
simulation phases where determinism permits, and reviewing whether the worker
genuinely needs every narrative/press system statically linked. Any reduction
must preserve byte-level determinism and re-measure with `bench-pipelines`
plus the `bundleBudget` gate.

### D6 — Culture/runtime merge-resolve overhead 🔶 OPEN / actively investigated

Cultural-overhead reduction landed substantial first-pass slices
(`03f5604ec`, `1f893cd36`, `44e23fdd4`), but the strict low-single-digit
overhead aspiration remains unmet.

Measured state and attribution:

- Older paired measurement after the first reduction: steady offseason week
  **8.6% at p50 / 8.9% median-paired**, autosim basho **4.3% / 3.4%**.
- The last end-to-end audit artifact (`docs/audit/culture-overhead.json`,
  2026-12-04) measured **19.2% at p50 / 13.3% median-paired** over 20 paired
  runs, but it predates `44e23fdd4`; do not treat it as current.
- `44e23fdd4` then fixed the observance-subject cache keying and reduced
  `phase01_culture_date` weekly cost in the steady-offseason fixture from
  **5.3ms to 2.35ms**. No refreshed end-to-end culture-overhead artifact has
  been recorded after that fix — re-measure before deciding the next slice.
- Pre-`44e23fdd4` attribution found direct cultural compute small (about
  2.5–3.5ms/week) and roughly half the measured cultural cost in merge/resolve
  amplification of many small writes. Resolver cost is engine-wide: about 19%
  of a weekly tick, with training compute and NPC AI still dominating absolute
  runtime. The remaining leverage is therefore structural write-volume /
  merge-resolve cost, not more culture-function micro-optimization.
- Birthday breakpoint redesign is explicitly deprioritized: dense birthdays
  make batches effectively daily, but instrumentation showed the scan itself
  is not the residual cost driver.

Work remaining: first refresh `docs/audit/culture-overhead.json` against
current HEAD. Then finish the update-volume/no-op attribution harnesses,
measure exact patch entry/write volume per weekly tick, and decide whether an
engine-wide resolver/write-volume project is justified. Re-run year-horizon
determinism and the broader perf gate after any structural slice.

### D7 — Worldgen kyodai ❄ OPEN realism gap (deferred)

Sibling pairs currently mint only through intake/materialization
(`TalentPoolMaterialization` → `mintFamilyBonds`). The initial worldgen roster
path (`RosterFactory` / genesis population) does not create pre-existing
brother pairs, even though established kyodai are a real sumo texture.

First decide the design target (how many genesis pairs, ages/divisions,
same-heya prohibition at intake versus established-career exceptions), then
implement through the canonical family-network path so shared birthplace,
shared parents, blood-type inheritance, and observer-safe identity surfaces
remain consistent.

### D8 — Family-life simulation depth ❄ FUTURE EXPANSION

The uranai/family release intentionally stopped at persistent family entities
and social/cultural texture. It is not a full family-life simulation:
marriage, births, deaths, aging-independent arcs, and long-term household
story simulation remain future expansion.

There is already limited marriage/event-chain texture, but no systemic life
simulation. If picked up, design it as its own workstream with contract tests
first; do not bolt it onto the uranai release criteria.

### D9 — Seasonal/shrine coverage breadth ❄ OPTIONAL EXPANSION

Launch coverage exists (`seasonalObservances`, annual observances, stable
rituals, ema/omamori/hamaya/goma/ofuda texture), but regional tradition
breadth is intentionally bounded rather than exhaustive. More regional and
local customs are optional content expansion. Fictional stable customs must
remain clearly fictional and template/context-key validated.

### D10 — Attendance deep-collapse tail tuning 🔻 LOW-PRIORITY CALIBRATION

The attendance model is implemented and its healthy-era calibration targets
were met in the v6 measurement: plausible sell-through, sellouts common but
not guaranteed, full houses more common than sellouts, Kyushu softer, annual
gate near the real ¥6B scale, and no runaway interest ratchet.

Residual approximation: deep-collapse scenarios land around 60–65% demand
rather than the 2011-crisis-scale roughly 48% tail noted during calibration.
This is directionally correct and bounded, so it was not release-blocking.
Future work is scenario-seeded crisis-tail harness tuning only; do not disturb
the healthy-era calibration without paired measurements.

### D11 — Codebase messiness audit 🧭 RESEARCH/AUDIT DELIVERABLE

The project-specific "Codebase Messiness Audit" plan has no persisted report
or other evidence in the repo that it was executed. The open deliverable is a
calibrated, evidence-grounded answer to "how messy is this project?":

1. Measure scale/file-shape distribution.
2. Measure exact and structural duplication, separating meaningful duplication
   from UI boilerplate.
3. Audit semantic divergence using
   `docs/audit/architecture/duplicate-divergence-ledger.md` as a starting
   point, but re-verify every verdict.
4. Review architecture drift, dead/orphaned surfaces, surfacing/parity audit
   artifacts, god modules, and layering breadth.
5. Measure verification health and warning signals (`ts-ignore`, `any`,
   eslint disables, TODO/FIXME/HACK, direct `Math.random`).
6. Deliver a prioritized cleanup-leverage report with file/line evidence.
   Decide then whether it belongs in `docs/audit/` or only as a session
   report.

### D12 — Rivalry-pairs copy-on-write scaling + diagnostic memory attribution 🔶 OPEN / measured

Commit 13 (2026-12-19) profiled the 25-yr diagnostic cost. Verified
attribution and the residual structural item:

- **CPU attribution (V8 `--cpu-prof`, 2-year diagnostic window)**: the
  per-bout rivalry hook `onBoutResolved` dominated at **48% of all samples**
  — not the physics, not the tick machinery. The cost was two full
  shallow-copies of the rivalry pair dictionary per bout (`{ ...state.pairs }`
  at both the stakes-side and applier-side call sites), and the dictionary
  grows without bound: **7,516–7,717 entries after a single simulated year**
  (~25k bouts/year × 2 copies × thousands of keys — quadratic-in-time
  scaling). Secondary: `resolveImpacts` ~6%, bout interviews ~5+2.5%,
  media/streak processing ~3.5%, GC only ~3%.
- **Landed cheap win**: the stakes-side copy was proven dead in every path
  (overwritten wholesale by the applier-side impact in the pipeline;
  discarded entirely by PlayoffResolver; thrown away with exhibition mock
  worlds) and was removed. Verification was byte-level: normalized gameplay
  state hash identical before/after over a 1-year autosim, event stream
  multiset byte-identical (20,704 events), non-spike stream byte-identical
  in order. Measured ~10% wall-clock win at the 1-year autosim horizon
  (34.7s→31.2s mean of 4-5 runs) — the win grows with horizon length because
  the eliminated cost scales with the pair dictionary.
- **Residual structural item (this item)**: the surviving applier-side copy
  is still O(pairs) per bout — at long horizons the diagnostic cost remains
  superlinear. The clean fix is structural: either key-level delta upserts
  applied by the resolver, or batching pair-dict copies per basho-day instead
  of per bout. Naive in-place mutation was considered and rejected: the
  resolver contract treats input-world purity as an invariant (see the
  events.log detach defense in ImpactResolver), and 43 resolveImpacts call
  sites make a mutation-semantics audit its own project.
- **Memory attribution (partial)**: the ~1.1GB RSS figure came from a
  profiler-instrumented contended run and is not a clean measurement.
  Allocation churn from the pair copies is consistent with it but GC self-time
  was only 3%, so retained-state growth is a separate unproven ledger —
  candidates: accumulating history/basho records, h2h matrices, narrative
  caches, rivalry pairs themselves. Measure with `--heap-prof` on an
  uncontended run before optimizing anything.
- Bonus measurement noticed in passing: RIVALRY_HEAT_SPIKE events number
  ~10.9k of ~20.7k total events in a sim year — the threshold-crossing
  definition may be too noisy to be meaningful as a "spike"; worth reviewing
  when the rivalry system next gets attention.

Harness: `scripts/measure/bench-autosim-hash.ts` — before/after timing +
byte-level semantic-equivalence comparison reusable for any future
semantics-preserving perf work.

## Resolved deferred items

### D1 — O8 yokozuna-count terminal drought ✅ RESOLVED 2026-11-29

Deep-drought relief landed: after `YOKOZUNA_VACANCY_DEEP_STREAK`=8 vacant
basho, consecutive 13+ jun-yusho promote without requiring a yusho. Verified
in the v15 25-year diagnostic: the drought lasted exactly one year (2044) and
relief fired by 2045.

### D2 — `StrategicPlanner` includes()-over-Set ✅ RESOLVED 2026-11-29

`hasYushoLeaderInHeya` / `involvedInRivalryCluster` now use a WeakMap-keyed
inverted index over `LeaguePerception`, rebuilt per pass to avoid staleness.

### D5 — U20 cultural-compatibility interaction consumption ✅ RESOLVED 2026-12-04

All four planned interaction contexts are now wired: mentorship, sparring,
degeiko, and weekly staff service. The staff leg closed in `94f15189e`.
Compatibility remains folklore-only, bounded, anti-farmed, pair-scoped rather
than O(N²), and dominated by shared experience. Regression coverage lives in
`tests/unit/engine/uranai/culturalInteractions.test.ts` and
`tests/unit/engine/uranai/staffServiceResponses.test.ts`.

### D3 — Economy/intake long-run balance ✅ RESOLVED 2026-12-19

Resolved as a measurement-driven repair series, each step paired-seed validated
(full detail in `docs/audit/heya-economy-structural-analysis.md`, engagement
reconciliation section):

1. **Income-side starvation** — sekitori overhead reduced to true marginal
   cost plus hopeless-stable floor lift (`37b8e834f`). In-vivo 0-sekitori
   median bleed −152k→−87k/wk, runway ~1.9y→~3.3y, 2-sekitori positive
   crossover preserved.
2. **`succession_no_heir` funnel** — heir-loan engagement extended to
   board-mandated exits + founding-floor saturation (`e0fcfba15`); then the
   root cause — the welfare sanction trap, a zero-exit integrator — repaired
   with mean reversion (`17b529b6a`). Sanction prevalence equilibrates
   ~10–12% with exits at real-world months-cadence.
3. **Foreign-slot bypasses** — verified clean (grandfathered post-merger
   rosters are legal by design); zero violations across the full 25-year
   validation in both pre- and post-repair runs.
4. **Full 25-year paired re-run** (seed sim-25yr-diagnostic-v2,
   pre-engagement `229423c51` vs post-repair HEAD): closures 21 → **9**
   (0.9 → 0.4/yr, real-world band ~0.2–0.3/yr; composition correctly
   balanced succession/financial); league holds 44–46 heyas throughout vs
   contraction to 38 before; endstate insolvency **13 → 0**; population
   stops inflating (699→972 deformed) and converges to a stabilized ~506
   with an essentially real-world-shaped division pyramid; rosterMax decays
   45→25 vs inflating to 82 before; zero engine errors in 25 years.

Residuals documented in the audit doc (not D3 scope): the slight population
undershoot vs in-game target, and late-run NPC wealth accumulation as a soft
watch-item. The kimarite inversion (item 6b) is RESOLVED as of 2026-12-19 —
see the audit doc item-6b entry; the surviving residual is belt-fall-vs-exit
physics balance, a dedicated future pass.

## 2026-12-05 verification-tier sweep (e2e + acceptance)

Full verification sweep across build / perf / e2e smoke / e2e soak. Findings
and dispositions:

- **Smoke tier: 8/8 green** (CI-confirmed). Two genuine defects found and fixed:
  - Degeiko participant chips: the rikishi-identity migration nested profile
    anchors inside picker chips whose entire surface is the selection control —
    the link swallowed the toggle and no degeiko could ever be requested.
    Chips are plain-text control labels now (`cdeded48d`).
  - Interactive bout path raced multi-day worker ticks: `SIMULATE_BOUT` /
    `TICK_MULTIPLE_DAYS` are drop-guarded while `worldSync.workerBusy`, but the
    UI let clicks land mid-tick and silently eat the action (pre-match overlay
    even closed first, stranding the player). All bout/sim controls
    (Begin Bout, Next Bout, Sim All, dashboard Sim Day/Sim All) now disable
    while busy with stable accessible names, and the overlay closes only when
    the mutation actually dispatched (`cc7ff8178`, `b490f6f95`). Same honest-UI
    pattern `confirmEndBasho` already used.
- **Soak tier: 3/3 green** (validated piecewise: full-basho-lifecycle in the
  combined run, jsa-ui-spotcheck + year-of-bashos standalone). The tier had
  silently bit-rotted — nightly cron soaks keep getting cancelled by
  push-triggered smoke runs sharing the same concurrency group, so nothing
  had completed since 2026-12-01. Two spec defects, zero engine defects:
  - jsa-ui-spotcheck probed `world.events.log` — the pre-narrative-migration
    path; events live at `world.narrative.events` (`98c620d05`).
  - year-of-bashos relied on one best-effort Sim All click for the year
    rollover — the exact drop race above, frozen forever when it missed. Now
    drives the boundary basho with the proven helpers; banzuke-index count
    relaxed to at-least semantics (`037e6ecf7`).
- **Perf tier**: parallel-contamination flake + perf-gate self-heal CI breakage
  fixed (`71c5e1ab9`).
- **Residual verification gap**: the slow gate suite (`bun run test:slow`) was
  not re-run at final HEAD in this sweep — the parallel heya-economy
  workstream's slow-tier acceptance (`7dea12b2e`) covers the engine side, and
  this sweep's changes are UI/e2e-spec-only, but a clean full slow run at the
  final tree is still owed. NOTE: the fast suite currently cannot go fully
  green in the working tree until the parallel agent's uncommitted
  `baseline-orphans.json` / `orphan-tracker.csv` regeneration is finished
  (catalog regen + classification updates) — verified by swap test that all
  nine audit tests pass against the committed baseline, so committed code is
  clean; the failure is purely working-tree drift from that workstream.

## 2026-12-05 session-plan sweep disposition

Project-related plans reviewed and accounted for:

| Plan | Scope | Disposition |
| --- | --- | --- |
| `plan-490432d050478e45` | Universal birthdays / uranai / family / culture performance | Release and validation criteria complete; remaining work moved to D3/D4/D6/D7/D8/D9 |
| `plan-1b2c200b55a547a0` | Codebase messiness audit | No persisted completion evidence; moved to D11 |
| `plan-fc0c81971faa731b` | Real tournament attendance model | Implemented and verified; only D10 low-priority crisis-tail calibration remains |
| `plan-9685e4d45e63371e` | V22 UI honesty, persistence, matchmaking expiry | Complete; key commit `5fb59f595` is an ancestor of HEAD and targeted pins pass |
| `plan-bc885a733445380b` | V22 top-8 P0/P1 fixes | Complete; all cited commits are ancestors of HEAD and targeted pins pass |
| `plan-a254a8aaf17cdd57` | `player-npc-parity` + `system-surfacing` skills | Complete; both skills exist, audit reports now exist, inventory/stale-docs gates pass |
| `plan-29fc7f447acd8d30` | `more-better`, scanner coverage, skill/agent consolidation | Accounted for as superseded/complete in evolved form: exact scanner commits are absent, but current `staleDocs` + `skillsAgentsInventory` gates cover `.claude/` references and inventory drift, and the later skill consolidation landed |
| `plan-a77422292192d782` | V21 bug squash + platform updates | Complete; key commits are ancestors of HEAD and targeted regression pins pass |

Targeted verification run during the sweep:

- Attendance + uranai/staff compatibility + skills/stale-docs: **14 files,
  91 tests passed**.
- V22 regression/UI/persistence pins: **6 files, 44 tests passed**.
- V21 regression/worker/basho-slice pins: **5 files, 55 tests passed**.

Non-project plans left untouched because they belong to the horse-racing /
stable-lords repo, not Basho/sumo:

- `plan-b504b40e575f5e7d` — horse-racing utility/validator tests
- `plan-d5fcd00f8169c397` — horse-racing auction/breeding function splits
- `plan-b8bf81c49e0580a0` — Gallop localStorage security documentation
- `plan-b7cf011ba247ef81` — horse-scan performance batch
- `plan-ea87b14930e7302c` — horse live-race snapshots/TODO tooling

## Earlier verified-complete plans (deleted 2026-11-29)

Historical note: `plan-bc885a733445380b` appears both here and in the
2026-12-05 sweep table. The earlier register used that id for the CA/PA/fog
closeout, while the current session file with the same filename was the later
V22 top-8 plan. Treat the row below as historical provenance only.

| Plan | Scope | Proof |
| --- | --- | --- |
| `plan-0f409956a063a678` | ai-agent skill | `.claude/skills/ai-agent/SKILL.md` exists, all filter groups present |
| `plan-186934b8af413bf1` | W AA day-15 + digests (AA1–AA18) | commits `a0faa28c`…`88239a8f`, close-out `704ba9f4`, archived `docs/plans/archive/plan-day15-kyushu.md` |
| `plan-448f19ed8715dc61` | perf hot-path + autosave | W1–W6 verified in code (`pipelineRunner` reference-restore, `boutContention` WeakMap, `appendDeduped` early exit, autosave debounce+cap); W7 investigated/dropped; S5 bench added |
| `plan-923d49642776b343` | perf-audit batch A/B/C | commits `160d4594`/`ac23fb1f`/`27dcccf0`/`a19777e0`; gates + determinism PASS |
| `plan-98f60ded93588d09` | dedup W S–W Z | commits `098a86a5`/`084648bd`/`3be5a09d` + final passes + juryo rivalry-heat follow-up |
| `plan-bc885a733445380b` | stable-count + CA/PA + fog | commits `e4ad80ea`…`a154e459`; all workstreams + deferred items shipped |
| `plan-c1580c0063ce7c9c` | JSA realism WS-1–17 | commits `ffd83ecf`…`5de65d19`; calibration + quotas + ichimon map landed |
| `plan-e4eba621fb81cfe4` | megaplan verify + push | commits `b662742c`/`6c783fb7`; `audit/v10-stash-recovery` on origin |
| `plan-f3b8eea2c0ba2fa5` | day-13/14 Z plan doc | `docs/plans/archive/plan-day13-14-kyushu.md`; impl shipped `b590b051` |

## Notes for the next session

- Stable-lords/arena plans (MEGAPLAN V25–V31, horses, warriors, tourney
  classes, secret-scan fix, backlog audit) remain outside this repo.
- `docs/plans/megaplan.md` §3 is the long-lived deferred register; keep this
  file and that section consistent when items are opened or closed.
- Live bug work belongs in `docs/audit/bug-registry-v22.md`, not here.
