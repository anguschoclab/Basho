# WorldState Field Matrix

> Status: GENERATED
> Generated: 2026-12-03
> Commit: 562f701e2
> Methodology: Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Field | Class | Persisted | Refs | Writer candidates | Presenter refs | UI refs |
| --- | --- | --- | --- | --- | --- | --- |
| `_autonomousPolicy` | DELIBERATELY_NON_PERSISTED | no | 6 | 0 | 0 | 0 |
| `_autonomousSim` | DELIBERATELY_NON_PERSISTED | no | 13 | 2 | 0 | 0 |
| `_daysSinceLastWeeklyTick` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 5 | 1 | 0 | 0 |
| `_interimDaysRemaining` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 11 | 4 | 0 | 1 |
| `_populationTarget` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `_postBashoDays` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 9 | 3 | 0 | 0 |
| `_postBashoMeta` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `_preBashoAssessment` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `_recruitmentWindow` | RUNTIME_OR_TRANSIENT_CANDIDATE | yes | 5 | 3 | 0 | 0 |
| `_suppressPhaseTransition` | DELIBERATELY_NON_PERSISTED | no | 3 | 0 | 0 | 0 |
| `achievements` | PERSISTED_CANDIDATE | yes | 45 | 4 | 5 | 7 |
| `activeChains` | PERSISTED_CANDIDATE | yes | 6 | 3 | 0 | 0 |
| `activeRikishiIds` | PERSISTED_CANDIDATE | yes | 50 | 8 | 0 | 0 |
| `activeScoutMissions` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 1 |
| `allTimeKimariteStats` | PERSISTED_CANDIDATE | yes | 9 | 3 | 1 | 0 |
| `almanacSnapshots` | PERSISTED_CANDIDATE | yes | 12 | 5 | 1 | 0 |
| `attendanceState` | PERSISTED_CANDIDATE | yes | 10 | 2 | 0 | 0 |
| `awardLog` | PERSISTED_CANDIDATE | yes | 17 | 7 | 2 | 1 |
| `bashoNpcPosture` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `bloodlineRegistry` | PERSISTED_CANDIDATE | yes | 11 | 3 | 1 | 1 |
| `boutTactics` | PERSISTED_CANDIDATE | yes | 9 | 3 | 0 | 1 |
| `calendar` | PERSISTED_CANDIDATE | yes | 148 | 11 | 11 | 20 |
| `candidatePool` | PERSISTED_CANDIDATE | yes | 13 | 5 | 0 | 1 |
| `chainCooldowns` | PERSISTED_CANDIDATE | yes | 5 | 3 | 0 | 0 |
| `chronicle` | PERSISTED_CANDIDATE | yes | 19 | 2 | 1 | 5 |
| `closedHeyas` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `culture` | PERSISTED_CANDIDATE | yes | 34 | 5 | 2 | 5 |
| `currentBanzuke` | PERSISTED_CANDIDATE | yes | 12 | 2 | 1 | 0 |
| `currentBasho` | PERSISTED_CANDIDATE | yes | 130 | 14 | 15 | 21 |
| `currentBashoName` | PERSISTED_CANDIDATE | yes | 26 | 4 | 1 | 2 |
| `customKeshoConfigs` | PERSISTED_CANDIDATE | yes | 8 | 2 | 2 | 1 |
| `cyclePhase` | PERSISTED_CANDIDATE | yes | 50 | 25 | 3 | 6 |
| `dayIndexGlobal` | PERSISTED_CANDIDATE | yes | 27 | 4 | 0 | 0 |
| `encouragementLog` | PERSISTED_CANDIDATE | yes | 10 | 3 | 1 | 0 |
| `events` | PERSISTED_CANDIDATE | yes | 173 | 13 | 11 | 45 |
| `factionPostures` | PERSISTED_CANDIDATE | yes | 7 | 2 | 1 | 0 |
| `factions` | PERSISTED_CANDIDATE | yes | 10 | 1 | 1 | 0 |
| `ftue` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `gameOver` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `globalCup` | PERSISTED_CANDIDATE | yes | 30 | 3 | 3 | 13 |
| `globalKimariteStats` | PERSISTED_CANDIDATE | yes | 14 | 4 | 2 | 0 |
| `governanceLog` | PERSISTED_CANDIDATE | yes | 24 | 8 | 3 | 5 |
| `gyojiPool` | PERSISTED_CANDIDATE | yes | 12 | 3 | 1 | 1 |
| `hallOfFame` | PERSISTED_CANDIDATE | yes | 11 | 2 | 4 | 0 |
| `heyaBrandIdentities` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `heyas` | PERSISTED_CANDIDATE | yes | 165 | 12 | 32 | 18 |
| `historicalRikishi` | PERSISTED_CANDIDATE | yes | 37 | 5 | 7 | 1 |
| `history` | PERSISTED_CANDIDATE | yes | 168 | 7 | 25 | 38 |
| `historyIndex` | PERSISTED_CANDIDATE | yes | 11 | 3 | 4 | 0 |
| `id` | DELIBERATELY_NON_PERSISTED | no | 1026 | 19 | 64 | 397 |
| `isInitialSeed` | PERSISTED_CANDIDATE | yes | 3 | 0 | 0 | 0 |
| `jsaBoard` | PERSISTED_CANDIDATE | yes | 10 | 2 | 2 | 1 |
| `lastBoutResult` | PERSISTED_CANDIDATE | yes | 5 | 0 | 0 | 0 |
| `lineage` | PERSISTED_CANDIDATE | yes | 41 | 5 | 3 | 5 |
| `matchmakingOverride` | PERSISTED_CANDIDATE | yes | 7 | 5 | 0 | 0 |
| `mediaState` | PERSISTED_CANDIDATE | yes | 29 | 19 | 2 | 0 |
| `meta` | PERSISTED_CANDIDATE | yes | 97 | 7 | 3 | 25 |
| `myosekiMarket` | PERSISTED_CANDIDATE | yes | 26 | 11 | 1 | 0 |
| `npcBidPolicies` | PERSISTED_CANDIDATE | yes | 7 | 4 | 0 | 0 |
| `npcScoutingPriorities` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `objectivesState` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 1 |
| `oyakata` | PERSISTED_CANDIDATE | yes | 209 | 11 | 13 | 46 |
| `ozekiKadoban` | PERSISTED_CANDIDATE | yes | 14 | 2 | 3 | 1 |
| `pendingCrisis` | PERSISTED_CANDIDATE | yes | 17 | 7 | 1 | 1 |
| `pendingDecisions` | PERSISTED_CANDIDATE | yes | 17 | 6 | 1 | 1 |
| `pendingDegeikoInvites` | PERSISTED_CANDIDATE | yes | 6 | 4 | 0 | 0 |
| `pendingExhibitions` | PERSISTED_CANDIDATE | yes | 16 | 8 | 2 | 1 |
| `pendingRikishiRequests` | PERSISTED_CANDIDATE | yes | 10 | 5 | 0 | 0 |
| `perceptionCache` | DELIBERATELY_NON_PERSISTED | no | 6 | 2 | 0 | 0 |
| `personIdentities` | PERSISTED_CANDIDATE | yes | 24 | 4 | 3 | 1 |
| `playerHeyaId` | PERSISTED_CANDIDATE | yes | 151 | 8 | 23 | 44 |
| `playerKnowledge` | PERSISTED_CANDIDATE | yes | 12 | 4 | 3 | 1 |
| `records` | PERSISTED_CANDIDATE | yes | 106 | 6 | 9 | 23 |
| `resolvedDecisionIds` | PERSISTED_CANDIDATE | yes | 6 | 3 | 0 | 0 |
| `rikishi` | PERSISTED_CANDIDATE | yes | 628 | 17 | 63 | 163 |
| `rikishiCouncil` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `rivalriesState` | PERSISTED_CANDIDATE | yes | 40 | 10 | 7 | 0 |
| `rng` | DELIBERATELY_NON_PERSISTED | no | 203 | 7 | 11 | 9 |
| `seed` | PERSISTED_CANDIDATE | yes | 198 | 2 | 13 | 30 |
| `selectedRikishiId` | DELIBERATELY_NON_PERSISTED | no | 2 | 0 | 0 | 0 |
| `settings` | PERSISTED_CANDIDATE | yes | 18 | 1 | 0 | 6 |
| `shimpanPool` | PERSISTED_CANDIDATE | yes | 14 | 3 | 1 | 1 |
| `sparringPairs` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 1 |
| `sponsorPool` | PERSISTED_CANDIDATE | yes | 26 | 5 | 3 | 3 |
| `staff` | PERSISTED_CANDIDATE | yes | 74 | 8 | 6 | 18 |
| `staffCandidatePool` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `talentPool` | PERSISTED_CANDIDATE | yes | 31 | 11 | 2 | 0 |
| `trainingState` | PERSISTED_CANDIDATE | yes | 25 | 4 | 2 | 5 |
| `transientContext` | DELIBERATELY_NON_PERSISTED | no | 23 | 9 | 2 | 1 |
| `tutorialState` | PERSISTED_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `week` | PERSISTED_CANDIDATE | yes | 278 | 16 | 18 | 45 |
| `year` | PERSISTED_CANDIDATE | yes | 362 | 10 | 42 | 88 |
| `yokozunaVacancyStreak` | PERSISTED_CANDIDATE | yes | 8 | 2 | 1 | 1 |
