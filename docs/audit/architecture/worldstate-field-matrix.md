# WorldState Field Matrix

> Status: GENERATED
> Generated: 2026-12-03
> Commit: 186bf1c6b
> Methodology: Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Field | Class | Persisted | Refs | Writer candidates | Presenter refs | UI refs |
| --- | --- | --- | --- | --- | --- | --- |
| `achievements` | PERSISTED_CANDIDATE | yes | 45 | 4 | 5 | 7 |
| `activeChains` | PERSISTED_CANDIDATE | yes | 6 | 3 | 0 | 0 |
| `activeRikishiIds` | PERSISTED_CANDIDATE | yes | 50 | 7 | 0 | 0 |
| `allTimeKimariteStats` | PERSISTED_CANDIDATE | yes | 9 | 3 | 1 | 0 |
| `almanacSnapshots` | PERSISTED_CANDIDATE | yes | 12 | 5 | 1 | 0 |
| `attendanceState` | PERSISTED_CANDIDATE | yes | 10 | 2 | 0 | 0 |
| `awardLog` | PERSISTED_CANDIDATE | yes | 17 | 7 | 2 | 1 |
| `bashoNpcPosture` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `bloodlineRegistry` | PERSISTED_CANDIDATE | yes | 11 | 3 | 1 | 1 |
| `boutTactics` | PERSISTED_CANDIDATE | yes | 9 | 3 | 0 | 1 |
| `calendar` | PERSISTED_CANDIDATE | yes | 148 | 8 | 11 | 20 |
| `chainCooldowns` | PERSISTED_CANDIDATE | yes | 5 | 3 | 0 | 0 |
| `chronicle` | PERSISTED_CANDIDATE | yes | 19 | 2 | 1 | 5 |
| `closedHeyas` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `culture` | PERSISTED_CANDIDATE | yes | 34 | 5 | 2 | 5 |
| `currentBanzuke` | PERSISTED_CANDIDATE | yes | 12 | 2 | 1 | 0 |
| `currentBasho` | PERSISTED_CANDIDATE | yes | 130 | 14 | 15 | 21 |
| `currentBashoName` | PERSISTED_CANDIDATE | yes | 26 | 4 | 1 | 2 |
| `customKeshoConfigs` | PERSISTED_CANDIDATE | yes | 8 | 2 | 2 | 1 |
| `cyclePhase` | PERSISTED_CANDIDATE | yes | 50 | 25 | 3 | 6 |
| `dayIndexGlobal` | PERSISTED_CANDIDATE | yes | 27 | 3 | 0 | 0 |
| `economy` | PERSISTED_CANDIDATE | yes | 191 | 13 | 18 | 38 |
| `events` | PERSISTED_CANDIDATE | yes | 172 | 10 | 11 | 45 |
| `ftue` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `gameOver` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `globalCup` | PERSISTED_CANDIDATE | yes | 30 | 3 | 3 | 13 |
| `globalKimariteStats` | PERSISTED_CANDIDATE | yes | 14 | 4 | 2 | 0 |
| `gyojiPool` | PERSISTED_CANDIDATE | yes | 12 | 3 | 1 | 1 |
| `hallOfFame` | PERSISTED_CANDIDATE | yes | 11 | 2 | 4 | 0 |
| `heyaBrandIdentities` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `heyas` | PERSISTED_CANDIDATE | yes | 165 | 9 | 32 | 18 |
| `historicalRikishi` | PERSISTED_CANDIDATE | yes | 37 | 5 | 7 | 1 |
| `history` | PERSISTED_CANDIDATE | yes | 168 | 7 | 25 | 38 |
| `historyIndex` | PERSISTED_CANDIDATE | yes | 11 | 3 | 4 | 0 |
| `id` | DELIBERATELY_NON_PERSISTED | no | 1026 | 13 | 64 | 397 |
| `isInitialSeed` | PERSISTED_CANDIDATE | yes | 3 | 0 | 0 | 0 |
| `lastBoutResult` | PERSISTED_CANDIDATE | yes | 5 | 0 | 0 | 0 |
| `lineage` | PERSISTED_CANDIDATE | yes | 41 | 5 | 3 | 5 |
| `matchmakingOverride` | PERSISTED_CANDIDATE | yes | 7 | 5 | 0 | 0 |
| `meta` | PERSISTED_CANDIDATE | yes | 97 | 7 | 3 | 25 |
| `objectivesState` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 1 |
| `oyakata` | PERSISTED_CANDIDATE | yes | 209 | 8 | 13 | 46 |
| `ozekiKadoban` | PERSISTED_CANDIDATE | yes | 14 | 2 | 3 | 1 |
| `pendingCrisis` | PERSISTED_CANDIDATE | yes | 17 | 7 | 1 | 1 |
| `pendingDecisions` | PERSISTED_CANDIDATE | yes | 17 | 5 | 1 | 1 |
| `pendingDegeikoInvites` | PERSISTED_CANDIDATE | yes | 6 | 4 | 0 | 0 |
| `pendingExhibitions` | PERSISTED_CANDIDATE | yes | 16 | 8 | 2 | 1 |
| `pendingRikishiRequests` | PERSISTED_CANDIDATE | yes | 10 | 5 | 0 | 0 |
| `personIdentities` | PERSISTED_CANDIDATE | yes | 24 | 4 | 3 | 1 |
| `playerHeyaId` | PERSISTED_CANDIDATE | yes | 151 | 8 | 23 | 44 |
| `records` | PERSISTED_CANDIDATE | yes | 106 | 6 | 9 | 23 |
| `recruitment` | PERSISTED_CANDIDATE | yes | 139 | 12 | 14 | 16 |
| `resolvedDecisionIds` | PERSISTED_CANDIDATE | yes | 6 | 3 | 0 | 0 |
| `rikishi` | PERSISTED_CANDIDATE | yes | 628 | 14 | 63 | 163 |
| `rivalriesState` | PERSISTED_CANDIDATE | yes | 40 | 10 | 7 | 0 |
| `rng` | DELIBERATELY_NON_PERSISTED | no | 203 | 4 | 11 | 9 |
| `runtime` | PERSISTED_CANDIDATE | yes | 55 | 7 | 1 | 7 |
| `seed` | PERSISTED_CANDIDATE | yes | 198 | 1 | 13 | 30 |
| `selectedRikishiId` | DELIBERATELY_NON_PERSISTED | no | 2 | 0 | 0 | 0 |
| `settings` | PERSISTED_CANDIDATE | yes | 18 | 1 | 0 | 6 |
| `shimpanPool` | PERSISTED_CANDIDATE | yes | 14 | 3 | 1 | 1 |
| `sparringPairs` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 1 |
| `staff` | PERSISTED_CANDIDATE | yes | 74 | 8 | 6 | 18 |
| `trainingState` | PERSISTED_CANDIDATE | yes | 25 | 4 | 2 | 5 |
| `transientContext` | DELIBERATELY_NON_PERSISTED | no | 23 | 9 | 2 | 1 |
| `tutorialState` | PERSISTED_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `week` | PERSISTED_CANDIDATE | yes | 278 | 11 | 18 | 45 |
| `year` | PERSISTED_CANDIDATE | yes | 362 | 8 | 42 | 88 |
| `yokozunaVacancyStreak` | PERSISTED_CANDIDATE | yes | 8 | 2 | 1 | 1 |
