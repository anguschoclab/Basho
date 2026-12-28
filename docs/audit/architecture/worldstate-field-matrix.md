# WorldState Field Matrix

> Status: GENERATED
> Generated: 2026-12-28
> Commit: f880fecea
> Methodology: Direct-property extraction from WorldState plus persist/exclude and textual read/write candidate scan.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| Field | Class | Persisted | Refs | Writer candidates | Presenter refs | UI refs |
| --- | --- | --- | --- | --- | --- | --- |
| `activeRikishiIds` | PERSISTED_CANDIDATE | yes | 57 | 7 | 0 | 0 |
| `bloodlineRegistry` | PERSISTED_CANDIDATE | yes | 11 | 3 | 1 | 1 |
| `calendar` | PERSISTED_CANDIDATE | yes | 170 | 8 | 13 | 20 |
| `closedHeyas` | PERSISTED_CANDIDATE | yes | 11 | 2 | 1 | 1 |
| `competition` | PERSISTED_CANDIDATE | yes | 132 | 9 | 14 | 21 |
| `cyclePhase` | PERSISTED_CANDIDATE | yes | 59 | 26 | 3 | 6 |
| `dayIndexGlobal` | PERSISTED_CANDIDATE | yes | 31 | 3 | 0 | 0 |
| `decisions` | PERSISTED_CANDIDATE | yes | 82 | 9 | 4 | 9 |
| `economy` | PERSISTED_CANDIDATE | yes | 203 | 12 | 20 | 38 |
| `gameOver` | PERSISTED_CANDIDATE | yes | 6 | 2 | 0 | 1 |
| `gyojiPool` | PERSISTED_CANDIDATE | yes | 14 | 5 | 1 | 1 |
| `heyaBrandIdentities` | PERSISTED_CANDIDATE | yes | 7 | 3 | 0 | 0 |
| `heyas` | PERSISTED_CANDIDATE | yes | 184 | 10 | 34 | 18 |
| `historicalRikishi` | PERSISTED_CANDIDATE | yes | 46 | 5 | 7 | 1 |
| `history` | PERSISTED_CANDIDATE | yes | 197 | 9 | 26 | 40 |
| `id` | DELIBERATELY_NON_PERSISTED | no | 1099 | 14 | 67 | 403 |
| `lineage` | PERSISTED_CANDIDATE | yes | 44 | 5 | 3 | 5 |
| `meta` | PERSISTED_CANDIDATE | yes | 112 | 7 | 4 | 25 |
| `narrative` | PERSISTED_CANDIDATE | yes | 319 | 18 | 30 | 33 |
| `oyakata` | PERSISTED_CANDIDATE | yes | 232 | 11 | 15 | 46 |
| `personIdentities` | PERSISTED_CANDIDATE | yes | 30 | 4 | 4 | 1 |
| `playerHeyaId` | PERSISTED_CANDIDATE | yes | 160 | 8 | 25 | 45 |
| `recruitment` | PERSISTED_CANDIDATE | yes | 161 | 11 | 17 | 16 |
| `rikishi` | PERSISTED_CANDIDATE | yes | 693 | 15 | 63 | 182 |
| `rng` | DELIBERATELY_NON_PERSISTED | no | 225 | 4 | 12 | 9 |
| `runtime` | PERSISTED_CANDIDATE | yes | 64 | 7 | 0 | 7 |
| `seed` | PERSISTED_CANDIDATE | yes | 219 | 1 | 13 | 30 |
| `settings` | PERSISTED_CANDIDATE | yes | 20 | 1 | 0 | 6 |
| `shimpanPool` | PERSISTED_CANDIDATE | yes | 14 | 3 | 1 | 1 |
| `staff` | PERSISTED_CANDIDATE | yes | 87 | 6 | 6 | 18 |
| `training` | PERSISTED_CANDIDATE | yes | 224 | 11 | 16 | 53 |
| `transientContext` | DELIBERATELY_NON_PERSISTED | no | 24 | 8 | 2 | 1 |
| `tutorialState` | PERSISTED_CANDIDATE | yes | 7 | 2 | 0 | 1 |
| `week` | PERSISTED_CANDIDATE | yes | 325 | 11 | 20 | 47 |
| `year` | PERSISTED_CANDIDATE | yes | 410 | 8 | 44 | 91 |
