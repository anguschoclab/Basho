# Curator's Journal

## 2026-12-01 - rikishi.archetypeHistory is transition-only and veteran-gated

**Data:** `rikishi.archetypeHistory` ({archetype, year}[]), appended in `weeklyTraining` when the combat archetype drifts; read by bout narrative context (`narrative/context.ts`).
**Learning:** Entries fire once/year max and only for age ≥30 on stat-ratio drift (speedster→defensive/hybrid below 0.75 speed:power; oshi→hybrid at tech>1.25 & age≥33; giant→defensive below power 45 & age≥34). Sparse by design — a young world has ~none — so render only as a conditional section, never a permanent slot. Entries record *transitions* (the archetype adopted that year), not a per-year timeline; the current archetype is the last entry's value.
**Pattern:** The Combat tab's archetype card is the canonical surface for style-identity data. `resolveRegistryLabel("archetypes", id)` maps ids to display names (falls back to raw id). `rawRikishi` is already passed into the tab — raw-Rikishi fields need no presenter change. Also confirmed dead for UI: `rikishi.heyaHistory` (fills only via heir-loan transfers), `heya.governanceHistory` (declared, zero writers).

## 2026-10-30 - rikishi.agency.loyaltyBand

**Data:** `rikishi.agency` (RikishiAgencyState — satisfaction/restlessness/loyaltyBand), written weekly to ALL active rikishi by `phase01_week_rikishi_agency` (both weekly pipelines). `runAutoSim` returns `finalWorld` — it does NOT mutate the passed world; empirical checks must read `result.finalWorld`.
**Learning:** Verified populated on 1289/1289 rikishi after 1 basho (loyal 935 / wavering 307 / restless 47). The band is the engine's own player-safe label — surface it verbatim, matching the banded-stat philosophy. Fresh worlds have `agency === undefined` until the first weekly tick — always render the "—" empty case.
**Pattern:** Components may NOT import from `@/engine/npc/**` (eslint no-restricted-imports — only `@/engine/types` allowed). Derive the band type as `NonNullable<Rikishi["agency"]>["loyaltyBand"]`. Presenter-layer files may import engine internals freely.

## 2026-10-30 - Concurrent-agent hazard on this repo

**Data:** git history / working tree
**Learning:** A second Devin agent commits directly to `main` in this workspace and swept my feature files into its commit `0e3f24ac` mid-session. `git status` looked clean for my files because they were already committed. Check `git show HEAD:<file>` before assuming edits are uncommitted, and commit promptly.
**Pattern:** Workflow hazard, not a data pattern.

## 2026-10-30 - rikishi.divisionRecords

**Data:** `rikishi.divisionRecords` — per-division W-L ledger updated per bout in `boutResultApplier` and seeded at generation (`CandidateCareer`). Reconciles EXACTLY with `careerWins`/`careerLosses`: 0 mismatches across 1290 rikishi after 2 basho. ~1/3 of rikishi (fresh recruits) have all-zero records — filter zero-bout divisions + empty state.
**Learning:** Was typed+populated but zero UI hits. Safe verbatim surface — no derivation needed beyond W-L/win%.
**Pattern:** Repo-wide `lint:commit` hook fails on ANY uncommitted file (sibling agent's WIP blocked it) — targeted eslint on your own files first, then commit promptly.

## 2026-11-05 - careerHistory scope + sim-path data population _(from Lens, merged)_

**Data:** `rikishi.careerHistory` (CareerSnapshot[], capped at last 6 by `recordBashoPerformance`), `rikishi.history` (MatchResultLog[], rolling 500 via RIKISHI_BOUT_HISTORY_MAX)
**Learning:** careerHistory snapshots carry no heyaId and no historical record tracks roster membership — per-heya series are only honest as "current roster" aggregates. `rikishi.history` populates ONLY via the real tick path (`applyBoutResult` in phase01_basho_bouts / advanceDaysFast); `runAutoSim`/`TournamentSimulator` inject standings directly and produce ZERO bout logs. Empirical: 438/438 rikishi have history after one basho via advanceDaysFast; ~5/30 roster members per heya have careerHistory snapshots after 3 auto-sim basho (only rikishi in standings get snapshots; generated worlds don't back-fill).
**Pattern:** Verify series population on `advanceDaysFast` worlds for bout-level data, `runAutoSim` worlds only for publish-level data. careerHistory aggregation: group by `bashoId` (`${bashoName}-${year}`), order by `year*100+month`.

## 2026-11-05 - formatMetaTrends is not a per-basho series _(from Lens, merged)_

**Data:** `formatMetaTrends` in uiFormatters.ts → `world.meta` (tone/drift/globalKimariteStats)
**Learning:** The JSA Trends streamgraph maps the SAME current-era values onto each of the last 6 basho labels — meta history is yearly-only (`meta.history`), no per-basho series exists. The chart looks longitudinal but is a snapshot repeated. Not fabricated constants (reads real meta state), but don't treat it as a trend source.
**Pattern:** For genuinely per-basho world series, `world.history` (BashoResult[]) is the source; meta drift is year-scoped.

## 2026-11-05 - fusensho pollutes kimarite tallies _(from Lens, merged)_

**Data:** `MatchResultLog.kimarite` / `BoutResult.kimarite` can be `"fusensho"` (default win, opponent absent)
**Learning:** Wins-only tallies that don't filter `fusensho` will surface "fusensho" as a signature technique — it is not a technique. `calculateMostFrequentKimarite` now excludes it from numerator and denominator (chips get slightly truer percentages too). `hansoku` stays — real technique.
**Pattern:** Technique distributions must filter non-technique outcomes (`fusensho`, empty string); keep `hansoku`.

## 2026-11-05 - meta gates that bite on new test files _(from Lens, merged)_

**Data:** tests/unit/meta gates — `testTimingsBudget`, `factoryDiscipline`
**Learning:** Every new fast-suite test file MUST land in `docs/audit/test-timings.json` (`bun run test:timings -- fast`) or the timings gate fails. New test files may not define local entity factories (`LOCAL_FACTORY_RE` = makeWorld|makeRikishi|makeHeya|mockRikishi|mockHeya|makeMockWorld|makeMockHeya|createMockWorld|createWorld) — snapshot/DTO literal helpers like `snap()`/`bout()` are fine. Also: `mockRikishi` does NOT set `careerHistory` — read `r.careerHistory ?? []` in projections.
**Pattern:** New test file → timings baseline regeneration before commit. Components may NOT import `@/engine/**` except `@/engine/types*` + `@/engine/holiday` (blanket deny, not just npc) — all engine access via presenters.

## 2026-11-07 - academy developmentHistory is a cadence-gated staircase _(from Lens, merged)_

**Data:** `YouthProspect.developmentHistory` ({week, ability}[], rolling 52 via `applyWeeklyDevelopment`, surfaced through `projectYouthAcademy` → `YouthProspectDTO`)
**Learning:** Two structural quirks before plotting: (1) the phase runs ONLY in `offSeasonPipeline` — basho weeks append nothing, so the `week` axis has 2-4-week holes mid-basho; (2) `ability` is integer-quantized (gains only when `developmentPoints` crosses a 10-boundary), so the series is a staircase, not a curve — and it FREEZES once `ability >= potential` (early-return, no more entries). Also: headless verification needs `endBasho()` between basho — `advanceDaysFast` autonomous mode parks forever in `active_basho` (interactive termination by design), so off-season phases never fire.
**Pattern:** Stepwise integer series → `type="stepAfter"` on the Line (records hold until next reading — smoothing would invent values that never existed). Pair with a dashed `ReferenceLine` at the ceiling (`potential`) so "still climbing vs done" reads at a glance. Rendering test trick for jsdom: `vi.mock("recharts")` and replace `ResponsiveContainer` with a div that `React.cloneElement(child, {width, height})` — the real container injects dims into the child chart, so a plain wrapper renders 0×0 and `.recharts-line` never materializes.

## 2026-11-18 - rikishi.archetypeEvidence is dead telemetry; almanacRecord populates only on the player path

**Data:** `rikishi.archetypeEvidence` ({push,grapple,evade}×{success,fail}) — seeded at generation (`CandidateBuilder`), read+reset monthly by `tick/phases/monthly/training/archetypeDrift.ts`, but **never incremented anywhere** — counters sit at zero forever, so the oshi/yotsu drift branch can never fire. Do not surface it.
**Data:** `rikishi.almanacRecord` (`notableBouts`/`narrativeHighlights`/`promotionHistory`) — verified live: 439/439 active rikishi populated after 1 basho. BUT `runAutoSim`/`simulateEntireBasho` never calls `endBasho` → `runPostBashoResolution` → `runAlmanacNarrativeUpdate`, so autosim-verified worlds show `notableBouts` EMPTY (promotionHistory still fills via `BanzukePublisher` in the tick loop). Empirical check must use `simulateEntireBasho` + `endBasho` (the END_BASHO player path), not `runAutoSim` alone.
**Learning:** `narrativeHighlights` merges milestone echoes + one-line bout summaries — both already rendered richer by `MilestoneTimeline`/`NotableBouts` on the career tab; wiring it would show each moment 2-3×. `notableBouts[].narrativeLines` carry `[[rikishi:ID:Name]]` markers — render via `PbpLineText`, never raw.
**Pattern:** Before wiring a "dead" UI slot, verify the data populates through the REAL player flow (interactive basho → endBasho), not just the fast sim — the two paths maintain different state.

## 2026-11-18 - Two weight fields, and only the boring one is snapshotted _(from Lens, merged)_

**Data:** `rikishi.weight` (top-level physical kg) vs `rikishi.stats.weight` (combat stat); `CareerSnapshot.weight`
**Learning:** A "weight trajectory" chart looked ideal — WeightJourney ticks weekly toward a target and starvation shaves weight in welfare — but the two writers touch DIFFERENT fields. WeightJourney writes `stats.weight` (never snapshotted); `CareerSnapshot.weight` records `rikishi.weight`, which only moves via `phase01_daily_welfare` starvation. The snapshot series is flat for almost everyone → honest-but-useless chart, dropped.
**Pattern:** Before charting a snapshot field, grep which writers touch it AND which clone the type carries — `X` and `stats.X` are not the same series. careerHistory ordering: appended chronologically, `.slice(-6)`, newest LAST — the "newest-first" comment in useRikishiData is wrong; pick latest by `year*100+month`, never by position.

## 2026-11-18 - careerHistory gives a league-wide per-basho read _(from Lens, merged)_

**Data:** every rikishi's LATEST `careerHistory` snapshot (bashoId `${bashoName}-${year}`) grouped by `heyaId`
**Learning:** Empirical (advanceDaysFast + endBasho + publishBanzukeUpdate): 1134/1134 rikishi had a snapshot in the last completed basho — coverage is total on the real path. Maezumo fill-ins carry `heyaId: ""` (unattached by design) and must be skipped, not bucketed. Full-record retirees in `historicalRikishi` still hold careerHistory — merge them (non-summary entries) or a stable loses its just-retired rikishi's wins.
**Pattern:** For "who's ahead" league tables, `latest snapshot where bashoId === world.history.at(-1).bashoId` is the league's last published result — populated 100% of the calendar, no live-BashoState dependency.

---

## Archived `.Jules/` entries (folded in v20 consolidation)

## 2024-07-08 - Kinboshi Earned (Gold Stars)

**Data:** rikishi.stats.achievements.kinboshiEarned (passed as rikishi.achievements.kinboshiEarned in UIRikishi)
**Learning:** The simulation correctly tracks upsets against Yokozuna by Maegashira, but they were invisible in the UI except during retirement. Tracking them in the profile header adds prestige for long-serving rank-and-filers.
**Pattern:** Add conditional items to the RikishiProfileHeader stat array (e.g. condition: (rikishi.achievements?.kinboshiEarned ?? 0) > 0) to avoid cluttering the UI for wrestlers without these rare achievements.

## 2024-07-12 - Mochikyukin Points

**Data:** `rikishi.stats.achievements.mochikyukinPoints`
**Learning:** This value represents the cumulative JSA bonus points earned by sekitori for career accomplishments (like Kachi-Koshi, Yusho, Kinboshi). It directly dictates their bi-monthly bonus payout (¥4,000 per point). This helps players decide whether to keep an aging sekitori active for their passive income.
**Pattern:** Surface it in the `RikishiProfileHeader` alongside other career highlights (Elite Titles, Kinboshi) by adding it to the `achievements` object in the UI projection (`src/presenters/rikishiUI.ts`).

## 2024-07-25 - Ginboshi (Silver Stars)

**Data:** rikishi.stats.achievements.ginboshiEarned and ginboshiConceded
**Learning:** Ozeki concedes and Maegashira ginboshi wins were tracked but barely surfaced in the UI. Exposing them in the profile, retirement narrative, and Ozeki cards gives context to giant-killing achievements for Maegashira and upset vulnerabilities for Ozeki.
**Pattern:** Similar to Kinboshi, conditional display items in RikishiProfileHeader and RikishiCard were added, avoiding clutter when values are 0.

## 2024-07-26 - Career Absences & Yokozuna Warnings

**Data:** `rikishi.careerAbsences` and `rikishi.councilWarnings`
**Learning:** Absences drastically affect rikishi value (injury proneness) but were hidden from the primary career stat. Similarly, YDC Warnings silently debuffed Yokozunas without UI context.
**Pattern:** Surface `careerAbsences` dynamically in `careerRecord` strings (W-L-A) only if > 0 to not clutter the standard W-L display. Surface warnings as a conditional badge on `RikishiProfileHeader`.

## 2024-08-01 - Ozeki Promotion Watch

**Data:** `rikishi.consecutiveStrongSekiwake`
**Learning:** The simulation tracks consecutive strong performances (11+ wins) for Sekiwake and Komusubi to qualify for Ozeki promotion (4.2 rule), but this was completely hidden from the UI. Players had to track sekiwake records manually to know if a promotion was imminent.
**Pattern:** Similar to `consecutiveStrongOzeki`, added it to `RikishiCareerDataDTO` and surfaced it as a progress bar in `RikishiProfileHeader` when the wrestler is at a Sanyaku rank and actively on a run.

## 2024-07-29 - Kachi-Koshi Streak

**Data:** `rikishi.consecutiveKachiKoshi`
**Learning:** The simulation tracks a wrestler's consecutive winning tournament streak, which is a major point of pride and prestige in sumo. Players want to know if their wrestler is "on a roll", but this was hidden in state.
**Pattern:** Surface it in the `RikishiProfileHeader` alongside other streaks/warnings, showing conditionally only when the streak >= 2 to avoid cluttering normal records.
