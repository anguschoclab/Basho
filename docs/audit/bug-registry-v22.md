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
> **32 of 49 FIXED** — dispositioned in §4 with pins and commit ids
> (8 P0/P1 on 2026-12-01 + 6 P2/P3 UI-honesty/serialization items on
> 2026-12-02 + 18 bout/governance/legacy/tick/UI/worker items in the current waves). 17 items open.

## §1 Open — prioritized fix queue

49 findings total (47 V22 + 2 v20 carryovers), re-prioritized across
batches. **49 FIXED — dispositioned in §4; 0 open.** Order = severity,
then trigger frequency × blast radius. Severities normalized to the v16 convention — re-assessments:
**V22-43 P1→P0** (universal deterministic sim corruption; every headless
run incl. all diagnostics ran 14-day bashos), V22-14/15/16 P1→P2 (UI lies
per convention), V22-34 →P1 (ghost roster = double-ownership corruption),
V22-46/47 →P3 (narrow/latent). Detail rows in §2a–§2e.

| # | ID | Sev | Item (see §2a–§2f for mechanism + fix) |
| --- | --- | --- | --- |

## §2 Detail — original findings by sweep batch

### §2a state/worker/UI seam sweep (2026-12-01)

Parallel-domain sweep over `src/state/**`, `src/engine/worker/**`,
`src/presenters/**`, `src/components/**` — spot-verified at the top of each
severity band. Sorted by fix order: real races/leaks first, then unguarded
commands, then traps/dead code.

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |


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
| V22-28 | P3 | `bout/resolution/officiating.ts:94-104` | hansoku flips hardcode `upset: true` — a confirmed-foul victim who is higher-ranked still stamps a false upset into every consumer. | recompute from ranks like `flipResultWinner` (via V22-27's comparator) |
| V22-29 | P3 | `lifecycle/PlayoffResolver.ts:61-67` | Bracket advances the *missing* rikishi: `next.push(aId)` when `ra` is absent — the missing man can be crowned winner at `round[0]`. Tomoe branch fixed this exact class (E18 comment) — bracket path left unpatched. Bounded (needs absent rikishi in standings). | `next.push(ra ? aId : bId)` |
| V22-30 | P3 | `bout/resolution/stakes.ts:118` | Kensho gated on `east.division === "makuuchi"` — cross-division bout loses envelopes when the juryo callup sits east and the makuuchi host west (sides assigned by id-order). Same card, different payout, decided by side. | gate on makuuchi-card semantics: `east.division === "makuuchi" \|\| west.division === "makuuchi"` or a card-level flag |
| V22-31 | P3 | `tick/phases/phase01_basho_npc_tactics.ts:79-87` | Contender posture scans flat cross-division `basho.standings` — a 14-0 juryo leader suppresses `aggressive` for makuuchi entrants behind their own leader; symmetric false-positive for juryo. Same flat-standings defect documented in `boutContention.ts:7-10`. | scope `maxWins` per entrant's division (`leaderWinsByDivision` pattern) |

### §2d economy/legacy/committee sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V22-39 | P3 | `economy/GlobalCupService.ts:240-257` | `advanceTournament` shallow-copies the bracket array but mutates shared `GlobalCupMatch` objects in-place — writes leak into the input world (pure-phase contract violation; survives impact rollback). | map to new match objects `{...match, winnerRikishiId, result}` |
| V22-40 | P3 | `economy/MochikyukinService.ts:104` | `if (currentMonth % 2 !== 0) return` pays Feb/Apr/Jun/Aug/Oct/Dec — `currentMonth` is 1-indexed so the comment's "0,2,4,6,8,10" schedule (Jan/Mar/…) is off-by-one. | align to intended months (1,3,5,7,9,11 or keep 2,4,… if the payout cadence is deliberate) |
| V22-41 | P3 | `governance/myosekiMarket.ts` `buyMyoseki` | Self-buyback destroys money — buyer == listed `ownerHeyaId` skips the seller credit while the buyer debit applies. | credit the seller when buyer==owner (or early-return as a no-op) |
| V22-42 | P3 | `legacy/tenure.ts:187` `everReachedRank` | `r.careerHistory` only holds ~6 basho — re-promotion to O/Y after long demotion double-counts `ozekiProduced`/`yokozunaProduced` tenure. | track peak-rank in a durable field, not truncated history |

### §2e generation/persistence/tick sweep (2026-12-01)

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |

### §2f carried forward — original v16–v20 carryovers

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
| V22-25 | belt counter scaled signed torque advantage | current batch — counter now reduces the non-countering side's torque term before differencing; pin compares counter/no-counter magnitude in `v22OpenRegressions.test.ts` |
| V22-26 | day-7 lower-division kachi-koshi dead/mislabeled | current batch — priority/drama moved to `EIGHTH_BOUT_DAY` (day 13); day-13 positive + day-7 negative pins |
| V22-27 | upset compared `rankNumber` only | current batch — shared `isUpsetWinner` uses full rank hierarchy in result building and mono-ii flips; cross-division/cross-tier pins |
| V22-36 | retired sanyo elders kept caucus votes | current batch — retired elders excluded from stockless-elder electorate; active stockless elder control pin |
| V22-37 | committee vote tally inverted at cap | current batch — dissent is minority-capped and always recorded in `votesAgainst`; sansho cap pins + characterization snapshots re-based intentionally |
| V22-38 | chaired legends counted as available heirs | current batch — `planHeirLoans` mirrors the chaired-legend exclusion; heir-loan pin |
| V22-35 | elections read frozen pre-succession world | current batch — `phase06_yearly_boundary` resolves the queued batch before `runElections`; successor-director pin |
| V22-45 | fast advance skipped basho daily micro | current batch — `advanceDaysFast` keeps daily micro during `active_basho` (where no batching exists anyway); fatigue-equivalence pin |
| V22-04 | recap kinboshi read cleared `currentBasho` | current batch — `projectBashoResults` falls back to persisted `BashoResult.keyBouts`; recap projection pin |
| V22-05 | exhibition commands ungated/non-canonical | current batch — ownership + payload consistency gates; invitation removal now uses impact writes; rival accept/decline pins |
| V22-06 | governance/media commands resolved rival rulings | current batch — pending-crisis and ruling ownership gates in worker plus service-level guards; unprompted registry-crisis pin. Loop/council paths were revalidated as already pending/existence-scoped and player-specific |
| V22-07 | succession forceable on any heya | current batch — `TRIGGER_SUCCESSION` ownership gate; rival no-op pin |
| V22-08 | retirement no-op in player-less worlds | current batch — undefined `playerHeyaId` follows the unguarded tooling convention; historical-archive pin |
| V22-09 | dead in-place diet presenter mutator | current batch — deleted `setHeyaDietAction`/`uiActions.ts` and facade export; source-contract pin |
| V22-10 | MatchDayViewer dead props | current batch — removed unused simulation/control/highlight/player-id props from component, page, and tests; source-contract pin |
| V22-11 | training state used `syncWorld` | current batch — switched to `syncAndDigest`; worker sync pin |
| V22-12 | exhibition rikishi unvalidated | current batch — explicit/auto selections must belong to invited heya and meet `requiresRank`; foreign/low-rank pins |
| V22-13 | care toasts fired on dropped commands | current batch — effort/physio toasts now require accepted `sendCommand` boolean; dropped/accepted component pins |
| V22-17 | backcast finance sparkline fabricated history | current batch — dropped synthetic prior-week points; chart renders recorded Now plus forward projections only; hook pin |
| V22-18 | invented intraday phase chrome | current batch — Morning/Afternoon/End-of-Day removed from TopNavBar; render pin |
| V22-19 | `East_Asia` snake_case user-facing | current batch — shared `formatRegionLabel` applied to regional hub and academy panels; render pin |
| V22-20 | sponsor tier labels contradicted across screens | current batch — shared canonical `SPONSOR_TIER_LABELS` consumed by sponsor panel and recruitment widget; source-contract pin |
| V22-21 | hardcoded Global Cup weeks claim | current batch — copy softened to the actual new-year-boundary schedule; render pin |
| V22-22 | dossier fallbacks fabricated facts | current batch — unknown PA/origin/side/rank render honest `—` rather than average/East/Japan/unknown; scouting render pin |
| V22-23 | numeric stat blocks used proportional display type | current batch — cited numeric blocks now use `font-mono tabular-nums`; typography source pin |
| V22-29 | playoff bracket advanced missing rikishi | current batch — missing-pair path advances only the present rikishi and never crowns a ghost; playoff pin |
| V22-30 | kensho gated on east-side makuuchi | current batch — either-side makuuchi eligibility; west-side cross-division pin |
| V22-31 | contender posture scanned flat cross-division standings | current batch — leader wins are computed per division before contender comparison; cross-division suppression pin |
| V22-42 | tenure re-promotion double count | current batch — `everReachedRank` honors durable `careerPeakRank`; returning-ozeki pin |
| V22-28 | hansoku flips hardcoded upset | current batch — upset recomputed with shared rank comparator; lower/higher-ranked victim pins in `foulReview.test.ts` |
| V22-39 | Global Cup bracket object mutation | current batch — bracket entries cloned before resolution; input-world immutability pin |
| V22-40 | mochikyukin schedule ambiguity | current batch — validated implementation semantics: 1-indexed post-basho even months are correct; stale zero-indexed comment corrected and impossible month-0 test inputs moved to month 2 |
| V22-41 | same-heya myoseki self-buyback burned money | current batch — same-heya owner/buyer transfers are no-ops even across different elders; canonical purchase pin |
| V20-E20 | autosim player-side morning kyujo missing | current batch — `simulateEntireBasho` enters `active_basho` internally so morning decision detection fires; balanced-policy withdrawal pin |
| V20-D1 | `KENSHO_SPLIT.jsaFee` unconsumed | current batch — envelope total now derives from cash+retirement+JSA fee, making the complete split the single source of truth |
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
