# Fix event narrative, dead standings chart, dashboard feed world-source, and career-start objectives (validated, test-first)

Fix four player-facing defects — generic event fallback text plus the event firehose (central presentation policy, importance discipline, training telemetry migrated out of the event log), the permanently dead Standings Evolution chart (migrate to the flat matches array), the dead dashboard EventFeed (read state.world, route NewsWidget), and missing first-year objectives — with all validation verdicts integrated and a strict test-first schedule: every test is written before any implementation begins.

## Implementation status — verified 2026-12-20

**Verdict: implemented in substance.** All five workstreams are present at HEAD and reachable in the player-facing vertical slice. The main implementation landed in `6a7a3c542` (2026-12-06, "Narrate the event firehose, kill training telemetry, revive dead dashboard surfaces"); residual bare-type presentation coverage landed in `5f40a30b3` (2026-12-18). This is not a literal closeout of every edge-case and bookkeeping sentence in the plan — see "Residual caveats" below.

| Workstream | Status | Evidence |
| --- | --- | --- |
| WS1 — event presentation + importance discipline | **Implemented, with edge caveats** | Central policy exists in `src/engine/events/eventPresentation.ts`; `ImpactResolver.ts:318-332` wires `presentEvent` and `defaultImportanceFor` into the fallback chain. Current 42-day probe: 7,409 events, **0 bare-type titles**, 0 type-derived summaries, non-uniform importance distribution. |
| WS2 — training telemetry channel | **Implemented** | `TrainingService.ts:122-139` writes player-heya records to `world.training.weeklyStatDeltas`; `digestProjections.ts:309-331` reads that channel; `TRAINING_STAT_DELTA` is removed from the engine event union; codec support exists in `segments.ts`/`save.ts`. Three-basho probe: 29 records before serialize, 29 after roundtrip, JSON-identical. |
| WS3 — standings evolution from `matches` | **Implemented** | `computeStandingsEvolution.ts:30-61` derives cumulative wins from flat `matches`, filters unresolved/maezumo bouts, and has no legacy `results` fallback. Manual smoke on day 6 rendered 8 line curves; the "available after Day 2" empty copy was absent. |
| WS4 — feed world-source + NewsWidget routing | **Implemented** | `EventFeed.tsx:94-115` reads `useGame().state.world`; `MobileEventLog.tsx:23-29` uses the same source for the unread badge; `DashboardColumns.tsx:141-151` routes `NewsWidget`. Manual smoke showed the factual `Isegahama — ruling` event in both News & Events and Event Feed. |
| WS5 — career-start objectives | **Implemented** | `lifecycle.ts:54-60` applies `issueYearlyObjectives` inside the worker `START_WORLD` path after oyakata config. Manual smoke on a fresh week-1 dashboard showed "Reach 6 sekitori (currently 5)" and "Grow stable funds to ¥44.0M". |

### Verification rerun on 2026-12-20

- `bun run type-check`: exit 0.
- `bun run build`: exit 0.
- Targeted plan tests: 7 files, **129/129 passed** (`eventPresentation`, `trainingStatDelta`, `digestProjections`, `BashoStandingsEvolution`, `EventFeed`, `MobileEventLog`, `startWorldObjectives`).
- Full fast suite: **12,220 passed / 24 failed / 1 skipped**. The 24 failures are confined to six bout-physics test files and match the intentional D13 strict-test-first RED batch in `b82cbc635`; none are in plan-scope files. Treat as unrelated in-flight bout work, not as a regression caused by this plan.
- `scripts/measure/probe-event-presentation.ts --days 42`: 7,409 events; 0 bare-type titles; 0 type-derived summaries.
- `scripts/measure/measure-events.ts` over 3 basho: no `TRAINING_STAT_DELTA` histogram entry. Raw total is 14,579 events, higher than the original 11,744 baseline; see caveat 3.
- `scripts/measure/probe-save-roundtrip.ts`: all checks passed. A separate populated-state probe confirmed `weeklyStatDeltas` survives serialization with identical field JSON.
- Manual dev-server smoke passed for the three player-facing checks above (objectives week 1, narrated dashboard feed, standings chart lines on day 6).

### Residual caveats — real, but bounded

1. **Unknown future lifecycle statuses still fall through to bare generic text.** Empirical production-path probe with `status: "some_future_status"` and only `rikishiId` produced `title: "Lifecycle Event"`, `summary: "Lifecycle Event."`. The planned entity-aware generic fallback is therefore not fully implemented. No current production offender was measured (0 bare titles over 42 days), so this is a latent future-proofing gap rather than the original live firehose.
2. **Severity-scaled injury/illness importance is not implemented literally.** `defaultImportanceFor` groups injury/illness statuses in `ROUTINE`; NPC injuries/illnesses are `minor` regardless of severity, while player-heya ones are `notable`. The plan text asked for "notable or worse by severity".
3. **The original "total volume down substantially" expectation did not survive measurement.** `TRAINING_STAT_DELTA` is gone, but total event volume is not lower: `5f40a30b3` explains that factual distinct titles defeated the old dedupe collapse (identical bare titles had been silently merging distinct events), and later systems added volume. The correct modern success criteria are zero training telemetry in the event log, zero bare-type titles, and a discriminating importance filter — all currently measured.
4. **`docs/plans/megaplan.md` still has no shipped-workstream row for this plan** as of this verification. That bookkeeping item remains open.
5. The current full suite is red only because the repo intentionally carries the D13 bout-physics RED contract matrix. This plan's targeted suite is green, and typecheck/build are green.

## Validation summary (all verdicts verified against the codebase)

| # | Draft claim | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | ImpactResolver falls back to `humanizeEventType` for title/summary | **APPROVED** | `ImpactResolver.ts` ~L295-310: `title: data.title \|\| humanizeEventType(eventDef.type)`, `summary: data.summary \|\| summarizeEventData(...)` |
| 2 | `eventDef.importance \|\| "notable"` defeats feed filtering | **APPROVED — stronger than drafted** | `logEngineEvent`'s own default is already `"minor"` (`events.ts:154`), so the resolver override is the *sole* source of notable-inflation. Flipping it aligns with the canonical default, it does not fight it |
| 3 | Digest is importance-agnostic, so minor-demoting hides nothing | **APPROVED** | `selectRecentEvents` (`core/selectors.ts:124`) uses `queryEvents(world, { limit: 120 })` — no importance filter |
| 4 | Producers carry enough data for factual narratives | **APPROVED with caveat** | injury events carry `shikona/reason/score`; requests carry `requestType` but as machine keys (`request_rest`, `seek_transfer`) — policy needs a requestType→label map; kensho carries only `{kensho, envelopes}` — `enrichEventContext` resolution of `rikishiId→shikona` is load-bearing, not optional |
| 5 | STRATEGY_SHIFT volume is importance-driven | **PARTLY DISPROVED** | `npc_ai/events.ts` already sets explicit importance (notable for punishing/conservative, minor otherwise). Its feed noise is purely missing narrative (`{intensity, reasoning}` only), not importance inflation. Importance discipline primarily affects LIFECYCLE_EVENT/AWARD_CONFERRED |
| 6 | Flat `matches` array carries per-day results | **APPROVED** | `simulateBoutsForDay` writes results by index into the mutable matches copy (`phase01_basho_bouts.ts:160`); engine readers everywhere use `m.result?.` / `m.day` on the flat array (`MediaBoutService`, `conditionalSansho`, `BashoHistory`) |
| 7 | `workerWorld` is a sync artifact, null in interactive play | **APPROVED** | `gameStore.ts:183` sets it only on `WORLD_UPDATED`; interactive main-thread mutations sync back via `LOAD_WORLD`→`WORLD_SYNCED` — no `WORLD_UPDATED` is ever emitted |
| 8 | MobileEventLog reads workerWorld | **APPROVED — path corrected** | file is `src/components/layout/MobileEventLog.tsx` (not `components/mobile/`). It uses workerWorld for BOTH the unread-count badge (L23) and the embedded EventFeed — the badge needs the same fix |
| 9 | START_WORLD worker handler is the only world-gen path | **APPROVED — stronger than drafted** | `useFlowActions.ts:29` comment confirms the main thread never generates worlds ("worker is the single source of truth") |
| 10 | `updateTraining` key-level merge composes safely | **APPROVED** | `impactMerge.ts:85-87` shallow-spreads keys; `impactMergeSemantics.test.ts` pins disjoint-key composition |
| 11 | TRAINING_STAT_DELTA consumer census | **APPROVED — complete list** | `weeklyTraining.ts` (producer), `worker/digestProjections.ts` (consumer), `types/events.ts` (union), tests: `digestProjections.test.ts`, `trainingStatDelta.test.ts`, `events.test.ts` (noise-type at L415-422), `narrativeEventMap.test.ts` (union list). No scripts, no components, no other presenters |
| 12 | ObjectivesService safe in worker command context | **APPROVED** | imports only core modules, no cycle; `isCareerMode` is `careerMode !== "sandbox"` so **ironman also gets objectives** (correct — ironman plays career rules) |
| 13 | shell-contract pins EventFeed on pages | **APPROVED — constraint** | Dashboard/GlobalCup/MediaPage must keep containing the string `EventFeed` (`shell-contract.test.ts:139-154`) — plan complies |
| 14 | Legacy `results[][]` fallback needed in standings migration | **DISPROVED under zero-compat mandate** | `results` has *never* been written by any code path, so no save can contain it. Drop the fallback entirely; matches-only derivation. (The dead `results`/`schedule` fields on BashoState remain out of scope) |
| 15 | TRAINING_STAT_DELTA must stay in the type union for old saves | **DISPROVED under zero-compat mandate** | and even without it: `engineEventCodec` validates `type: str` (plain string, no enum), so old saves load regardless. **Remove it from the union entirely** — the event log becomes narrative-only by construction |

## Strict test-first schedule

**Phase A — write/update ALL tests first (red). No production code is touched in Phase A.** Tests will fail — some at import time (missing types/exports), some at assertion time. That is the intended red state. Vitest/esbuild does not typecheck, so missing types fail as runtime import errors, which is fine.

**Phase B — implement per workstream**, smallest-risk first, flipping each test group green as its lands: WS5 → WS4 → WS3 → WS2 → WS1.

**Phase C — verification gates** (full suite, measurement diff, smoke).

Rationale for implementation order: WS5/WS4/WS3 are small and independent; WS2 before WS1 because WS1's importance/volume measurements are cleaner once telemetry is out of the log.

---

## Phase A — Test construction (before ANY implementation)

### A1. WS5 tests — objectives at career start

- **Extend `tests/unit/engine/worker/worker.sot.test.ts`** (or new `tests/unit/engine/worker/startWorldObjectives.test.ts` following the existing worker-command test pattern): START_WORLD with a career-mode oyakataConfig yields `world.history.objectivesState.active` non-empty, containing a `sekitori_count` objective with `issuedYear === world.year`, `deadlineYear === world.year + 2`.
- Same path with `careerMode: "sandbox"` → active objectives empty.
- Same with no oyakataConfig (undefined careerMode) → objectives issued (undefined behaves as career).
- Idempotency: apply `issueYearlyObjectives` again on the same world → no duplicates.
- **Extend `tests/unit/engine/objectives/objectivesService.test.ts`** if not already covered: ironman mode issues objectives.

### A2. WS4 tests — feed world-source

- **Rewrite `tests/unit/components/EventFeed.test.tsx`**: mock `@/state/game/useGame` instead of `useGameStore`; all existing filter/importance/sort assertions re-pointed at `state.world`.
- **New regression test** in that file: `workerWorld` null + `state.world` populated with events → events render (the exact live defect). Inverse: both populated → state.world wins.
- **New/extended test for `MobileEventLog`** (`tests/unit/components/layout/` — check for existing file first): unread badge counts events from state.world when workerWorld is null.
- Verify `NewsWidget.test.tsx` still passes unmodified (it already reads state.world — no change expected; if it mocks workerWorld, fix the mock).

### A3. WS3 tests — standings from matches

- **Rewrite `tests/unit/components/BashoStandingsEvolution.test.tsx`** to the matches shape: `MatchSchedule[]` entries with `day`, `eastRikishiId`/`westRikishiId`, `result` populated. Cases:
  - cumulative wins per day match manual computation (mirror of existing assertions, ported),
  - matches with `result: undefined` (future/unresolved days) contribute nothing,
  - `isMaezumoBout: true` matches contribute nothing even when resolved,
  - no matches / no resolved matches → empty (`{ data: [], topIds: [] }`),
  - maxLines trimming preserved,
  - cross-division callup win counts for the winner regardless of division.
- Component-level test (same file or new): with matches populated and `day >= 2`, the empty-state copy "available after Day 2" is NOT rendered.

### A4. WS2 tests — telemetry channel

- **Rewrite `tests/unit/engine/training/trainingStatDelta.test.ts`**: after `applyWeeklyTraining` + resolveImpacts on a world with a player heya:
  - no TRAINING_STAT_DELTA events exist in the log,
  - `world.training.weeklyStatDeltas` contains records with `{ year, week, heyaId, rikishiId, shikona, deltas, focus, intensity }`,
  - deltas threshold behavior preserved (|delta| >= 0.05 only),
  - player-heya-only: NPC-heya rikishi produce no records,
  - TRAINING_UPDATE milestone events still emitted as events.
- **New integration test** (same file or `phase01_week_training` test): running the full `phase01_week_training` pipeline (sequenceImpacts through heritage/mentorship/sparring) preserves `weeklyStatDeltas` in the final world — pins the key-level merge composition.
- **Rewrite `tests/unit/presenters/digestProjections.test.ts`** training-report cases: seed `world.training.weeklyStatDeltas` directly instead of events; assert current-week filter, player-only filter, item shape, absence when empty. Update `counts.trainingEvents` expectation (now counts only real training events). Update the "excludes STAT_DELTA from generic training" tests — the exclusion code is deleted; replace with a test that the training section simply contains non-delta events.
- **Update `tests/unit/engine/core/events.test.ts:415-422`**: swap TRAINING_STAT_DELTA noise events to another type (e.g. TRAINING_UPDATE) — the union member is being removed.
- **Update `tests/unit/engine/bard/narrativeEventMap.test.ts`**: remove TRAINING_STAT_DELTA from VALID_EVENT_TYPES list.
- **Save roundtrip**: extend or add a codec/serialization test pinning `weeklyStatDeltas` survive serialize→deserialize (`probe-save-roundtrip` covers it end-to-end; a unit test on `trainingCodec` roundtrip is cheaper — check `tests/unit/engine/persistence` for the existing pattern).

### A5. WS1 tests — presentation policy + importance discipline

- **New `tests/unit/engine/events/eventPresentation.test.ts`**:
  - for each covered LIFECYCLE_EVENT status (~30 — mentor_assigned, sparring_pair_assigned, injury family, illness family, recovery, withdrawn_kyujo, treated, request_granted/denied incl. requestType label map, retirement, hof, wins_milestone, elder_stock_acquired, stable_founded, oyakata_promotion, naturalization, transferred, origin_first, historic_achievement, sansho_ceremony…): given minimal realistic data + a mock world with the entities present, title and summary are non-empty, mention resolved entity names (shikona/heya), and never equal the bare humanized type or contain `[MISSING`,
  - AWARD_CONFERRED kensho: summary mentions envelope count/amount and the winner's shikona resolved from rikishiId,
  - STRATEGY_SHIFT: title/summary use intensity + reasoning,
  - unknown status → entity-aware generic fallback, still never bare `"Lifecycle Event."` when a shikona is resolvable,
  - `defaultImportanceFor`: player-heya lifecycle ≥ notable-equivalent per policy; NPC mentor/sparring → minor; unknown types → minor.
- **New/extended ImpactResolver integration tests** (extend `tests/unit/engine/events/queuedEventNarrative.test.ts` or a sibling):
  - a bare `builder.logEvent("LIFECYCLE_EVENT", "narrative", { status: "mentor_assigned", rikishiId, mentorId, heyaId })` resolves to an event whose title is NOT "Lifecycle Event" and whose summary names mentor and apprentice,
  - importance defaults: unspecified importance on an NPC mentor assignment resolves to `minor`; a player-heya one per policy; explicit producer importance always wins over policy,
  - producer-supplied title/summary always win over policy.
- **Feed-level assertion** (optional but valuable, in EventFeed tests): an NPC routine-noise event does not render in a `minImportance="notable"` feed while a player-notable one does.
- Existing aiSurfacing/npc parity tests must pass unmodified — they read the log importance-agnostically (exception: MANAGEMENT_DECISION sets its own importance — verified). No changes expected; if any failure appears it is a finding, not something to paper over.

### A6. Phase A exit criteria

- All new/updated tests committed as the red baseline; run `bun run test` once and record the failure list — every failure must be traceable to a planned implementation step. Any test failing for an UNPLANNED reason means the plan is wrong; stop and reassess.
- If test files were added/moved: plan for `docs/audit/test-timings.json` regen in Phase C.

---

## Phase B — Implementation (workstream order)

### WS5 — Career-start objectives (smallest, first)

- `src/engine/worker/commands/lifecycle.ts` `generateWorld` adapter: after `applyOyakataCreationConfig` (which sets `settings.careerMode`), apply `world = resolveImpacts(world, [issueYearlyObjectives(world)])`. Add imports `resolveImpacts` (core/ImpactResolver) + `issueYearlyObjectives` (objectives/ObjectivesService) — no cycle risk (validated #12).
- Idempotency (`issuedYear === world.year` skip) prevents double-issue at the first January boundary; sandbox no-ops inside the service; undefined careerMode behaves as career; ironman included.
- Deliberately NOT inside `generateInitialWorld` — keeps test/autosim world-gen untouched.
- **Gate**: A1 tests green.

### WS4 — EventFeed world-source + NewsWidget routing

- `src/components/dashboard/EventFeed.tsx`: replace `useGameStore(s => s.workerWorld)` with `useGame()` → `state.world`. `useGame` throws outside GameProvider — production usage is always inside it (validated); tests mock the hook.
- `src/components/layout/MobileEventLog.tsx` (**corrected path**): fix BOTH the unread-badge source (L23) and (automatically, via WS4-shared component) the embedded feed.
- `src/components/dashboard/DashboardColumns.tsx`: route `NewsWidget` into `DashboardBashoColumn`. EventFeed stays in Dashboard's bottom grid — shell-contract requires the string `EventFeed` in Dashboard.tsx (validated #13).
- No changes needed in MediaPage/GlobalCupSections — they benefit via the shared component.
- **Gate**: A2 tests green; shell-contract + media-surface + world-circuit-surface audit tests pass.

### WS3 — Standings Evolution reads matches

- `src/components/basho/computeStandingsEvolution.ts`: input type replaces `results?: BoutResult[][]` with `matches?: MatchSchedule[]` (**no legacy fallback** — validation #14). Per day d in 1..min(basho.day, 15): iterate flat matches where `m.day === d && m.result != null && !m.isMaezumoBout`, increment cumulative wins for `m.result.winnerRikishiId` when in topIdSet. Top-line selection still from the live `standings` Map — unchanged.
- `src/components/basho/BashoStandingsEvolution.tsx`: prop type updated to matches shape. BashoPage already passes `world.competition.basho` wholesale — no page edit needed.
- Empty-state semantics preserved: no resolved results → "available after Day 2" copy — but now it actually clears once results exist.
- **Gate**: A3 tests green.

### WS2 — Training telemetry leaves the event log

- `src/engine/types/training.ts`: new `WeeklyTrainingDelta` type `{ year, week, heyaId, rikishiId, shikona, focus, intensity, deltas: Record<string, number> }`.
- `src/engine/types/world.ts` `TrainingState`: add `weeklyStatDeltas?: WeeklyTrainingDelta[]` (player-heya only, overwritten weekly, bounded by roster size).
- `src/engine/training/weeklyTraining.ts`: `emitGrowthEvents` stops logging TRAINING_STAT_DELTA; instead computes and returns the delta record (null when below threshold). `processRikishiWeekly` returns it. Milestone TRAINING_UPDATE threshold events stay as events — genuine narrative.
- `src/engine/training/TrainingService.ts` `applyWeeklyTraining`: collect records for `rikishi.heyaId === world.playerHeyaId` only; write `builder.updateTraining({ weeklyStatDeltas })` — full-array overwrite semantics each week (key-level merge validated #10).
- `src/engine/persistence/codec/segments.ts` `trainingCodec` + `src/engine/types/save.ts` `SerializedTrainingState`: add `weeklyStatDeltas: opt(arr(opaque()))`.
- `src/engine/types/events.ts`: **remove TRAINING_STAT_DELTA from the EngineEventType union** (validation #15 — codec validates type as plain string so even old saves can't break; under zero-compat this is the clean end-state).
- `src/engine/worker/digestProjections.ts`: `buildTrainingReportSection` reads `world.training.weeklyStatDeltas` filtered to player heya + current week; delete the dead exclusion at L139; `counts.trainingEvents` now reflects real training events only.
- Determinism: pure data re-routing, no rng.
- **Gate**: A4 tests green; `bun scripts/measure/measure-events.ts`-style run shows zero TRAINING_STAT_DELTA and a large total-volume drop.

### WS1 — Event presentation policy + importance discipline (largest, last)

- **New `src/engine/events/eventPresentation.ts`**:
  - `presentEvent(world, type, data): { title, summary } | null` — switch on type then `data.status`/`data.incident`; uses `enrichEventContext(world, data)` (from `events/domains/context.ts` — import direction core-safe, no cycle since context.ts only depends on types + core/queries) so rikishiId→shikona resolution is guaranteed (load-bearing for kensho, validated #4).
  - Includes a `requestType`→human-label map (`request_rest`→"rest", `seek_transfer`→"a transfer", …) — validated necessity.
  - Coverage: all ~30 enumerated LIFECYCLE_EVENT statuses, AWARD_CONFERRED (kensho/special_prize/sansho_committee/achievement), STRATEGY_SHIFT (intensity+reasoning — validated #5: pure narrative gap).
  - `defaultImportanceFor(world, type, data)`: player-heya lifecycle notable; NPC routine mentor/sparring minor; request outcomes notable; injuries/illness notable or worse by severity; ultimate fallback **minor**.
- `src/engine/core/ImpactResolver.ts`: fallback chain becomes producer title/summary → `data.description` → `presentEvent` → entity-aware generic (never bare type when entities resolve). Importance: `eventDef.importance || defaultImportanceFor(...)` — explicit producer importance always wins (validated: requests/STRATEGY_SHIFT already set theirs).
- Volume mechanics: demoted NPC-routine events are non-durable under the existing `isDurableEvent` trim rule (events.ts:191 — durable = headline or career/basho/milestone/etc categories), so the 10k cap evicts noise first. The digest remains comprehensive because it's importance-agnostic (validated #3).
- **Gate**: A5 tests green; measure-events diff shows no events titled exactly "Lifecycle Event"/"Award Conferred"/"Strategy Shift" for covered statuses.

---

## Phase C — Verification gates

- [x] `bun run type-check` clean — verified exit 0 on 2026-12-20.
- [x] `bun run test` — FULL fast suite executed; plan-scope tests are green (targeted batch 129/129). Current workspace is not globally green only because 24 intentional D13 bout-physics RED pins from `b82cbc635` are in flight; those failures are outside this plan's files.
- [x] `measure-events` comparison captured — `TRAINING_STAT_DELTA` is absent from the histogram and bare-type titles are 0 in the 42-day presentation probe. The "total volume down substantially" prediction was revised by measurement: factual distinct titles no longer dedupe-collapse, and later systems added volume. Current 3-basho baseline: 14,579 total events; original baseline was 11,744 events, TRAINING_STAT_DELTA 3,455, LIFECYCLE_EVENT 1,434.
- [x] `docs/audit/test-timings.json` regenerated — included in implementation commit `6a7a3c542`.
- [x] Save roundtrip probe passes with weeklyStatDeltas populated — stock probe all-pass; separate populated three-basho probe preserved 29/29 records JSON-identically.
- [x] Manual smoke (`bun run dev`) — fresh week-1 dashboard showed objectives; day-6 basho rendered standings lines with no Day-2 empty copy; dashboard News & Events/Event Feed showed narrated factual events rather than "Lifecycle Event" strings.
- [ ] Update `docs/plans/megaplan.md` index entry at the end (it's the living workstream index) — **still open** as of 2026-12-20.
- [x] Do NOT touch the user's uncommitted files: implementation diff did not include `.devin/audit/baseline-orphans.json`, `.devin/audit/orphan-tracker.csv`, `scripts/measure/probe-heya-economy.ts`, or `tests/unit/components/basho/BoutPreMatchOverlay.test.tsx`; the 2026-12-20 verification also left foreign in-flight bout files untouched.

## Risks registered after validation

- **Importance flip is the largest behavioral change** but smaller than originally feared: STRATEGY_SHIFT and rikishi-request events already set explicit importance, so the flip mainly hits LIFECYCLE_EVENT/AWARD_CONFERRED — exactly the types the policy covers. Digest comprehensiveness is unaffected (validated #3). aiSurfacing contract reads the log importance-agnostically except MANAGEMENT_DECISION, which self-assigns.
- **NPC training deltas cease to exist anywhere** (accepted trade — they were write-only telemetry; digest reads only the player heya).
- **Standings chart mixes divisions** — preserved legacy semantics, not a redesign.
- **vmThreads caveats** in all new tests: never stub the `window` global; training state in mocks must be the segmented `world.training.heyaStates` Map shape; use MockFactory, no new local factories (factoryDiscipline meta-gate).
- **Test-first red baseline caveat**: Phase A tests importing not-yet-existing types (`WeeklyTrainingDelta`, `eventPresentation`) fail at import time — expected red; the A6 exit criteria require every red test to map to a planned implementation step.
