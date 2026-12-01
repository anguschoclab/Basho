# Bug Registry — v21 Deep-Dive

> Live registry. Fresh P0/P1 sweep of committed code (post-v20 closeout),
> plus re-verification of every deferred item in the v16–v20 registries.
> Excludes the in-flight heir-loans/lineage diff in the working tree.
>
> Severity (v16 convention): **P0** data loss/corruption/player-visible
> breakage · **P1** incorrect simulation semantics · **P2** UI lies/dead
> controls · **P3** debt/latent.
>
> **Supersedes:** `bug-registry-v16/v17/v19/v20.md` — every open item was
> re-verified against current code; survivors carry forward below, resolved
> items are dispositioned in §2. Older registries are frozen history.

## §1 Confirmed — fresh findings (this pass)

Rows are sorted by fix order (severity, then trigger frequency / blast
radius — re-prioritized 2026-11-29). Severity re-assessed against the v16
convention: **V21-03 upgraded P1→P0** — when it fires the session is
bricked (every subsequent command silently drops) and progress since the
last autosave is lost; that is data-loss-adjacent player-visible breakage.
The antecedent (worker crash / null world) is conditional, but the outcome
is unrecoverable in-session. **V21-07** leads the P1s: it fires every
maintenance pass for every save, permanently mis-shapes the talent supply,
and leaves the type-check gate red (meta-risk: a red gate lets the next
regression through unchallenged).

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V21-03 | **P0** | `worker/commands/lifecycle.ts:106-114` + `state/stores/gameStore.ts:144,190-200` | **pendingTick stuck-forever (V20-I1 residual)**: `onerror`/`onmessageerror` half fixed, but `TICK_DAY`/`TICK_MULTIPLE_DAYS`/`GO_ON_HOLIDAY` still silently no-op when `rt.world === null` — main thread already set `pendingTick: true`, nothing clears it → all later commands dropped = session soft-lock. Reachable post-crash (`onerror` clears flag but leaves `worker` non-null → next tick posts to dead worker). Smoking gun: worker posts `READY { worldExists }` (`engine.worker.ts:72`) and the READY case ignores it — the anticipated READY-path reset was never wired. | honor `READY.worldExists` / post `clearsPendingTick` when a tick arrives with `!rt.world` |
| V21-07 | P1 | `types/talent.ts` (`TalentCandidate`, no `poolType`) ← `generation/CandidateGenerator.ts:97-280` + `generation/TalentPoolMaintenance.ts:156-158` + `tests/unit/engine/recruitment/talentPoolSupply.test.ts:186,195` | **Dropped field + dead eligibility shift + red type-check on HEAD**: `CandidateGenerator` takes `poolType` (drives birthYear/schoolOrigin/tsukedashi/PA-floor) but never writes it onto the returned candidate; `TalentCandidate` has no `poolType`. `TalentPoolMaintenance`'s band-shift `candidate.poolType === "university" ? 2 : "foreign" ? 3 : 0` is `undefined === x` → always false → university +2 and foreign +3 eligibility windows NEVER fire → those candidates withdraw ~2-3 years early, shrinking the pools' supply. `talentPoolSupply.test.ts` builds candidates with `poolType:` — dead shape. Commit `addfc82a` ("Refactor types into domains") dropped the field; **type-check is RED on HEAD** (`TS2339` poolType + `TS2353` in test + `diagnostic-25yr-sim.ts` stale `WorldState.basho`/`Gyoji.birthYear` refs) — the gate that should have caught this is itself broken. | add `poolType: TalentPoolType` to `TalentCandidate`, write it in `CandidateGenerator`'s return, backfill from pool membership on save-load; fix stale script refs (`currentBasho`, narrow Gyoji) |
| V21-01 | P1 | `basho/conditionalSansho.ts:36-43` | **E1-family survivor**: provisional `yushoId` picked by max-wins over the flat cross-division `basho.standings`. When a lower-division rikishi out-wins the makuuchi leader (juryo zensho vs 13-1 makuuchi — common), `determineSpecialPrizes`'s shukun-sho "beat the yusho winner" check tests against a rikishi no makuuchi candidate ever fought. The real path `concludeBashoCompetition` scopes to makuuchi with the explicit comment "a lower-division zensho must never outrank it" — the AM committee diverges from the PM verdict. | scope the provisional-leader scan via `calculateDivisionStandings(basho, world, "makuuchi")` |
| V21-02 | P1 | `tick/phases/phase05_monthly_boundary.ts:109,140-147` → `economy/SponsorContractService.ts:50-77` | **Stale-base clobber in the sequenced chain**: `collectSponsorRenewals` snapshots `sponsor`+`relIndex` from the BASE world; `renewSponsorContract` prefers `hints.sponsor` over the progressively-resolved pool and writes the whole `relationships` array + `loyalty` from it. (a) `tickMonthlyKoenkaiDemands` runs earlier in the same chain and churns `sponsor.relationships` (`koenkaiDemands.ts:223`) — the renewal resurrects the removed relationship. (b) Two same-sponsor renewals in one month: the second's stale array reverts the first's `endsAtTick`/`strength`. The `sequenceImpacts` machinery is defeated by the hint. | read `pool.sponsors.get(sponsorId)` in `renewSponsorContract` (hint only as findIndex fast-path) |
| V21-05 | P1 | `lifecycle/concludeBasho.ts:199-203` | **Kuji fallback crowns the wrong division champion**: `resolveDivisionPlayoffs` returns the true `winner` (for a stalled tomoe-sen, `resolveTomoeSen` draws lots — `rng.pick(order)`), but `divisionYushoMap[division]` reads `lastMatch.result.winnerRikishiId` — the bout-12 winner, not the lot-drawn one. The victory narrative line already uses the correct `winner` (`PlayoffResolver.ts:345-349`), so the feed can announce rikishi A while the record books rikishi B. Makuuchi path is correct (`:82` uses `playoffResult.winner`). Lowest trigger frequency of the P1s (needs a stalled division tomoe-sen reaching kuji) — but the record is permanent when it fires. | `divisionYushoMap[division] = divResult.winner` |
| V21-06 | P2 | `state/game/bashoSlice.ts:131-149` ← `hooks/useBashoPageState.ts:73-76,117` + `hooks/useKeyboardShortcuts.ts:104` | **Index-domain mixing on the sim path**: `nextBoutIndex` is an index into `bashoDigest.matches` (all of today's bouts, played+unplayed), but `simulateSingleBout` uses `action.boutIndex` against `todays` (unplayed-only). The `boutId` findIndex rescue fixes the button path, but keyboard **'N'** passes `state.currentBoutIndex` with NO boutId → display-domain index applied to the unplayed list → simulates a bout `playedCount` slots ahead (out-of-order cards) or silently no-ops when the index overruns the unplayed list. Root cause: `currentBoutIndex = action.boutIndex + 1` conflates the two domains — any out-of-order sim (boutId path) corrupts it permanently. Top of the P2s — reachable via normal keyboard play. | store `unplayedIndex + 1` in `currentBoutIndex`, or drop the index arg and always resolve via boutId/first-unplayed |
| V21-04 | P2 | `worker/commands/economy.ts` (12 handlers), `worker/commands/governance.ts:98-140`, `worker/commands/heya.ts:94-112` | **Missing ownership-gate convention**: siblings gate every heya-scoped command (`cmd.heyaId !== playerHeyaId → return`; "commands can arrive from any caller"). Ungated: `BUY_MYOSEKI`/`LEASE_MYOSEKI` (debit arbitrary `buyerHeyaId`), `HIRE/FIRE_STAFF` + `HIRE_STAFF_CANDIDATE` (mutate rival rosters), `PREPAY_LOAN`/`REQUEST_BAILOUT`, `SPEND_POLITICAL_CAPITAL` (burn a rival's capital), `CHANGE_ICHIMON` (rewrite a rival's clan), `APPLY_PRESS_CONFERENCE` (deltas on any heya + bypasses resolveImpacts via manual world spread for mediaState), `SET_RIKISHI_DIET`/`SET_RIKISHI_EFFORT` (no `rikishiOwnedByPlayer` where neighbors carry it). Defense-in-depth: inert under correct UI input; gates matter under malformed/hostile commands or UI bugs. | add the same early-return gates; route mediaState write through an impact |

## §1a V22 — prioritized fix queue (2026-12-01)

49 findings total (47 V22 + 2 v20 carryovers), re-prioritized across
batches. **The top 8 (P0 + all P1) are FIXED — dispositioned in §3
(2026-12-01); 41 open below.** Order = severity, then trigger frequency ×
blast radius. Severities normalized to the v16 convention — re-assessments:
**V22-43 P1→P0** (universal deterministic sim corruption; every headless
run incl. all diagnostics ran 14-day bashos), V22-14/15/16 P1→P2 (UI lies
per convention), V22-34 →P1 (ghost roster = double-ownership corruption),
V22-46/47 →P3 (narrow/latent). Detail rows in §1b–§1f updated to match.

| # | ID | Sev | Item (see §1b–§1f for mechanism + fix) |
| --- | --- | --- | --- |
| 1 | V22-25 | P2 | Counter-tactic scales *signed* torque advantage — amplifies opponent when counterer is behind |
| 2 | V22-37 | P2 | Committee vote tally inverts at discretion cap — every sansho decision records "0–5" |
| 3 | V22-27 | P2 | `upset` compares `rankNumber` only — phantom/missed upsets on cross-division & cross-tier bouts (~3.9 crossovers/basho) |
| 4 | V22-35 | P2 | `runElections` reads frozen pre-succession world — dead tenure writes, board seat dangles 2 years |
| 5 | V22-36 | P2 | Retired sanyo elders keep a permanent caucus vote — electorate inflates monotonically |
| 6 | V22-26 | P2 | Day-7 kachi-koshi branch dead (decisive day is 13) — mislabels 3-0 leaders, real 3-3 decider gets nothing |
| 7 | V22-45 | P2 | `advanceDaysFast` skips daily micro-phases on every basho day — "advance 7" diverges from 7×"advance 1" mid-basho |
| 8 | V22-38 | P2 | `hasQualifiedHeir` lacks chaired-legend exclusion — stable folds when a real borrowed heir existed |
| 9 | V22-15 | P2 | `Established {heya.id.slice(0,4)}` renders "HY-3" — visible garbage; real `foundedYear` unused |
| 10 | V22-14 | P2 | Fabricated "Attendance: Full House" on every historical basho card |
| 11 | V22-16 | P2 | "Expires in N weeks" where N is an absolute week index — never counts down |
| 12 | V22-04 | P2 | `projectBashoResults` kinboshi always empty at recap (reads cleared `currentBasho`) |
| 13 | V22-03 | P2 | Dashboard queue counts rival heyas' exhibition invitations |
| 14 | V22-17 | P2 | Backcast sparkline fabricates 7/9 history points, clamps negatives to 0 |
| 15 | V22-18 | P2 | Invented day-phase chrome (Morning/Afternoon/EoD cycling across days) |
| 16 | V22-19 | P2 | `East_Asia` snake_case rendered verbatim on World Circuit hub |
| 17 | V22-20 | P2 | Sponsor tier labels contradict across screens (T4 "Major" vs "Premier") |
| 18 | V22-21 | P2 | Hardcoded "begins weeks 10-11" claim vs actual year-boundary init |
| 19 | V22-22 | P2 | `?? "average"`/`"East"`/`"Japan"` fallbacks fabricate dossier facts in fog-of-war UI |
| 20 | V22-05 | P3 | `ACCEPT/DECLINE_EXHIBITION` ungated + resolveImpacts bypass (latent — crafted commands only) |
| 21 | V22-06 | P3 | `HANDLE_MEDIA_EVENT` + id-keyed governance commands resolve rulings addressed to rival heyas |
| 22 | V22-07 | P3 | `TRIGGER_SUCCESSION` fires for any heya |
| 23 | V22-12 | P3 | `acceptExhibitionCmd` validates neither `rikishiId` ownership nor `requiresRank` |
| 24 | V22-30 | P3 | Kensho gated on east-side makuuchi — cross-division payout differs by side assignment |
| 25 | V22-39 | P3 | `advanceTournament` mutates world-owned `GlobalCupMatch` objects in place |
| 26 | V22-31 | P3 | Contender posture scans flat cross-division standings |
| 27 | V22-28 | P3 | Hansoku flips hardcode `upset: true` even for higher-ranked victims |
| 28 | V22-29 | P3 | Playoff bracket advances the *missing* rikishi |
| 29 | V22-47 | P3 | `matchmakingOverride` missing from `PASSTHROUGH_FIELDS` — favor leaks to a later basho |
| 30 | V22-46 | P3 | `BashoState.reenteredOnDay` never serialized — mid-basho load drops kyujo-return narrative day |
| 31 | V22-13 | P3 | CareControls toast fires on dropped mid-tick commands |
| 32 | V22-11 | P3 | `SET_TRAINING_STATE` uses `syncWorld` not `syncAndDigest` |
| 33 | V22-09 | P3 | `setHeyaDietAction` in-place mutation on shared world (zero call sites — delete) |
| 34 | V22-10 | P3 | `MatchDayViewer` dead props masquerade as live wiring |
| 35 | V22-08 | P3 | `retireRikishiCmd` no-ops entirely when `playerHeyaId` undefined |
| 36 | V22-23 | P3 | Numbers set in `font-display` not mono/tabular-nums (design-bible §3.3) |
| 37 | V22-40 | P3 | Mochikyukin payout months off-by-one vs commented schedule |
| 38 | V22-41 | P3 | Myoseki self-buyback destroys money (buyer == seller) |
| 39 | V22-42 | P3 | Tenure `everReachedRank` double-counts on re-promotion (truncated `careerHistory`) |
| 40 | V20-E20 | P3 | Autosim player-side morning-kyujo missing (carryover) |
| 41 | V20-D1 | P3 | `KENSHO_SPLIT.jsaFee` defined-but-unconsumed (carryover) |

## §1b V22 findings — state/worker/UI seam sweep (2026-12-01)

Parallel-domain sweep over `src/state/**`, `src/engine/worker/**`,
`src/presenters/**`, `src/components/**` — spot-verified at the top of each
severity band. Sorted by fix order: real races/leaks first, then unguarded
commands, then traps/dead code.

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-01 | **P1 FIXED `0eaca18da`** | `state/game/provider/useWorkerSync.ts:83-88` + `state/stores/gameStore.ts:152-154` + `state/game/gameActions.ts:41-42` + `state/provider/hooks/useWorkerDispatch.ts:64-68` | **Mid-tick save-load race — load silently reverted**: LOAD_WORLD sync correctly defers while `pendingTick`, but the in-flight tick's `WORLD_UPDATED` then unconditionally `updateWorld(W_ticked)` — no epoch/token on `updateWorld` lets a tick pushed *before* the load clobber it. Deferred effect re-runs and posts `W_ticked` (load discarded entirely) or diverges worker/UI until the next tick. Reachable: load affordances (`Ctrl+Shift+S`, Archive Management, import) are not gated by `isSimulating`. | epoch/monotonic token on `updateWorld`/`LOAD_WORLD` so a pre-load tick can't overwrite a post-load world; gate load affordances behind `!isSimulating` |
| V22-02 | **P1 FIXED `c8b7b0f19`** | `hooks/useSaveLoadState.ts:142-146` (`handleImport`), `components/settings/SettingsSections.tsx:166-170` | **`sendCommand(LOAD_WORLD)` dropped mid-tick with no retry** — both call sites `updateWorld(world)` then fire the command ignoring the boolean return; `sendCommand` drops non-pause commands mid-tick (`gameStore.ts:181-188`) so the worker keeps the old world and the next `WORLD_UPDATED` reverts the UI. Neither bumps `uiWorldRevision`, so the deferred-sync path never fires for them. | check the return; on drop either bump `uiWorldRevision` (ride the sync effect) or queue a retry on `pendingTick` clear |
| V22-03 | P2 | `presenters/projections/actionQueue.ts:70-78` | **Dashboard queue counts rival heyas' exhibition invitations** — `world.pendingExhibitions` is league-global (per-heya invitations written for all heyas, NPCs consume their own); sibling `projectExhibitions` filters `i.heyaId === heyaId` but `actionQueue` doesn't. Shows "3 invitations pending" → click through → "No pending invitations." | filter by `playerHeyaId` like the sibling projection |
| V22-04 | P2 | `presenters/projections/eventProjections.ts:84-97` | **`projectBashoResults` kinboshi always empty at recap** — reads `world.currentBasho?.matches` but runs post-END_BASHO where `currentBasho` is cleared (`banzuke/publish/snapshot.ts:104`); sibling `keyBouts.ts:77` has the `summary?.matches ?? currentBasho?.matches` fallback this lacks. KinboshiCard renders "No kinboshi" after real kinboshi bashos. | add the same `summary?.matches` fallback |
| V22-05 | P2 | `worker/commands/meta.ts:26-63, 159-167` | **`ACCEPT_EXHIBITION`/`DECLINE_EXHIBITION`: no ownership gate + resolveImpacts bypass** — `pendingExhibitions` holds NPC invitations; neither handler checks `invitation.heyaId === playerHeyaId` (`cmd.heyaId` exists in the payload but is unused — dead field). A crafted command resolves/removes a rival's invitation; accept auto-selects *that heya's* top rikishi. Both also mutate via raw `rt.world = {…pendingExhibitions}` spread instead of `builder.updateWorldField` (the canonical path NPC code uses at `agents.ts:318`). | gate on `invitation.heyaId === playerHeyaId`; route the removal through `updateWorldField("pendingExhibitions", …)` |
| V22-06 | P2/P3 | `engine/media/MediaEventService.ts:97-131` via `worker/commands/governance.ts:64-70` | **`HANDLE_MEDIA_EVENT` + id-keyed governance commands resolve rulings addressed to rival heyas** — `targetHeyaId = ruling.heyaId ?? playerHeyaId` stamps the player's choice onto NPC rulings (adjusts their pressure/heat). Same unguarded class for `RESOLVE_CRISIS`, `RESOLVE_LOOP_DECISION`, `ISSUE_RULING`, `VOTE_COUNCIL_MOTION` — no existence/pending or ownership checks. Latent today (UI only lists player rulings) but the V21-04 gate convention should cover them. | same early-return gates as V21-04 |
| V22-07 | P3 | `worker/commands/meta.ts:169-179` | `TRIGGER_SUCCESSION` fires for any heya — force a rival stable's succession. Only call site sends `playerHeyaId` (latent). | gate on `cmd.heyaId === playerHeyaId` |
| V22-08 | P3 | `worker/commands/heya.ts:84-85` | `retireRikishiCmd` requires `target.heyaId === playerHeyaId` — with `playerHeyaId === undefined` every rikishi is "foreign" and the command no-ops entirely in player-less contexts (replay/tooling). Diverges from the `rikishiOwnedByPlayer` convention (unguarded when no player exists). | treat undefined `playerHeyaId` as unguarded, matching the sibling convention |
| V22-09 | P3 | `presenters/uiActions.ts:14-28`, re-export `uiDigest.ts:110` | `setHeyaDietAction` mutates `heya.welfareState.activeDiet` **in place** on the shared world object — no new reference (React won't re-render), never reaches the worker (next tick reverts). Exported via the canonical facade so it *looks* right; real path is `setHeyaDiet` → `SET_HEYA_DIET`. Zero call sites. | delete it |
| V22-10 | P3 | `components/basho/MatchDayViewer.tsx:47-68` ← `BashoPage.tsx:122-127` | Dead props masquerade as live wiring — `onSimulateBout`, `onSimulateAll`, `onEndDay`, `highlightRikishiId`, `playerRikishiIds` declared and passed but never destructured. | destructure-and-wire or remove the props |
| V22-11 | P3 | `worker/commands/heya.ts:266` | `SET_TRAINING_STATE` calls `rt.syncWorld()` where siblings use `rt.syncAndDigest()` — harmless today (no training section in the digest) but a stale-digest trap if one is added. | switch to `syncAndDigest` |
| V22-12 | P3 | `worker/commands/meta.ts:34-46` | `acceptExhibitionCmd` validates neither `rikishiId` ownership nor `requiresRank` — auto-select passes `filter(() => true)`; an explicit `cmd.rikishiId` can send a jonokuchi on a "sekiwake+" exhibition or a rikishi from another heya. | validate `cmd.rikishiId` against `invitation.heyaId` + `requiresRank` |
| V22-13 | P3 | `components/rikishi/RikishiCarePanelSections.tsx:99-105` | CareControls toast lies on dropped commands — `sendCommand` re-typed `(cmd) => void` discards the boolean; toast fires even when the command is dropped mid-tick and the diet/effort/physio silently doesn't apply. | check the return; only toast on accepted |

Ruled out by tracing (do not re-report): `careerHistory[].bashoId`
domain matches `projectStableLeague` key format; bashoSlice boutId
findIndex rescue is correct; `simulateTodaysBouts` always sims live
unplayed index 0; `TICK_MULTIPLE_DAYS` pause/step math retries correctly;
`sponsorProjection` WeakMap invalidates on ImpactResolver rebuild.

## §1c V22 findings — UI honesty sweep (2026-12-01)

`ui-honesty-audit` categories A–E over `src/components/**` +
`src/presenters/**`. Design-bible §16.x "Data Integrity — No Fabricated
Chrome" is the written rule; `docs/audit/design-violations.csv` is empty,
so all of these slip past the linter. Sorted: fabricated values (A/B)
before mislabels (D) before legibility (E).

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-14 | P2 | `components/almanac/AlmanacTabs.tsx:173-175` | **Fabricated "Attendance: Full House" on every historical basho card** — `BashoResult` has no attendance field; a hardcoded literal presented under a data label with identical styling to the real yūshō value beside it. Invented stat dressed as recorded fact. | remove the stat, or derive a real one if attendance ever becomes modeled |
| V22-15 | P2 | `components/menu/HeyaPreviewSections.tsx:54-56` | **Fake founding year** — `Established {heya.id.slice(0,4)}` renders e.g. "Established HY-3" (first chars of an opaque `rng.uuid("HY")` id). Real `heya.foundedYear?: number` exists (`engine/types/heya.ts:153`) and is unused. | render `heya.foundedYear` (fallback: hide the row) |
| V22-16 | P2 | `components/basho/JungyoInvitationCard.tsx:50-52` | **Absolute week mislabeled as countdown** — "Expires in {expiresAtWeek} weeks" where `expiresAtWeek = world.week + 8` is an absolute index; at creation shows "Expires in 48 weeks" and never counts down. Sibling `ExhibitionInvitationsPanel.tsx:105` correctly says "Expires week {N}". | `expiresAtWeek - world.week`, or match the panel's "Expires week N" |
| V22-17 | P2 | `hooks/useFinancesData.ts:25-38` + `components/dashboard/FinancesWidget.tsx:40-81` | **Backcast sparkline fabricates history** — 7 of 9 chart points replay the *current* net rate backwards (`Math.max(0, base - net*i)`), wrong after any one-off and clamping real negative balances to 0; `projected` flag only surfaces inside a tooltip — the line renders as one seamless series indistinguishable from history. | style projected segments distinctly (dashed/desaturated) or drop the backcast |
| V22-18 | P2 | `components/layout/TopNavBarSections.tsx:72-99` | **Invented time-of-day** — `DAY_PHASES[dayIndexGlobal % 3]` cycles Morning→Afternoon→End-of-Day across *days*, implying intra-day time the sim doesn't model. Inline comment calls it decorative. | remove, or bind to a real concept (basho phase / day-of-week) |
| V22-19 | P2 | `components/exhibition/RegionalHubSections.tsx:15,62` | **User-facing snake_case** — `REGIONS` contains `"East_Asia"` rendered verbatim to a tile on the World Circuit hub. Data-level so the screaming-copy audit misses it. | `"East Asia"` |
| V22-20 | P2 | `components/economy/SponsorsPanelSections.tsx:16-23` vs `components/dashboard/SponsorRecruitmentWidget.tsx:14-21` | **Sponsor tier labels contradict across screens** — same enum, two name tables (T4 = "Major" vs "Premier"; T3 = "Prominent" vs "Major"). Same metric, different label. | consolidate on one canonical `TIER_LABELS` |
| V22-21 | P2 | `components/dashboard/GlobalCupWidget.tsx:26-30` (+ `GlobalCupSections.tsx:32-40`) | **Hardcoded schedule claim** — "will begin during interim weeks 10-11" but the engine initializes at year boundary (`phase06_yearly_boundary.ts:49-50`); phase descriptions also hardcode day windows. Static copy asserting engine timing it can't verify. | derive from the real schedule state or soften the copy |
| V22-22 | P2 | `components/scouting/OpponentScoutingSections.tsx:121-123` (+ `HeyaPreviewSections.tsx:143,155`, `RikishiDetailDialogSections.tsx:140`, `KenshoManagementWidget.tsx:106`) | **`?? "average"`/`\|\| "East"`/`\|\| "Japan"` fallbacks fabricate dossier facts** — in a fog-of-war scouting UI a missing `paBand` prints "Ceiling: average" — an invented estimate; same class for origin/side/rank fallbacks elsewhere. | honest `—` or hide the row |
| V22-23 | P3 | `dashboard/BashoWidget.tsx:170`, `recap/NarrativeSummarySections.tsx:546,551`, `menu/HeyaPreviewSections.tsx:89`, `dashboard/KenshoManagementWidget.tsx:41,48` | **Numbers set in `font-display` (proportional serif) not `font-mono`/`tabular-nums`** — violates design-bible §3.3 (numbers in stat blocks must be mono/tabular); counts and yen figures jiggle and misalign. | sweep the stat blocks to `font-mono tabular-nums` |

UI-sweep passes (verified clean): sidebar/topnav chrome all bound to real
state; EmptyState used honestly throughout; screaming-copy clean except
`East_Asia`; `tracking-*` never exceeds 0.15em; decorative watermarks are
bound and ≤10% opacity; `IncomeExpensesCards` binds real
`HeyaFinanceResult`; "Est. PWR 68±10" honestly labeled estimation.

## §1d V22 findings — bout/matchmaking/lifecycle sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-24 | **P1 FIXED `ba8c21904`** | `lifecycle/concludeBasho.ts:141-158` + `mergeImpacts` `ImpactResolver.ts:804-808` | **San'yaku basho allowance silently zeroed by patronage write** — `paySanyakuBashoAllowance(postTeateWorld)` and `applyBashoPatronage(postTeateWorld)` both emit absolute `economics` objects computed on the same base; shallow per-key merge makes patronage's `economics` replace allowance's wholesale. Overlap guaranteed (san'yaku ⊂ sekitori; patronage nonzero for all four san'yaku ranks). ¥50k–¥200k/rikishi/basho dropped; `cash`+`totalEarnings` short. | resolve the allowance impact before computing patronage (the file already sequences teate↔prizes for exactly this reason) |
| V22-25 | P2 | `bout/physics/tickBeltBattle.ts:109-123` | **Counter-tactic scales the signed torque advantage** — `torqueAdvantage *= 1±R` on the differential amplifies the *opponent* when the counterer is behind (east, adv<0 → more negative) or erodes his own lead (west, adv<0 → \|adv\| shrinks). Push-battle's `COUNTER_FORCE_REDUCTION` reduces the opponent's force term correctly; the belt version was mirrored onto the signed differential. Belt-counter rikishi get no defensive value — sometimes negative. | reduce the non-countering side's torque term before differencing (mirror push impl) |
| V22-26 | P2 | `matchmaking/LowerDivisionSwiss.ts:139-159, 255-267` | **Day-7 kachi-koshi logic dead/misfiring — decisive day is 13** — lower divisions fight odd days 1-13; on day 7 a `3-3` record can't exist (only 3 bouts played) so the intended decider branch is dead; `bucketMap.get(3)` actually grabs the 3-0 leaders and mis-pairs/mislabels them `kachi_koshi_priority`. The real 3-3 decider on day 13 gets nothing. | `day === EIGHTH_BOUT_DAY` (13) or parameterize by division record target |
| V22-27 | P2 | `bout/physics/resultBuilders.ts:83-85` + `bout/resolution/monoiiVerdict.ts:87` | **`upset` compares `rankNumber` only** — wrong on cross-division callups (makuuchi M16 beating juryo J3 → `16>3` → phantom upset) and cross-tier same-number (M1 beating Y1 → `1>1` → never flagged). `compareRanks`/`toRankPosition` exist nearby (PlayoffResolver). `upset` feeds career metrics, narrative routing, marquee gates. | full rank-position comparison (division-aware on cross-division bouts) |
| V22-28 | P3 | `bout/resolution/officiating.ts:94-104` | hansoku flips hardcode `upset: true` — a confirmed-foul victim who is higher-ranked still stamps a false upset into every consumer. | recompute from ranks like `flipResultWinner` (via V22-27's comparator) |
| V22-29 | P3 | `lifecycle/PlayoffResolver.ts:61-67` | Bracket advances the *missing* rikishi: `next.push(aId)` when `ra` is absent — the missing man can be crowned winner at `round[0]`. Tomoe branch fixed this exact class (E18 comment) — bracket path left unpatched. Bounded (needs absent rikishi in standings). | `next.push(ra ? aId : bId)` |
| V22-30 | P3 | `bout/resolution/stakes.ts:118` | Kensho gated on `east.division === "makuuchi"` — cross-division bout loses envelopes when the juryo callup sits east and the makuuchi host west (sides assigned by id-order). Same card, different payout, decided by side. | gate on makuuchi-card semantics: `east.division === "makuuchi" \|\| west.division === "makuuchi"` or a card-level flag |
| V22-31 | P3 | `tick/phases/phase01_basho_npc_tactics.ts:79-87` | Contender posture scans flat cross-division `basho.standings` — a 14-0 juryo leader suppresses `aggressive` for makuuchi entrants behind their own leader; symmetric false-positive for juryo. Same flat-standings defect documented in `boutContention.ts:7-10`. | scope `maxWins` per entrant's division (`leaderWinsByDivision` pattern) |

## §1e V22 findings — economy/legacy/committee sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-32 | **P1 FIXED `d048dcb7b`** | `core/SimulationRunner.ts:47-65` + `governance/elections.ts:161` + `tick/phases/phase06_yearly_boundary.ts:93` | **`runElections` fires after EVERY basho** — `runPostBashoResolution` runs it unconditionally at position 8 (6×/yr vs the biennial design); the only `year % 2` guard lives at the phase06 call site, and the file's own comment says elections were deliberately excluded because "the tick pipeline already covers them". Per-basho: `politicalCapital +8`/winner (≤+48/yr), `boardSeatsWon` inflating ~12×, `good_standing` force-healed onto sanctioned members, board+chairman churned 6×/yr. AutoSim diverges (its path excludes elections). | delete the `runElections` entry from `runPostBashoResolution`, or add the year-parity guard inside `runElections` itself |
| V22-33 | **P1 FIXED `d2208144b`** | `governance/services/governanceReview.ts:66-99, 395-404` | **Ichimon bailout mints money from a heya deleted in the same pass** — `benefactorsByIchimon` is a frozen pre-loop snapshot; `escalateDistressRescue` composes queued *fund updates* but not queued *deletions* — a benefactor folded by `reviewNonFinancialMerger` earlier in the pass falls back to frozen rich `funds`, gets a dead debit write, and `FACTION_BAILOUT_AMOUNT` is credited ex nihilo. | check `builder.build().deletedEntities?.heyaIds` before picking a benefactor (the `ScandalService.ts:88` pattern) |
| V22-34 | **P1 FIXED `9345c968d`** | `legacy/heirLoans.ts:202-246` | **Second loan from one donor resurrects the first heir on the donor's roster** — `donorHeya` re-read from frozen world each iteration; `pendingLoans` prevents re-lending the same *rikishi* not the same *donor*; second `updateHeya` filters a stale `rikishiIds` still containing heir1 → ghost roster entry / double-ownership. | read queued roster `builder.build().entities?.heyaUpdates?.get(id)?.rikishiIds ?? donorHeya.rikishiIds` (same queued-funds pattern) and/or track pending per-donor |
| V22-35 | P2 | `tick/phases/phase06_yearly_boundary.ts:77,94` + `governance/elections.ts:148-151,227-255` | **`runElections` reads frozen world after succession merges** — phase06 queues succession writes at :77 then elections at :94 on the pre-merge world: `bumpTenure` credits the removed predecessor (dead write), `directors[].oyakataId` records the retired oyakata → `jsaBoard` dangles for 2 years, `chairmanScore` credits the outgoing master. | run elections on the resolved base (`successionBase` pattern) or reorder before the succession check |
| V22-36 | P2 | `governance/elections.ts:73-80` + `legacy/DynastyService.ts:120-127` | **Retired sanyo elders keep a permanent caucus vote** — `expireSanyoAdvisors` stamps `retirementYear` but the entity stays in `world.oyakata` forever (by design, advisory to 70); `computeClanElectorate` never filters retirement → every emeritus adds a permanent stockless vote on top of his successor's. Electorate inflates monotonically. | `if (!holders.has(o.id) && !o.retirementYear)` |
| V22-37 | P2 | `committee/committee.ts:142-154` | **Vote tally inverts at the discretion cap (E8 residual)** — at `\|bounded\|=cap`, `dissent=size`: `bounded=+cap` → `votesFor=0` ("0–23", the exact E8 pathology) on a maximally-positive adjustment; `bounded=-cap` → unanimous support for a maximally-negative decision. Concrete hit: `SANSHO_COMMITTEE` (cap 1) records "0–5" on every sansho with merits>0. | `votesFor = spec.size - dissent` unconditionally (dissenters always in `votesAgainst`), or define semantics and key the tally to the subject's outcome |
| V22-38 | P2 | `legacy/heirLoans.ts:100-102` + `legacy/DynastyService.ts:321-324,375-381` | **`hasQualifiedHeir` lacks the chaired-legend exclusion** — `findEligibleSuccessors` excludes retirees already seated as oyakata (`chairedRikishiIds` — the multi-heya re-pick fix) but its mirror check in `planHeirLoans` doesn't: a chaired Y/O legend counts as "qualified heir" → loan skipped → boundary refuses the chaired legend → stable falls to trustee/fold when a real borrowed heir existed. | same `chairedRikishiIds` exclusion in the `hasQualifiedHeir` loop |
| V22-39 | P3 | `economy/GlobalCupService.ts:240-257` | `advanceTournament` shallow-copies the bracket array but mutates shared `GlobalCupMatch` objects in-place — writes leak into the input world (pure-phase contract violation; survives impact rollback). | map to new match objects `{...match, winnerRikishiId, result}` |
| V22-40 | P3 | `economy/MochikyukinService.ts:104` | `if (currentMonth % 2 !== 0) return` pays Feb/Apr/Jun/Aug/Oct/Dec — `currentMonth` is 1-indexed so the comment's "0,2,4,6,8,10" schedule (Jan/Mar/…) is off-by-one. | align to intended months (1,3,5,7,9,11 or keep 2,4,… if the payout cadence is deliberate) |
| V22-41 | P3 | `governance/myosekiMarket.ts` `buyMyoseki` | Self-buyback destroys money — buyer == listed `ownerHeyaId` skips the seller credit while the buyer debit applies. | credit the seller when buyer==owner (or early-return as a no-op) |
| V22-42 | P3 | `legacy/tenure.ts:187` `everReachedRank` | `r.careerHistory` only holds ~6 basho — re-promotion to O/Y after long demotion double-counts `ozekiProduced`/`yokozunaProduced` tenure. | track peak-rank in a durable field, not truncated history |

## §1f V22 findings — generation/persistence/tick sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-43 | **P0 FIXED `bbd2bb479`** | `tick/phases/phase00_preflight.ts:152` + `generation/WorldFactory.ts:213-236` + `calendar/schedule.ts:953-959` | **Tick-driven basho start never schedules Day 1 — every tournament loses a bout-day** — `initializeBasho` returns `matches: []`; the tick transition (`pre_basho → active_basho`) runs it alone while the interactive `buildStartBashoImpact` additionally calls `ensureRollingTorikumi` (posts Days 1+2). `advanceBashoDay` → `ensureDaySchedule(2)` then `ensureRollingTorikumi` loops `d = currentDay(2)…` — day 1 is never iterated. Makuuchi gets 14 bout-days, lower divisions 6/7 — **every headless sim (incl. all diagnostics) ran short bashos**. | call `ensureRollingTorikumi` on the fresh basho inside the preflight transition (mirror `BashoManager.ts:68`) |
| V22-44 | **P1 FIXED `e7606b3c6`** | `tick/phases/phase05_monthly_boundary.ts:100-105,128` + `basho/ExhibitionBashoService.ts:184-215` | **Jungyo stipend writes stale `economics`/`fatigue` — clobbers the month's salary+allowances for every participant** — `jungyoParticipants` collected from the pre-resolution world; `simulateExhibitionBasho` spreads the stale `riki.economics` (not `getRikishi(w,…)`), and the shallow per-id merge wholly replaces the salary/travel/endorsement credits written earlier in the same batch. The file's own comment documents this exact failure mode for drift — the jungyo producer reintroduces it. | re-read participants from `w` inside the producer |
| V22-45 | P2 | `tick/tickDaily.ts:416` + `tickDaily.ts:540` | **`advanceDaysFast` skips daily micro-phases on every basho day** — `daysUntilPhaseTransition` returns 1 during `active_basho` so `safeBatch=1` → every tournament day skips `phase01_daily_micro` (condition decay, fatigue recovery, diet effects) — consumers feed bout physics (`conditionMultiplier`, fatigue→torque), so "advance 7" mid-basho produces different bout outcomes than 7×"advance 1"; skipped losses are permanent. | keep `phase01_daily_welfare`'s condition/fatigue step during `active_basho` (or accept + document the divergence) |
| V22-46 | P3 | `types/basho.ts:434` vs `persistence/save.ts:55-100` | **`BashoState.reenteredOnDay` never serialized** — written by health/physio paths, read by post-basho press/narrative; absent from `SerializedBashoState` → mid-basho save/load drops kyujo-return days; escapes `saveLoadIntegrity.test.ts` (guards `WorldState` keys only). | add to `SerializedBashoState` + codec |
| V22-47 | P3 | `tick/phases/phase01_basho_bouts.ts:116-155` + `calendar/schedule.ts:179,874` | **`matchmakingOverride` consumption dropped by the passthrough gap** — the `matchmaking_avoid` favor is cleared via `updateWorldField` inside the schedule step (resolves into `currentWorld`) but `PASSTHROUGH_FIELDS` doesn't include it → the clear never lands on the tick path → favor leaks into a later basho (compounded by V22-43: never applies on day 1 anyway). | add `matchmakingOverride` to `PASSTHROUGH_FIELDS` (and consider a day-1-independent expiry) |

## §1g V22 systemic notes — recurring defect classes seen across sweeps

- **`mergeImpacts` per-id shallow merge** (`ImpactResolver.ts:806-809`) is
  the root hazard behind V22-24 + V22-44: two impacts writing
  `{economics: …}` for the same entity → last-wins wholesale replace.
  `sequenceImpacts` compensates; any unsequenced pair of nested-object
  writers silently drops deltas. Consider per-field deep merge for
  `economics`/`stats` shapes or a dev-time assertion.
- **Frozen-base / snapshot-read** family (V22-33/34/35/38/44): batch
  loops that re-read `world.X` miss same-pass queued writes and queued
  *deletions*. The `builder.build().entities` + `deletedEntities` read
  pattern exists (`governanceReview.ts:91`, `ScandalService.ts:88`) —
  apply it wherever a loop picks from a scarce, mutable pool.
- **Flat `basho.standings` cross-division reads** (V22-27/28/31 +
  resolved V21-01): any min/max/leader computation over the flat map is
  wrong — division-scope it.
- `ageStaff` whole-map `updateWorldField("staff", …)` write
  (`phase06_yearly_boundary.ts:193-208`) is the remaining exposed shape
  of the same class (worldFields apply *after* entity updates — a
  `staffToAdd`/`staffUpdates` writer merged there would be clobbered).

## §2 Carried forward — re-verified OPEN (from v16–v20)

Sorted by fix order: real-behavior items first (wrong outcomes, divergent
semantics), then latent/edge, then cosmetic/dead-code/docs.

| Orig | Sev | Location | Bug (verified this pass) |
| --- | --- | --- | --- |
| V20-E20 | P3 | `simulation/TournamentSimulator.ts:96-101` | Autosim has NPC morning-kyujo but no player-side equivalent — player entrants compete injured while tick-mode resolves `kyujo_decision` (dev tooling, bounded). |
| V20-D1 | P3 | residue: `KENSHO_SPLIT.jsaFee` field (`constants/engine/economic.ts:43`) | All listed exports now gone (`ALL_COMMITTEES`, `YDC_COMMITTEE`, `RING_DIAMETER_METERS`, milestone kinds — 0 refs). Sole sliver: `jsaFee` field defined but unconsumed outside the jsaCanon shape test. |

## §3 Dispositioned — verified RESOLVED this pass (do not re-open)

| Orig | Item | Proof |
| --- | --- | --- |
| V20-E8 | committee vote display contradicts outcome | `committee.ts:143-154` votes record support FOR the decided direction (`votesFor = bounded >= 0 ? size - dissent : dissent`) — E8 comment in code |
| V20-E18 | tomoe-sen both-missing names missing winner | `PlayoffResolver.ts:141-148` falls to `idleId` when east+west absent — E18 comment in code |
| V20-E12 | empty-heyaId predicate divergent | `schedule.ts:1063-1066` truthiness bar `!!x && !!y && x === y` matches `MatchmakingPhases.ts:207` — E12 comment in code |
| V20-E10 | `marketability` uncapped | `economics.ts:117,142` — `Math.min(100, ...)` both branches |
| V20-E17 | `mintSibling` avatar clone + unclamped birthYear | `FamilyBondService.ts:68-94` — birthYear clamped to recruit band; fresh `generateAvatarIdentity` — E17 comments |
| V20-E11 | legacy juryo crossover lacks parity | `schedule.ts:828-835` — same parity rule as `planDivisionCallups`; E11 comment |
| V20-E3 | `AGGRAVATION_CHANCE_BY_SEVERITY` missing `"none"` | `health.ts:96-104` — `none: 0` added; E3 comment |
| V20-UI3 | Yamanashi mislabeled kanto | `geography.ts:32` — `Yamanashi: "chubu"` |
| V20-UI4 | dead `targetStyle`/`recruitment` DTO | both absent from `heyaUI.ts` (0 refs file-wide) |
| V20-UI5 | dead `requestDegeiko` context method | absent from `src/state`/`src/contexts`; engine `DegeikoService` + `REQUEST_DEGEIKO` worker command remain live |
| V20-I2 | dead `.salary` field in rank registry | `rankDisplay.ts:54-57` — field removed; era-aware `jsaSekitoriSalary` noted — I2 comment |
| V20-J2 | ORPHAN-CATALOG drift | `.windsurf/audit/` → `.devin/audit/`; catalog 208 ORPH refs = baseline-orphans.json 208 = tracker.csv 208 — consistent |
| V20-E15 | NPC signing age-gate asymmetry | `isCandidateAgeEligible` gates bids at `TalentPoolNPCRecruitment.ts:124,303,458` (labeled "V20-E15") + `resolveCandidateSuitor` at `TalentPoolOffers.ts:114-121` + `offerCandidate:43` |
| V20-E16 | citizenshipStatus flip | `RosterFactory.ts:377-379` sets `citizenshipStatus="native"` with the nationality flip |
| V17-D01 | duplicate MH-* headline ids | salted ids: `headlineMintSeq(world.mediaState)` + week + dayIndex + caller salt (`MediaEventService.ts:47`, `MediaPreBashoService.ts:31`) |
| V17-D02 | myoseki ownerId dangle | resolve-time sweep `sweepMyosekiRefsToRemovedOwners` (`ImpactResolver.ts:347-370`) + `releaseElderStockToPool` at merger site |
| V17-D03 | advisor foreign-slot divergence | canonical usage at `AdvisorService.ts:367` (labeled V17-D03) |
| V17-D04 | getHeyaRoster memo staleness | `impactAffectsRosterQueries` → `clearQueryCaches()` per-impact at `ImpactResolver.ts:19-42,636` |
| V19 S6-5b | loan-id seq jump | cleared v20 (loan seq salted) — `loans.ts:143` includes week+count salt |
| V16 debt | all P0/P1 items | registry's own disposition — all fixed post-verdict |
| V22-43 | tick-driven basho start never schedules Day 1 | `bbd2bb479` — `ensureRollingTorikumi` merged in preflight (BashoManager:68 mirror); pin `v22Regressions.test.ts` RED 0 day-1 matches → GREEN |
| V22-32 | `runElections` after every basho | `d048dcb7b` — entry deleted from `runPostBashoResolution`; phase06 biennial covers both paths; not-called pin in `SimulationRunner.test.ts` |
| V22-24 | san'yaku allowance zeroed by patronage | `ba8c21904` — progressive resolution chain in `concludeBasho.ts`; pin RED exactly 50k dropped |
| V22-44 | jungyo stale economics spread | `e7606b3c6` — live `getRikishi` reads + local fatigue accumulator; pin RED 20k vs live 115k |
| V22-33 | ichimon bailout mints from deleted heya | `d2208144b` — deletedEntities Set gates receiver + benefactor in `escalateDistressRescue`; pin RED debited dead heya to 70M |
| V22-34 | heir-loan ghost roster resurrection | `9345c968d` — queued `heyaUpdates.rikishiIds` reads in `planHeirLoans`; pin RED `[heir-1]` double-owned |
| V22-01 | mid-tick save-load race | `0eaca18da` — `uiRevRef` + stale-drop gate in `onWorldUpdated` (drop when uiRev > lastSynced); pin RED reverted 2099→2001 save in `v22WorkerLoadSync.test.ts` |
| V22-02 | sync commands dropped mid-tick | `c8b7b0f19` — `SYNC_WORLD` action (rev bump, no phase reset) + `syncWorld()` context; import → `loadWorldDirect`, drift toggle → `updateWorld`+`syncWorld`; reducer + retry pins |

## §4 New-file audit notes

- `sort()` on state arrays: audited — all hits sort locally-built arrays; the
  one scary-looking site (`npc/handlers.ts:194`) sorts a freshly-built array
  on a shallow-cloned object. No input-world mutation.
- `deepMerge` in `updateRikishi` treats Maps as plain objects (would corrupt
  to `{}`); entity types carry no Map-valued fields → latent trap only.
- JSON save codec: Map/Set tagged, 128MB cap — sound. `Infinity`→`null`
  hazard checked: no state field can hold non-finite (all Infinity uses are
  runtime-only).

## §5 Platform & best-practice research (2026-11 pass)

Findings from reviewing sim/management-game conventions and current
runtime/dependency state. Items marked **[fix]** land with this pass;
**[backlog]** are recorded for later.

### Best-practice conventions — where this codebase violates its own rules

| Convention (industry + repo's own) | Status | Violations |
| --- | --- | --- |
| Commands at the trust boundary get ownership/authority validation | Convention exists in most `worker/commands/*` files | **V21-04** — 17 ungated handlers across economy/governance/heya |
| Every worker-posted command yields a terminal response (ack/error) — a command that can no-op silently is a soft-lock vector | Mostly held | **V21-03** — `!rt.world` ticks post nothing; `READY.worldExists` never honored |
| Derived facts have a single source of truth; consumers scope data to the domain they claim | Enforced for yusho (makuuchi-scoped at conclude) | **V21-01** (provisional leader uses flat standings), **V20-E12** (empty-heyaId pairing predicate diverges between schedule.ts and MatchmakingPhases) |
| Resolved winners come from the resolver's return value, not re-derived from inputs | Held for makuuchi playoff | **V21-05** (division path reads `lastMatch` winner, not `divResult.winner`) |
| Producers in a progressive-resolution chain read the chain's world, never the base snapshot | `sequenceImpacts` machinery exists and is used correctly elsewhere | **V21-02** (`hints.sponsor` stale-base reuse) |
| Index arguments carry one domain; cross-domain indices get explicitly translated | — | **V21-06** (display vs unplayed bout index mixing) |
| Derived stats clamp to their display/semantic band | `popularity` clamps to 100 | **V20-E10** (`marketability` unbounded) |
| Player commands are idempotent / guarded at the handler | Held for recruitment spends | ok |
| Deterministic: seeded RNG only, no `Math.random`, no wall-clock in engine | Held repo-wide (checked) | ok |
| World updates are immutable impacts through `resolveImpacts` | Held — one bypass remains | V21-04 `APPLY_PRESS_CONFERENCE` mediaState manual spread |
| Save schema is versioned + size-capped; storage degrades gracefully | Held (`CURRENT_SAVE_VERSION`, 128MB cap, sticky failure latches, LZ fallback) | ok |

### Bun / dependency state

- **Bun runtime: 1.4.5 installed = latest stable** (security release, Nov 19).
  `packageManager` pin still says `bun@1.3.14` — stale. **[fix]** bump pin
  to `bun@1.4.5`.
- `bun outdated`: only safe patch/minor drift — `vitest 5.1.0→5.1.2`,
  `vite 8.3.5→8.4.0`, `typescript-eslint 8.72.2→8.74.0`, `recharts` patch,
  `postcss`, `@types/react`, `@testing-library/user-event 14.6.13`,
  `@vitest/coverage-v8 5.1.2`, `@rolldown/plugin-babel 0.3.2`,
  `tailwind-merge` patch. **✅ APPLIED** (pins bumped + `bun install` clean;
  `lucide-react 1.64→1.84` included per user direction).
- **`bun run type-check` is RED on HEAD** — `TS2339` `poolType` (V21-07) +
  `TS2353` dead-shape test objects + `diagnostic-25yr-sim.ts` stale
  `WorldState.basho`/`Gyoji.birthYear` refs. Pre-existing on committed code,
  unrelated to the dep bumps — the type-check gate is currently broken,
  which is how V21-07 slipped in. **[fix]** restore green gate (V21-07 fix
  and script refs), then keep it enforced.
- **Skipped deliberately**: `typescript 6→7` (the `typescript` package
  feeds eslint/IDE — TS7 via `@typescript/native` is already used for
  type-check; bumping the lib copy would break typescript-eslint 8.x).
- **Bun 1.4 features applicable here** (Bun only runs scripts + package
  management — the shipped runtime is Chromium/Electron, so runtime APIs
  like CompressionStream do NOT replace the lz-string browser path):
  - `Bun.Glob` — replaces hand-rolled `readdirSync` recursion in
    `scripts/audit/*` (perf-hotspots, engine-reviewer, measureFunctions,
    designScan, duplicateExports). **[backlog]** cosmetic simplification.
  - `node:zlib` zlib-ng `gzipSync`/`zstdCompressSync` — archiving large
    sim outputs / save-analysis tooling. **[backlog]**
  - `Bun.sql`/`bun:sqlite` (reworked in 1.4.4, ~48% less CPU per query) —
    candidate store for diagnostic/sim-run history instead of ad-hoc JSON
    files. **[backlog]** architectural.
  - `fetch` `compress` option, `CompressionStream` native — not needed by
    current scripts; noted for completeness.
- **ES2024 modernization debt** (target is ES2024): zero uses of
  `toSorted`/`toSpliced`/`Object.groupBy`/`Map.groupBy`;
  `structuredClone` only 7×. Low-risk adopt-as-you-touch policy.
  **[backlog]**

## §6 Implementation status (2026-11-29 — all items landed)

Every §1/§2 row is implemented and pinned. Per-workstream commits:

| Item | Commit | Notes |
| --- | --- | --- |
| Phase 0 RED pins | `e697b55d` | 31 failing pins + 18 green controls across 5 files; committed before any production edit |
| V21-03 (P0) | `2c3f9d50` | `TICK_COMPLETED.digest` optional; worker posts null-digest completion on `!rt.world`; `READY.worldExists` honored; store preserves digest when absent |
| V21-07 | `bf8bca8f5` | `poolType` restored required; backfill covers BOTH `world.talentPool` + `world.candidatePool` (both live, serialized); type-check gate restored green |
| V21-01 | `0a59d87f3` | provisional leader via `calculateDivisionStandings(basho, world, "makuuchi")` (PlayoffResolver import) |
| V21-02 | `82de59252` | `pool.sponsors.get(sponsorId) ?? hints?.sponsor` |
| V21-05 | `b3c302f89` | `divisionYushoMap[div] = divResult.winner` |
| V21-06 | `f49b020dc` (with E10) | no-boutId resolves `todays[0]`; `currentBoutIndex` progress-only |
| E10 | `f49b020dc` | marketability ≤100 clamp in economics.ts |
| V21-04 | `e8e7e71f8` | 18 ownership gates across economy/governance/heya commands |
| §C batch | `c21611bf8` | E3/E8/E10/E11/E12/E17/E18/E20/UI3/UI4/UI5/I2/D1/J2 |
| §D platform | `38a5915a2` | Bun.Glob `sourceWalk` (7 scripts), zstd archive, Bun.sql diagnostics store, orphan baseline regen 184→208 + 28-entry triage |
| Function splits | `876ed39d1` | see V21-08 below |
| Gate repairs | `6d1f82d9` | see V21-09/V21-10 below |

### New findings surfaced during implementation (all fixed)

| ID | Sev | Finding | Resolution |
| --- | --- | --- | --- |
| V21-08 | P2 | **function-length ratchet stale** — 5 functions past the 150-LOC budget (`tickWeekTalentPool` 182, `reviewFinancialInsolvency` 161, `KeshoMawashiDisplay` 155, `generateCandidate` 155, `tickSuccessionCheck` 152); gate red on HEAD before this sweep | split into phase helpers (`876ed39d1`); rng draw order preserved verbatim in `generateCandidate` |
| V21-09 | P2 | **avatarCoverage svg-only selector** — counted `svg[shape-rendering=crispEdges]` only, blind to the polished-PNG path after `97fcdc6f1` made ~99% of rosters resolve to `<img>` | selector → `[data-avatar]` (both media marked); 6/6 green (`6d1f82d9`) |
| V21-10 | P3 | **HistoryDashboard stale fixtures** — tests expected lineage-less heyas to render; the lineage-coverage commit (`7aa0f64b5c`, parallel work) filters the section to `lineage.length > 0` | fixtures given a tenure; empty-heya test now asserts filtered-out rendering (intent preserved) |
| V21-11 | P3 | **orphan baseline drift** — `baseline-orphans.json` at 184 vs 208 fresh detections (28 new + 4 re-resolved); catalog hand-maintained at 177 | regen via `audit-orphans.ts`, 28 triaged intentional w/ per-symbol verdicts, 4 stale map keys pruned; `generate-orphan-catalog.ts` added so the catalog is now generated, not hand-maintained |
| V21-12 | P3 | **test-timings baseline** missing the 5 new v21 pin files (permanent-green escape) | `bun run test:timings -- fast` regen |

### Final verification (post-implementation)

- `bun run type-check` — clean (gate restored by V21-07)
- `bun run lint` — clean
- `bun run test` (full fast suite) — **1175 files / 11109 tests / 0 failures**
- Audit gates green: unreferenced-exports (208 classified), designBible, functionLengthBudget, testTimingsBudget
- `audit-orphans.ts` output identical under `tsx` and `bun` (walker contract)

### Deferred / backlog (recorded, not landed)

- ES2024 modernization debt (`toSorted`/`toSpliced`/`Object.groupBy`/`structuredClone`) — adopt-as-you-touch policy
- `typescript` 6→7 lib bump — deliberately skipped (typescript-eslint 8.x compat; TS7 already powers type-check via `@typescript/native`)
- **Resolved (v15→probe, P2): same-heya "leak" was a scan artifact** — the 73
  day-1-14 flags were `heyaAtWeek` falling back to live `heyaId` when no
  heyaHistory window covered the bout week (post-transfer reads). Dedicated
  5y probe with the fix: **0 real violations** / 0 day-15 / 34 transfer
  artifacts. Card builder's `avoidSameHeya` is clean.
- **Fixed (v15, P2): dangling `heya.oyakataId → oyakata_promoted_*` refs** —
  root cause: the legends-pool branch of `findEligibleSuccessors` re-pooled
  a retired Y/O already promoted to oyakata; the same scarce candidate was
  picked as successor for 3 heyas in one `tickSuccessionCheck` batch,
  minting the same deterministic id (`a8134b7bf`: chaired-rikishi exclusion
  via `formerRikishiId` + back-ref on the OY-* conversion path). Verified:
  0 dangling through 2037, past the 2030 reproduction.
- **Resolved (v15, P3): `plan types: none=46` was a scan artifact** — the
  scan read `h.trainingState` (nonexistent on Heya); real state is
  `world.trainingState` keyed by heyaId. Actual NPC distribution:
  conservative=16, intensive=4, balanced=20 — seeded and varied.
- **Dispositioned (v15, P3): juryo→makuuchi crossovers ~3.9/basho are
  mechanism-faithful** — makuuchi=42 members, odd-parity days ≈ absences-odd
  at ~8 league injuries → ~5 expected; observed 3.9-6.2 is in-range.
| V21-13 | P3 | **headless-playthrough `injury` category is seed-fragile** — the 8-rikishi mock world produces ~2-5 expected injury events/yr (advanceDaysFast skips daily micro-phases; injuries only roll on weekly gates + bout days). Commit `21fc8b30b` (pre-session, candidate age skew) changed mid-sim recruit ids → their salt space redrew → 0 hits. Per-salt RNG streams are independent (`rngFromSeed(seed, system, salt)`), so no production regression — the assertion was luck-dependent. | fixture now includes an injured rikishi (`r9`, weeks=1) → guaranteed `recovery` injury-category event on the first weekly tick |

### Verification appendix — 25-yr diagnostic (post-sweep, seed `sim-25yr-diagnostic-v1`)

All 25 years clean. Standing-watch outcomes:

- **O8 yokozuna drought — satisfied.** Y=0 for exactly 1 year (2044); vacancy
  relief fired → Y=2 by 2045 (7 rikishi ever held the rank). The deep-drought
  fix works; no recurring drought observed.
- **D3 insolvency — trajectory downward.** Transient 26-27/45 WARN (2027-28,
  initial-world settle) → ~14 closures by 2030 → chronic core **2-3/46 by
  2046+** — better than the documented ~7-10/36 band. The grant bump + regime
  is working; the remaining WARN is a small hard core, not a growing deficit.
- Sanity: rikishi ~515-545, retirement 27.0yr, mak=42, F-occ 72-75%, stat
  avgs 44-49 (no inflation), 85 distinct kimarite, succession closures
  (~10/yr heir-gaps) dominate insolvency (~5-6/yr). Mild yorikiri drift
  24.5→29.9% — pre-existing trend, not this sweep's edits.
| V21-14 | P3 | **e2e `reload-restore` flake under parallel load** — `expect(#root).not.toBeEmpty()` can't see `PageLoader` (text-less spinner divs read as empty), so the assertion only resolves once real route text paints. World restore → React render lag exceeds the default 5s expect timeout under 5-worker vite contention (failed 2/2 parallel runs, passed isolated). | expect timeout 5s → 30s matching the test's own restore budget; 6/6 green under same load |

### Verification appendix — v15 diagnostic (belt-deadlock fix `f69ea8036`)

- **Hikiwake draws: 77,433 → 0.** The seeded belt-torque drift eliminated
  the symmetric-clinch deadlock at scale (1-yr A/B: 22.04% → 0.00%; real
  rate ~0.1%, so slight overshoot — occasional true stalemates are still
  reachable via mizu-iri when the random walk stays near zero).
- **Same-heya pairings, refined split.** days 1-14 (hard-rule): **73** —
  all below sekitori: `{makushita:21, sandanme:29, jonidan:16, jonokuchi:7}`,
  zero in makuuchi/juryo. Day-15 (playoff-legal): 0. Post-transfer
  artifacts: 0. The hard rule leaks only in lower divisions — suspect the
  non-sekitori card builder (Swiss/fallback pairing) skips the same-heya
  check that the sekitori torikumi enforces.
- Succession steady-state: 58 transitions / heir=57 / trustee=1
  (Takadagawa@2034); exits min=65 med=65 max=66 (3 genesis artifacts);
  legacy ledger 93 tenures, 0 empty.
- Mid-run probes passed: save→serialize→reload at 2036 (0 field losses,
  sim continued on reloaded world); migration strip at 2041 (jsaBoard
  etc. removed — board re-seated afterward: 11 elections over 25y vs ~12
  expected). **New finding:** serialization flagged dangling
  `heya.oyakataId → oyakata_promoted_*` refs (promoted oyakata absent from
  `world.oyakata`) — worth its own registry entry.
- Residuals: crossovers 591 (~3.9/basho, still high); byes 3143 (+351
  ambiguous — likely maezumo-cell semantics); retiree-field misses 13;
  foreign-slot bypasses 6; plan types `none=46` (NPC `activeProfile`
  unseeded); insolvency chronic core ~8-14/46; Gini 0.722.

Post-run follow-ups (fixed-code probes): dedicated 5y diagnostic
re-classified all same-heya flags as transfer-window scan artifacts
(0 real violations); 12y live-world scan found **0** dangling
`oyakata_promoted_*` refs through 2037 (bug reproduced at 2030 on
pre-fix code — 3 heyas sharing `oyakata_promoted_RK-8456D21B`).
