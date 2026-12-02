# Phase Dependency Graph

> Status: GENERATED
> Generated: 2026-12-02
> Commit: 7776303a1
> Methodology: Generated inventory of tick phase files and textual references; semantic dependency edges still require the Wave 6 contract pass.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/phase-dependency-graph-c1.md

The executable pipeline order remains defined in `src/engine/tick/tickDaily.ts` and `src/engine/tick/pipelines/`. This generated inventory is the current file baseline, not yet a complete semantic dependency proof.

| Phase file | Lines | Reference count |
| --- | --- | --- |
| `src/engine/tick/phases/boundHistoryArrays.ts` | 79 | 4 |
| `src/engine/tick/phases/index.ts` | 36 | 178 |
| `src/engine/tick/phases/monthly/economics/index.ts` | 8 | 177 |
| `src/engine/tick/phases/monthly/economics/loans.ts` | 48 | 15 |
| `src/engine/tick/phases/monthly/economics/salaries.ts` | 99 | 10 |
| `src/engine/tick/phases/monthly/facilities/index.ts` | 8 | 177 |
| `src/engine/tick/phases/monthly/facilities/maintenance.ts` | 83 | 37 |
| `src/engine/tick/phases/monthly/facilities/npcInvestment.ts` | 107 | 1 |
| `src/engine/tick/phases/monthly/training/archetypeDrift.ts` | 53 | 1 |
| `src/engine/tick/phases/monthly/training/index.ts` | 7 | 177 |
| `src/engine/tick/phases/monthly/types.ts` | 18 | 743 |
| `src/engine/tick/phases/npc_ai/events.ts` | 55 | 172 |
| `src/engine/tick/phases/npc_ai/index.ts` | 13 | 177 |
| `src/engine/tick/phases/npc_ai/memory.ts` | 80 | 32 |
| `src/engine/tick/phases/npc_ai/mood.ts` | 35 | 28 |
| `src/engine/tick/phases/npc_ai/training.ts` | 51 | 191 |
| `src/engine/tick/phases/phase_global_cup.ts` | 20 | 3 |
| `src/engine/tick/phases/phase_pre_basho_assessment.ts` | 200 | 2 |
| `src/engine/tick/phases/phase00_preflight.ts` | 228 | 7 |
| `src/engine/tick/phases/phase01_basho_bouts.ts` | 235 | 7 |
| `src/engine/tick/phases/phase01_basho_npc_tactics.ts` | 326 | 6 |
| `src/engine/tick/phases/phase01_culture_date.ts` | 9 | 2 |
| `src/engine/tick/phases/phase01_daily_drama.ts` | 13 | 2 |
| `src/engine/tick/phases/phase01_daily_economy.ts` | 54 | 3 |
| `src/engine/tick/phases/phase01_daily_micro.ts` | 49 | 2 |
| `src/engine/tick/phases/phase01_daily_sponsors.ts` | 61 | 2 |
| `src/engine/tick/phases/phase01_daily_welfare.ts` | 114 | 3 |
| `src/engine/tick/phases/phase01_monthly_market.ts` | 47 | 2 |
| `src/engine/tick/phases/phase01_week_academy.ts` | 24 | 3 |
| `src/engine/tick/phases/phase01_week_candidate_pool.ts` | 40 | 3 |
| `src/engine/tick/phases/phase01_week_economy.ts` | 28 | 4 |
| `src/engine/tick/phases/phase01_week_governance.ts` | 308 | 4 |
| `src/engine/tick/phases/phase01_week_health.ts` | 204 | 5 |
| `src/engine/tick/phases/phase01_week_npc_ai.ts` | 679 | 8 |
| `src/engine/tick/phases/phase01_week_recruitment.ts` | 149 | 4 |
| `src/engine/tick/phases/phase01_week_rikishi_agency.ts` | 139 | 4 |
| `src/engine/tick/phases/phase01_week_rivalries.ts` | 153 | 3 |
| `src/engine/tick/phases/phase01_week_scouting.ts` | 28 | 4 |
| `src/engine/tick/phases/phase01_week_staff.ts` | 17 | 3 |
| `src/engine/tick/phases/phase01_week_talent_pool.ts` | 20 | 4 |
| `src/engine/tick/phases/phase01_week_training.ts` | 172 | 2 |
| `src/engine/tick/phases/phase01_week_welfare.ts` | 277 | 4 |
| `src/engine/tick/phases/phase01_week_world_circuit.ts` | 23 | 2 |
| `src/engine/tick/phases/phase02_context.ts` | 130 | 10 |
| `src/engine/tick/phases/phase05_monthly_boundary.ts` | 303 | 10 |
| `src/engine/tick/phases/phase06_narrative.ts` | 231 | 7 |
| `src/engine/tick/phases/phase06_oyakata_prep.ts` | 38 | 3 |
| `src/engine/tick/phases/phase06_yearly_boundary.ts` | 278 | 9 |
| `src/engine/tick/phases/welfare/index.ts` | 14 | 177 |
| `src/engine/tick/phases/welfare/transitions.ts` | 328 | 21 |
