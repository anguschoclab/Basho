# Bug Registry — v22 Deep-Dive

> Live registry. 47 fresh findings from the 2026-12-01 parallel five-domain
> sweep (state/worker/UI seam, UI honesty, bout/lifecycle, economy/governance,
> generation/persistence/tick) + 2 v20 carryovers.
>
> **Supersedes:** `bug-registry-v21.md` — archived to
> `docs/audit/archive/bug-registry-v21.md` (2026-12-01); all v21 items landed
> (its §6 verification: 1175 files / 11109 tests green, gates clean).
> Older registries are frozen history.
>
> Severity (v16 convention): **P0** data loss/corruption/player-visible
> breakage · **P1** incorrect simulation semantics · **P2** UI lies/dead
> controls · **P3** debt/latent.
>
> **14 of 49 FIXED** — dispositioned in §4 with pins and commit ids
> (8 P0/P1 on 2026-12-01 + 6 P2/P3 UI-honesty/serialization items on
> 2026-12-02). 35 items open.

## §1 Open — prioritized fix queue

49 findings total (47 V22 + 2 v20 carryovers), re-prioritized across
batches. **14 FIXED — dispositioned in §4 (8 P0/P1 on 2026-12-01, plus
V22-14/15/16/03/46/47 on 2026-12-02); 35 open below.** Order = severity,
then trigger frequency × blast radius. Severities normalized to the v16 convention — re-assessments:
**V22-43 P1→P0** (universal deterministic sim corruption; every headless
run incl. all diagnostics ran 14-day bashos), V22-14/15/16 P1→P2 (UI lies
per convention), V22-34 →P1 (ghost roster = double-ownership corruption),
V22-46/47 →P3 (narrow/latent). Detail rows in §2a–§2e.

| # | ID | Sev | Item (see §2a–§2f for mechanism + fix) |
| --- | --- | --- | --- |
| 1 | V22-25 | P2 | Counter-tactic scales *signed* torque advantage — amplifies opponent when counterer is behind |
| 2 | V22-37 | P2 | Committee vote tally inverts at discretion cap — every sansho decision records "0–5" |
| 3 | V22-27 | P2 | `upset` compares `rankNumber` only — phantom/missed upsets on cross-division & cross-tier bouts (~3.9 crossovers/basho) |
| 4 | V22-35 | P2 | `runElections` reads frozen pre-succession world — dead tenure writes, board seat dangles 2 years |
| 5 | V22-36 | P2 | Retired sanyo elders keep a permanent caucus vote — electorate inflates monotonically |
| 6 | V22-26 | P2 | Day-7 kachi-koshi branch dead (decisive day is 13) — mislabels 3-0 leaders, real 3-3 decider gets nothing |
| 7 | V22-45 | P2 | `advanceDaysFast` skips daily micro-phases on every basho day — "advance 7" diverges from 7×"advance 1" mid-basho |
| 8 | V22-38 | P2 | `hasQualifiedHeir` lacks chaired-legend exclusion — stable folds when a real borrowed heir existed |
| 9 | V22-04 | P2 | `projectBashoResults` kinboshi always empty at recap (reads cleared `currentBasho`) |
| 10 | V22-17 | P2 | Backcast sparkline fabricates 7/9 history points, clamps negatives to 0 |
| 11 | V22-18 | P2 | Invented day-phase chrome (Morning/Afternoon/EoD cycling across days) |
| 12 | V22-19 | P2 | `East_Asia` snake_case rendered verbatim on World Circuit hub |
| 13 | V22-20 | P2 | Sponsor tier labels contradict across screens (T4 "Major" vs "Premier") |
| 14 | V22-21 | P2 | Hardcoded "begins weeks 10-11" claim vs actual year-boundary init |
| 15 | V22-22 | P2 | `?? "average"`/`"East"`/`"Japan"` fallbacks fabricate dossier facts in fog-of-war UI |
| 16 | V22-05 | P3 | `ACCEPT/DECLINE_EXHIBITION` ungated + resolveImpacts bypass (latent — crafted commands only) |
| 17 | V22-06 | P3 | `HANDLE_MEDIA_EVENT` + id-keyed governance commands resolve rulings addressed to rival heyas |
| 18 | V22-07 | P3 | `TRIGGER_SUCCESSION` fires for any heya |
| 19 | V22-12 | P3 | `acceptExhibitionCmd` validates neither `rikishiId` ownership nor `requiresRank` |
| 20 | V22-30 | P3 | Kensho gated on east-side makuuchi — cross-division payout differs by side assignment |
| 21 | V22-39 | P3 | `advanceTournament` mutates world-owned `GlobalCupMatch` objects in place |
| 22 | V22-31 | P3 | Contender posture scans flat cross-division standings |
| 23 | V22-28 | P3 | Hansoku flips hardcode `upset: true` even for higher-ranked victims |
| 24 | V22-29 | P3 | Playoff bracket advances the *missing* rikishi |
| 25 | V22-13 | P3 | CareControls toast fires on dropped mid-tick commands |
| 26 | V22-11 | P3 | `SET_TRAINING_STATE` uses `syncWorld` not `syncAndDigest` |
| 27 | V22-09 | P3 | `setHeyaDietAction` in-place mutation on shared world (zero call sites — delete) |
| 28 | V22-10 | P3 | `MatchDayViewer` dead props masquerade as live wiring |
| 29 | V22-08 | P3 | `retireRikishiCmd` no-ops entirely when `playerHeyaId` undefined |
| 30 | V22-23 | P3 | Numbers set in `font-display` not mono/tabular-nums (design-bible §3.3) |
| 31 | V22-40 | P3 | Mochikyukin payout months off-by-one vs commented schedule |
| 32 | V22-41 | P3 | Myoseki self-buyback destroys money (buyer == seller) |
| 33 | V22-42 | P3 | Tenure `everReachedRank` double-counts on re-promotion (truncated `careerHistory`) |
| 34 | V20-E20 | P3 | Autosim player-side morning-kyujo missing (carryover) |
| 35 | V20-D1 | P3 | `KENSHO_SPLIT.jsaFee` defined-but-unconsumed (carryover) |

## §2 Detail — open findings by sweep batch

### §2a state/worker/UI seam sweep (2026-12-01)

Parallel-domain sweep over `src/state/**`, `src/engine/worker/**`,
`src/presenters/**`, `src/components/**` — spot-verified at the top of each
severity band. Sorted by fix order: real races/leaks first, then unguarded
commands, then traps/dead code.

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |

| V22-04 | P2 | `presenters/projections/eventProjections.ts:84-97` | **`projectBashoResults` kinboshi always empty at recap** — reads `world.currentBasho?.matches` but runs post-END_BASHO where `currentBasho` is cleared (`banzuke/publish/snapshot.ts:104`); sibling `keyBouts.ts:77` has the `summary?.matches ?? currentBasho?.matches` fallback this lacks. KinboshiCard renders "No kinboshi" after real kinboshi bashos. | add the same `summary?.matches` fallback |
| V22-05 | P3 | `worker/commands/meta.ts:26-63, 159-167` | **`ACCEPT_EXHIBITION`/`DECLINE_EXHIBITION`: no ownership gate + resolveImpacts bypass** — `pendingExhibitions` holds NPC invitations; neither handler checks `invitation.heyaId === playerHeyaId` (`cmd.heyaId` exists in the payload but is unused — dead field). A crafted command resolves/removes a rival's invitation; accept auto-selects *that heya's* top rikishi. Both also mutate via raw `rt.world = {…pendingExhibitions}` spread instead of `builder.updateWorldField` (the canonical path NPC code uses at `agents.ts:318`). | gate on `invitation.heyaId === playerHeyaId`; route the removal through `updateWorldField("pendingExhibitions", …)` |
| V22-06 | P3 | `engine/media/MediaEventService.ts:97-131` via `worker/commands/governance.ts:64-70` | **`HANDLE_MEDIA_EVENT` + id-keyed governance commands resolve rulings addressed to rival heyas** — `targetHeyaId = ruling.heyaId ?? playerHeyaId` stamps the player's choice onto NPC rulings (adjusts their pressure/heat). Same unguarded class for `RESOLVE_CRISIS`, `RESOLVE_LOOP_DECISION`, `ISSUE_RULING`, `VOTE_COUNCIL_MOTION` — no existence/pending or ownership checks. Latent today (UI only lists player rulings) but the V21-04 gate convention should cover them. | same early-return gates as V21-04 |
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

### §2b UI honesty sweep (2026-12-01)

`ui-honesty-audit` categories A–E over `src/components/**` +
`src/presenters/**`. Design-bible §16.x "Data Integrity — No Fabricated
Chrome" is the written rule; `docs/audit/design-violations.csv` is empty,
so all of these slip past the linter. Sorted: fabricated values (A/B)
before mislabels (D) before legibility (E).

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |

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

### §2c bout/matchmaking/lifecycle sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-25 | P2 | `bout/physics/tickBeltBattle.ts:109-123` | **Counter-tactic scales the signed torque advantage** — `torqueAdvantage *= 1±R` on the differential amplifies the *opponent* when the counterer is behind (east, adv<0 → more negative) or erodes his own lead (west, adv<0 → \|adv\| shrinks). Push-battle's `COUNTER_FORCE_REDUCTION` reduces the opponent's force term correctly; the belt version was mirrored onto the signed differential. Belt-counter rikishi get no defensive value — sometimes negative. | reduce the non-countering side's torque term before differencing (mirror push impl) |
| V22-26 | P2 | `matchmaking/LowerDivisionSwiss.ts:139-159, 255-267` | **Day-7 kachi-koshi logic dead/misfiring — decisive day is 13** — lower divisions fight odd days 1-13; on day 7 a `3-3` record can't exist (only 3 bouts played) so the intended decider branch is dead; `bucketMap.get(3)` actually grabs the 3-0 leaders and mis-pairs/mislabels them `kachi_koshi_priority`. The real 3-3 decider on day 13 gets nothing. | `day === EIGHTH_BOUT_DAY` (13) or parameterize by division record target |
| V22-27 | P2 | `bout/physics/resultBuilders.ts:83-85` + `bout/resolution/monoiiVerdict.ts:87` | **`upset` compares `rankNumber` only** — wrong on cross-division callups (makuuchi M16 beating juryo J3 → `16>3` → phantom upset) and cross-tier same-number (M1 beating Y1 → `1>1` → never flagged). `compareRanks`/`toRankPosition` exist nearby (PlayoffResolver). `upset` feeds career metrics, narrative routing, marquee gates. | full rank-position comparison (division-aware on cross-division bouts) |
| V22-28 | P3 | `bout/resolution/officiating.ts:94-104` | hansoku flips hardcode `upset: true` — a confirmed-foul victim who is higher-ranked still stamps a false upset into every consumer. | recompute from ranks like `flipResultWinner` (via V22-27's comparator) |
| V22-29 | P3 | `lifecycle/PlayoffResolver.ts:61-67` | Bracket advances the *missing* rikishi: `next.push(aId)` when `ra` is absent — the missing man can be crowned winner at `round[0]`. Tomoe branch fixed this exact class (E18 comment) — bracket path left unpatched. Bounded (needs absent rikishi in standings). | `next.push(ra ? aId : bId)` |
| V22-30 | P3 | `bout/resolution/stakes.ts:118` | Kensho gated on `east.division === "makuuchi"` — cross-division bout loses envelopes when the juryo callup sits east and the makuuchi host west (sides assigned by id-order). Same card, different payout, decided by side. | gate on makuuchi-card semantics: `east.division === "makuuchi" \|\| west.division === "makuuchi"` or a card-level flag |
| V22-31 | P3 | `tick/phases/phase01_basho_npc_tactics.ts:79-87` | Contender posture scans flat cross-division `basho.standings` — a 14-0 juryo leader suppresses `aggressive` for makuuchi entrants behind their own leader; symmetric false-positive for juryo. Same flat-standings defect documented in `boutContention.ts:7-10`. | scope `maxWins` per entrant's division (`leaderWinsByDivision` pattern) |

### §2d economy/legacy/committee sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-35 | P2 | `tick/phases/phase06_yearly_boundary.ts:77,94` + `governance/elections.ts:148-151,227-255` | **`runElections` reads frozen world after succession merges** — phase06 queues succession writes at :77 then elections at :94 on the pre-merge world: `bumpTenure` credits the removed predecessor (dead write), `directors[].oyakataId` records the retired oyakata → `jsaBoard` dangles for 2 years, `chairmanScore` credits the outgoing master. | run elections on the resolved base (`successionBase` pattern) or reorder before the succession check |
| V22-36 | P2 | `governance/elections.ts:73-80` + `legacy/DynastyService.ts:120-127` | **Retired sanyo elders keep a permanent caucus vote** — `expireSanyoAdvisors` stamps `retirementYear` but the entity stays in `world.oyakata` forever (by design, advisory to 70); `computeClanElectorate` never filters retirement → every emeritus adds a permanent stockless vote on top of his successor's. Electorate inflates monotonically. | `if (!holders.has(o.id) && !o.retirementYear)` |
| V22-37 | P2 | `committee/committee.ts:142-154` | **Vote tally inverts at the discretion cap (E8 residual)** — at `\|bounded\|=cap`, `dissent=size`: `bounded=+cap` → `votesFor=0` ("0–23", the exact E8 pathology) on a maximally-positive adjustment; `bounded=-cap` → unanimous support for a maximally-negative decision. Concrete hit: `SANSHO_COMMITTEE` (cap 1) records "0–5" on every sansho with merits>0. | `votesFor = spec.size - dissent` unconditionally (dissenters always in `votesAgainst`), or define semantics and key the tally to the subject's outcome |
| V22-38 | P2 | `legacy/heirLoans.ts:100-102` + `legacy/DynastyService.ts:321-324,375-381` | **`hasQualifiedHeir` lacks the chaired-legend exclusion** — `findEligibleSuccessors` excludes retirees already seated as oyakata (`chairedRikishiIds` — the multi-heya re-pick fix) but its mirror check in `planHeirLoans` doesn't: a chaired Y/O legend counts as "qualified heir" → loan skipped → boundary refuses the chaired legend → stable falls to trustee/fold when a real borrowed heir existed. | same `chairedRikishiIds` exclusion in the `hasQualifiedHeir` loop |
| V22-39 | P3 | `economy/GlobalCupService.ts:240-257` | `advanceTournament` shallow-copies the bracket array but mutates shared `GlobalCupMatch` objects in-place — writes leak into the input world (pure-phase contract violation; survives impact rollback). | map to new match objects `{...match, winnerRikishiId, result}` |
| V22-40 | P3 | `economy/MochikyukinService.ts:104` | `if (currentMonth % 2 !== 0) return` pays Feb/Apr/Jun/Aug/Oct/Dec — `currentMonth` is 1-indexed so the comment's "0,2,4,6,8,10" schedule (Jan/Mar/…) is off-by-one. | align to intended months (1,3,5,7,9,11 or keep 2,4,… if the payout cadence is deliberate) |
| V22-41 | P3 | `governance/myosekiMarket.ts` `buyMyoseki` | Self-buyback destroys money — buyer == listed `ownerHeyaId` skips the seller credit while the buyer debit applies. | credit the seller when buyer==owner (or early-return as a no-op) |
| V22-42 | P3 | `legacy/tenure.ts:187` `everReachedRank` | `r.careerHistory` only holds ~6 basho — re-promotion to O/Y after long demotion double-counts `ozekiProduced`/`yokozunaProduced` tenure. | track peak-rank in a durable field, not truncated history |

### §2e generation/persistence/tick sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-45 | P2 | `tick/tickDaily.ts:416` + `tickDaily.ts:540` | **`advanceDaysFast` skips daily micro-phases on every basho day** — `daysUntilPhaseTransition` returns 1 during `active_basho` so `safeBatch=1` → every tournament day skips `phase01_daily_micro` (condition decay, fatigue recovery, diet effects) — consumers feed bout physics (`conditionMultiplier`, fatigue→torque), so "advance 7" mid-basho produces different bout outcomes than 7×"advance 1"; skipped losses are permanent. | keep `phase01_daily_welfare`'s condition/fatigue step during `active_basho` (or accept + document the divergence) |

### §2f carried forward — re-verified OPEN (from v16–v20)

| Orig | Sev | Location | Bug (verified) |
| --- | --- | --- | --- |
| V20-E20 | P3 | `simulation/TournamentSimulator.ts:96-101` | Autosim has NPC morning-kyujo but no player-side equivalent — player entrants compete injured while tick-mode resolves `kyujo_decision` (dev tooling, bounded). |
| V20-D1 | P3 | residue: `KENSHO_SPLIT.jsaFee` field (`constants/engine/economic.ts:43`) | All listed exports now gone (`ALL_COMMITTEES`, `YDC_COMMITTEE`, `RING_DIAMETER_METERS`, milestone kinds — 0 refs). Sole sliver: `jsaFee` field defined but unconsumed outside the jsaCanon shape test. |

## §3 Systemic notes — recurring defect classes seen across sweeps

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

## §4 Dispositioned — verified RESOLVED this pass (do not re-open)

| ID | Item | Proof |
| --- | --- | --- |
| V22-43 | tick-driven basho start never schedules Day 1 | `bbd2bb479` — `ensureRollingTorikumi` merged in preflight (BashoManager:68 mirror); pin `v22Regressions.test.ts` RED 0 day-1 matches → GREEN |
| V22-32 | `runElections` after every basho | `d048dcb7b` — entry deleted from `runPostBashoResolution`; phase06 biennial covers both paths; not-called pin in `SimulationRunner.test.ts` |
| V22-24 | san'yaku allowance zeroed by patronage | `ba8c21904` — progressive resolution chain in `concludeBasho.ts`; pin RED exactly 50k dropped |
| V22-44 | jungyo stale economics spread | `e7606b3c6` — live `getRikishi` reads + local fatigue accumulator; pin RED 20k vs live 115k |
| V22-33 | ichimon bailout mints from deleted heya | `d2208144b` — deletedEntities Set gates receiver + benefactor in `escalateDistressRescue`; pin RED debited dead heya to 70M |
| V22-34 | heir-loan ghost roster resurrection | `9345c968d` — queued `heyaUpdates.rikishiIds` reads in `planHeirLoans`; pin RED `[heir-1]` double-owned |
| V22-01 | mid-tick save-load race | `0eaca18da` — `uiRevRef` + stale-drop gate in `onWorldUpdated` (drop when uiRev > lastSynced); pin RED reverted 2099→2001 save in `v22WorkerLoadSync.test.ts` |
| V22-02 | sync commands dropped mid-tick | `c8b7b0f19` — `SYNC_WORLD` action (rev bump, no phase reset) + `syncWorld()` context; import → `loadWorldDirect`, drift toggle → `updateWorld`+`syncWorld`; reducer + retry pins |
| V22-14 | fabricated attendance chrome | `5fb59f595` — stat removed from `PastBashosTab`; render pin `PastBashosTab.test.tsx` RED "Attendance"/"Full House" present → GREEN absent |
| V22-15 | fake founding year from id slice | `5fb59f595` — conditional `foundedYear` render (hidden when absent) + genesis backfill: pure function of name/stature band, zero rng draws, seed-independent (`foundingYearForGenesisStable`); pins in `HeyaPreview.test.tsx` + `rosterTargets.test.ts` |
| V22-16 | absolute week mislabeled as countdown | `5fb59f595` — `weeksRemaining = expiresAtWeek - world.week` on the DTO, card renders true countdown ("Expires this week" at 0); expired dead letters filtered in `projectExhibitions`; sibling panel aligned |
| V22-03 | queue counts rival/expired invitations | `5fb59f595` — `actionQueue` counts only player-heya live invitations (`heyaId` + `expiresAtWeek >= world.week`, the engine dead-letter rule); boundary/expired/rival pins in `actionQueue.test.ts` |
| V22-46 | `reenteredOnDay` never serialized | `5fb59f595` — added to `SerializedBashoState` + codec both directions; save version 1.7.0 (zero-backcompat); round-trip pin in `kinboshiSerialization.test.ts` |
| V22-47 | matchmaking favor leaks past day 1 | `5fb59f595` — **mechanism corrected on implementation**: consumption was never dropped (day-1 scheduling only happens at basho start where both paths `builder.merge()` the torikumi impact, and merge preserves undefined-valued keys); the real defect was missing expiry for unconsumed favors (all-kyujo/maezumo requester, late purchase). Fix: `advanceBashoDay` clears the override before day-2 scheduling (covers tick + interactive paths) + `matchmakingOverride` added to `PASSTHROUGH_FIELDS` for the tick path; hardened by refusing `matchmaking_avoid` purchases during `active_basho` in `PoliticalFavorsService` (provably-worthless spend for player and NPC). Pins in `phase01_basho_bouts.test.ts`, `morningOfDay.test.ts`, `GovernanceService.test.ts` |

## §5 Implementation status (2026-12-02 — second batch landed)

6 P2/P3 items implemented test-first (17 RED-verified pins across 10 test
files before any production edit) in commit `5fb59f595`:

| Item | Fix |
| --- | --- |
| V22-14 (P2) | fabricated attendance stat removed from PastBashosTab |
| V22-15 (P2) | conditional foundedYear render + RNG-free genesis backfill (pure hash of name/band, non-overlapping band ranges) |
| V22-16 (P2) | weeksRemaining countdown on ExhibitionInvitationDTO; dead-letter filtering in projectExhibitions |
| V22-03 (P2) | actionQueue counts player-heya live invitations only |
| V22-46 (P3) | reenteredOnDay in SerializedBashoState + codec; save version 1.7.0 |
| V22-47 (P3) | advanceBashoDay expiry before day-2 scheduling + PASSTHROUGH_FIELDS re-export + active_basho purchase gate |

### Verification (2026-12-02 batch)

- `bun run type-check` — clean
- `bun run test` — 1181 files / 11,172 tests green
- `docs/audit/test-timings.json` regenerated (new PastBashosTab file)
- determinism double-run — byte-identical at basho horizon (22.5MB);
  genesis backfill consumes zero rng draws by construction
- eslint clean on all touched files; function-length gate satisfied by
  hoisting PASSTHROUGH_FIELDS to module scope

## §5a Implementation status (2026-12-01 — top 8 landed)

All 8 P0+P1 items implemented test-first (RED-verified pins before production
edits) in `tests/unit/engine/consolidation/v22Regressions.test.ts` +
`tests/unit/state/v22WorkerLoadSync.test.ts`:

| Item | Commit | Fix |
| --- | --- | --- |
| V22-43 (P0) | `bbd2bb479` | `ensureRollingTorikumi` merged in phase00 preflight transition (BashoManager:68 mirror) |
| V22-32 | `d048dcb7b` | `runElections` removed from `runPostBashoResolution`; phase06 biennial covers both paths |
| V22-24 | `ba8c21904` | progressive resolution chain allowance→patronage→mochikyukin in concludeBasho |
| V22-44 | `e7606b3c6` | live `getRikishi` reads + local fatigue accumulator in simulateExhibitionBasho |
| V22-33 | `d2208144b` | deletedEntities Set gates receiver + benefactor in escalateDistressRescue |
| V22-34 | `9345c968d` | queued `heyaUpdates.rikishiIds` reads in planHeirLoans |
| V22-01 | `0eaca18da` | `uiRevRef` + stale-drop gate in onWorldUpdated |
| V22-02 | `c8b7b0f19` | `SYNC_WORLD` action + `syncWorld()` context; import→`loadWorldDirect`, drift toggle→`updateWorld`+`syncWorld` |

### Verification

- `bun run type-check` — clean
- `bun run test` — 1180 files / 11,147+ tests green (`test-timings.json`
  regenerated for the two new files, `e1ff222bf`)
- determinism double-run — byte-identical at basho horizon (22.5MB) AND
  year horizon (35.2MB)
- 5-yr diagnostic re-baseline — bashos now fight 15 makuuchi bout-days
  (V22-43); all prior numbers were measured on 14-day bashos and are not
  comparable

### Re-baseline warning

**V22-43 invalidates every pre-2026-12-01 headless diagnostic** — all prior
25-yr numbers (rank distributions, earnings, promotion velocity, upset
rates) were measured on 14-day makuuchi tournaments.
