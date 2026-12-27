---
name: scout-recruit
description: Work on scouting, recruitment, and the talent pipeline — fog of war, CA/PA (current/potential ability), scout missions, candidate pool, foreign-rikishi limits, NPC bidding, youth academies, intake. Use whenever touching ScoutingService/FogOfWarService, perceived* fields vs hidden talentSeed/potentialStats, TalentPool*/CandidatePool services, SCOUT_*/OFFER_CONTRACT/POACH_CANDIDATE commands, academy commands, or PROMOTE_INTAKE — carries the fog-symmetry invariant enforced by the npcFog audit.
---

# Scouting & Recruitment Domain

## Fog of war — the invariant that gates everything

Candidates carry hidden truth (`talentSeed`, `potentialStats`, `potential.*` — the PA block) and a **perceived channel** (`perceivedTalentSeed`, `perceivedCA`, `perceivedPA`) keyed to the observing heya. Agent decisions AND player UI must read only the perceived channel — `tests/unit/audit/npcFog.audit.test.ts` statically audits `engine/npc`, `presenters`, `components` for `.talentSeed`/`potential` access. Allowed exceptions: current `stats.*` (observable reality) and world-physics internals (training ceilings, weight targets) outside the audited dirs. See the `ai-agent` skill's parity section; for the full-repo sweep see the `player-npc-parity` skill.

CA/PA is an FM-style 0–200 layer: `src/engine/recruitment/perceivedAbility.ts` (CA/PA perception math) + `perceivedTalent.ts`; value-level helpers live alongside. Fog-symmetric scouting projections feed the UI (progression chart, potential panel, retired verdict surfaces).

## Services

- `src/engine/recruitment/` — `ScoutingService` (reveal info), `FogOfWarService` (what's hidden vs visible), `scoutMissions.ts`, `scoutingStore.ts`, `YouthAcademyService.ts`.
- `src/engine/generation/` — `CandidateGenerator`/`CandidateBuilder`/`CandidateStats` (create recruits), `CandidatePoolService` (pool state), `TalentPoolService`/`TalentPoolMaintenance`/`TalentPoolMaterialization` (pool lifecycle), `TalentPoolScouting`/`talentPoolScoutingOps`, `TalentPoolOffers`, `TalentPoolNPCRecruitment` (`fillVacanciesForNPCWithBidding` — NPC heya bidding), `talentPoolReads` (`candidateConsumesForeignSlot`, `getForeignCountInHeya`), `MaezumoService`, `PreSumoBackground`, `FamilyBondService`, `RosterFactory`.

## Worker commands (`commands/recruitment.ts`, academy in `commands/governance.ts`)

`SCOUT_POOL`, `SCOUT_CANDIDATE`, `SEND_SCOUT`, `SET_SCOUTING_INVESTMENT`, `OFFER_CONTRACT`, `POACH_CANDIDATE`, `PROMOTE_INTAKE`; academies: `BUILD_YOUTH_ACADEMY`, `BUILD_FOREIGN_ACADEMY`, `INVEST_ACADEMY`, `UPGRADE_YOUTH_ACADEMY`, `HIRE_ACADEMY_STAFF`, `MANAGE_ACADEMY`.

## NPC scouting + recruitment cognition (L4A architecture)

- **NPC missions are canonical** — rival heyas dispatch through the same `sendScout` cost table/staff validation/concurrency as the player. Cognition: `src/engine/npc/cognition/scoutMissionCognition.ts` (coverage-band utility, archetype-shaped weights); execution: `tryScoutMissionDispatch` in `src/engine/npc/execution.ts`. Scout hiring: `evaluateScoutHiringNeed` in PersonnelAgent — wage-sustainability-aware (fee + wage horizon vs discretionary capacity).
- **Backfill separation** — system backfill is catastrophic-only: global population strictly below 90% of live target (`RecruitmentController`), or per-heya roster below 6 (`computeRescueVacancies`). Everything else organic, honoring NPC bid policies. Telemetry: `sign_backfill` vs `sign_organic` in INTAKE_DIAG.
- **Attention portfolio** — NPC bids evaluate at most 8 candidates/week ranked by perceived value × need fit. Rival context comes from real heya-rivalry pairs (`rivalriesState.ts`) — the synthetic `rivalHeyaMap` is extinct.
- **Passive discovery is a trickle** — `PASSIVE_DISCOVERY_MIN/MAX` (1–3/week/pool) in `recruitmentExtended.ts`. The pre-L4A rate (20–30) drained hidden reserves in one basho and made missions worthless for every actor. Demographic protection intact: gap-driven floor bump + catastrophic emergency full-dump in `TalentPoolMaintenance.revealHiddenCandidates`.
- **`npcScoutingPriorities` is extinct** — never reintroduce the write-only channel; negative pins in `tests/unit/audit/npc-wiring.test.ts` guard it.

## Hard rules & tuning

- `FOREIGN_RIKISHI_LIMIT_PER_HEYA = 1` (`src/constants/engine/recruitment.ts`) — enforced at offer time AND by NPC `ForeignSlotPolicy`; foreign recruits have a raised PA floor (makuuchi-prospect calibre); merger absorption stamps `grandfatheredForeignCount`.
- Constants: `recruitment.ts`, `recruitmentBalance.ts`, `recruitmentExtended.ts`, `scoutingPerception.ts`.
- Tests: `bun run test -- tests/unit/engine/recruitment tests/unit/engine/generation` — foreign pipeline, scouting calibration, recruitment bid isolation; the 25-yr diagnostic tracks the NPC intake funnel (visibility, gates, bid class, wins) — see `sim`.
