# WorldState Field Matrix

> Status: GENERATED
> Generated: 2026-12-05
> Commit: 8e3a4dd8f
> Methodology: Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Field | Class | Persisted | Refs | Writer candidates | Presenter refs | UI refs |
| --- | --- | --- | --- | --- | --- | --- |
| `activeRikishiIds` | PERSISTED_CANDIDATE | yes | 50 | 7 | 0 | 0 |
| `bloodlineRegistry` | PERSISTED_CANDIDATE | yes | 11 | 3 | 1 | 1 |
| `calendar` | PERSISTED_CANDIDATE | yes | 155 | 8 | 13 | 20 |
| `closedHeyas` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `competition` | PERSISTED_CANDIDATE | yes | 126 | 9 | 13 | 21 |
| `cyclePhase` | PERSISTED_CANDIDATE | yes | 50 | 25 | 3 | 6 |
| `dayIndexGlobal` | PERSISTED_CANDIDATE | yes | 27 | 3 | 0 | 0 |
| `decisions` | PERSISTED_CANDIDATE | yes | 73 | 9 | 4 | 9 |
| `economy` | PERSISTED_CANDIDATE | yes | 196 | 12 | 19 | 38 |
| `gameOver` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `gyojiPool` | PERSISTED_CANDIDATE | yes | 12 | 3 | 1 | 1 |
| `heyaBrandIdentities` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `heyas` | PERSISTED_CANDIDATE | yes | 168 | 10 | 32 | 18 |
| `historicalRikishi` | PERSISTED_CANDIDATE | yes | 40 | 5 | 7 | 1 |
| `history` | PERSISTED_CANDIDATE | yes | 185 | 9 | 25 | 40 |
| `id` | DELIBERATELY_NON_PERSISTED | no | 1039 | 14 | 62 | 399 |
| `lineage` | PERSISTED_CANDIDATE | yes | 43 | 5 | 3 | 5 |
| `meta` | PERSISTED_CANDIDATE | yes | 101 | 7 | 3 | 25 |
| `narrative` | PERSISTED_CANDIDATE | yes | 296 | 18 | 27 | 33 |
| `oyakata` | PERSISTED_CANDIDATE | yes | 214 | 9 | 13 | 46 |
| `personIdentities` | PERSISTED_CANDIDATE | yes | 26 | 4 | 3 | 1 |
| `playerHeyaId` | PERSISTED_CANDIDATE | yes | 153 | 8 | 23 | 45 |
| `recruitment` | PERSISTED_CANDIDATE | yes | 143 | 11 | 16 | 16 |
| `rikishi` | PERSISTED_CANDIDATE | yes | 647 | 15 | 59 | 178 |
| `rng` | DELIBERATELY_NON_PERSISTED | no | 203 | 4 | 10 | 9 |
| `runtime` | PERSISTED_CANDIDATE | yes | 59 | 7 | 1 | 7 |
| `seed` | PERSISTED_CANDIDATE | yes | 198 | 1 | 12 | 30 |
| `settings` | PERSISTED_CANDIDATE | yes | 18 | 1 | 0 | 6 |
| `shimpanPool` | PERSISTED_CANDIDATE | yes | 14 | 3 | 1 | 1 |
| `staff` | PERSISTED_CANDIDATE | yes | 79 | 7 | 6 | 18 |
| `training` | PERSISTED_CANDIDATE | yes | 207 | 11 | 13 | 52 |
| `transientContext` | DELIBERATELY_NON_PERSISTED | no | 24 | 9 | 2 | 1 |
| `tutorialState` | PERSISTED_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `week` | PERSISTED_CANDIDATE | yes | 284 | 11 | 18 | 45 |
| `year` | PERSISTED_CANDIDATE | yes | 368 | 8 | 41 | 89 |
