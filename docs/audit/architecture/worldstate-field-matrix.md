# WorldState Field Matrix

> Status: GENERATED
> Generated: 2026-12-04
> Commit: 9c93ac45a
> Methodology: Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Field | Class | Persisted | Refs | Writer candidates | Presenter refs | UI refs |
| --- | --- | --- | --- | --- | --- | --- |
| `activeRikishiIds` | PERSISTED_CANDIDATE | yes | 50 | 7 | 0 | 0 |
| `bloodlineRegistry` | PERSISTED_CANDIDATE | yes | 11 | 3 | 1 | 1 |
| `calendar` | PERSISTED_CANDIDATE | yes | 152 | 8 | 11 | 20 |
| `closedHeyas` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `competition` | PERSISTED_CANDIDATE | yes | 125 | 9 | 13 | 21 |
| `cyclePhase` | PERSISTED_CANDIDATE | yes | 50 | 25 | 3 | 6 |
| `dayIndexGlobal` | PERSISTED_CANDIDATE | yes | 27 | 3 | 0 | 0 |
| `decisions` | PERSISTED_CANDIDATE | yes | 70 | 9 | 4 | 9 |
| `economy` | PERSISTED_CANDIDATE | yes | 193 | 12 | 18 | 38 |
| `ftue` | PERSISTED_CANDIDATE | yes | 5 | 2 | 0 | 0 |
| `gameOver` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `gyojiPool` | PERSISTED_CANDIDATE | yes | 12 | 3 | 1 | 1 |
| `heyaBrandIdentities` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `heyas` | PERSISTED_CANDIDATE | yes | 168 | 10 | 32 | 18 |
| `historicalRikishi` | PERSISTED_CANDIDATE | yes | 38 | 5 | 7 | 1 |
| `history` | PERSISTED_CANDIDATE | yes | 183 | 9 | 26 | 40 |
| `id` | DELIBERATELY_NON_PERSISTED | no | 1033 | 14 | 64 | 399 |
| `lineage` | PERSISTED_CANDIDATE | yes | 41 | 5 | 3 | 5 |
| `meta` | PERSISTED_CANDIDATE | yes | 97 | 7 | 3 | 25 |
| `narrative` | PERSISTED_CANDIDATE | yes | 293 | 18 | 25 | 33 |
| `oyakata` | PERSISTED_CANDIDATE | yes | 212 | 9 | 13 | 46 |
| `personIdentities` | PERSISTED_CANDIDATE | yes | 26 | 4 | 3 | 1 |
| `playerHeyaId` | PERSISTED_CANDIDATE | yes | 153 | 8 | 23 | 45 |
| `recruitment` | PERSISTED_CANDIDATE | yes | 139 | 11 | 14 | 16 |
| `rikishi` | PERSISTED_CANDIDATE | yes | 632 | 15 | 63 | 163 |
| `rng` | DELIBERATELY_NON_PERSISTED | no | 203 | 4 | 11 | 9 |
| `runtime` | PERSISTED_CANDIDATE | yes | 56 | 7 | 1 | 7 |
| `seed` | PERSISTED_CANDIDATE | yes | 198 | 1 | 13 | 30 |
| `settings` | PERSISTED_CANDIDATE | yes | 18 | 1 | 0 | 6 |
| `shimpanPool` | PERSISTED_CANDIDATE | yes | 14 | 3 | 1 | 1 |
| `staff` | PERSISTED_CANDIDATE | yes | 77 | 7 | 6 | 18 |
| `training` | PERSISTED_CANDIDATE | yes | 203 | 11 | 12 | 52 |
| `transientContext` | DELIBERATELY_NON_PERSISTED | no | 23 | 9 | 2 | 1 |
| `tutorialState` | PERSISTED_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `week` | PERSISTED_CANDIDATE | yes | 281 | 11 | 18 | 45 |
| `year` | PERSISTED_CANDIDATE | yes | 364 | 8 | 42 | 89 |
