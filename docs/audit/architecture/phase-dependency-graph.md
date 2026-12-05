# Phase Dependency Graph

> Status: GENERATED
> Generated: 2026-12-05
> Commit: 4ea055fe6
> Methodology: Generated inventory of tick phase files and textual references; semantic dependency edges still require the Wave 6 contract pass.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/phase-dependency-graph-c1.md

The executable pipeline order remains defined in `src/engine/tick/tickDaily.ts` and `src/engine/tick/pipelines/`. This generated inventory is the current file baseline, not yet a complete semantic dependency proof.

| Phase file | Lines | Reference count |
| --- | --- | --- |
| `src/engine/tick/phases/boundHistoryArrays.ts` | 96 | 4 |
| `src/engine/tick/phases/index.ts` | 36 | 185 |
| `src/engine/tick/phases/monthly/economics/index.ts` | 8 | 184 |
| `src/engine/tick/phases/monthly/economics/loans.ts` | 48 | 16 |
| `src/engine/tick/phases/monthly/economics/salaries.ts` | 99 | 10 |
| `src/engine/tick/phases/monthly/facilities/index.ts` | 8 | 184 |
| `src/engine/tick/phases/monthly/facilities/maintenance.ts` | 83 | 40 |
| `src/engine/tick/phases/monthly/facilities/npcInvestment.ts` | 108 | 1 |
| `src/engine/tick/phases/monthly/training/archetypeDrift.ts` | 53 | 1 |
| `src/engine/tick/phases/monthly/training/index.ts` | 7 | 184 |
| `src/engine/tick/phases/monthly/types.ts` | 18 | 824 |
| `src/engine/tick/phases/npc_ai/events.ts` | 55 | 174 |
| `src/engine/tick/phases/npc_ai/index.ts` | 13 | 184 |
| `src/engine/tick/phases/npc_ai/memory.ts` | 80 | 33 |
| `src/engine/tick/phases/npc_ai/mood.ts` | 35 | 29 |
| `src/engine/tick/phases/npc_ai/training.ts` | 51 | 208 |
| `src/engine/tick/phases/phase_global_cup.ts` | 20 | 3 |
| `src/engine/tick/phases/phase_pre_basho_assessment.ts` | 200 | 2 |
| `src/engine/tick/phases/phase00_preflight.ts` | 237 | 7 |
| `src/engine/tick/phases/phase01_basho_bouts.ts` | 290 | 7 |
| `src/engine/tick/phases/phase01_basho_npc_tactics.ts` | 326 | 6 |
| `src/engine/tick/phases/phase01_culture_date.ts` | 9 | 2 |
| `src/engine/tick/phases/phase01_daily_drama.ts` | 13 | 2 |
| `src/engine/tick/phases/phase01_daily_economy.ts` | 54 | 3 |
| `src/engine/tick/phases/phase01_daily_micro.ts` | 50 | 2 |
| `src/engine/tick/phases/phase01_daily_sponsors.ts` | 63 | 2 |
| `src/engine/tick/phases/phase01_daily_welfare.ts` | 114 | 3 |
| `src/engine/tick/phases/phase01_monthly_market.ts` | 47 | 2 |
| `src/engine/tick/phases/phase01_week_academy.ts` | 24 | 3 |
| `src/engine/tick/phases/phase01_week_candidate_pool.ts` | 40 | 3 |
| `src/engine/tick/phases/phase01_week_economy.ts` | 28 | 4 |
| `src/engine/tick/phases/phase01_week_governance.ts` | 313 | 4 |
| `src/engine/tick/phases/phase01_week_health.ts` | 211 | 5 |
| `src/engine/tick/phases/phase01_week_npc_ai.ts` | 723 | 8 |
| `src/engine/tick/phases/phase01_week_recruitment.ts` | 151 | 4 |
| `src/engine/tick/phases/phase01_week_rikishi_agency.ts` | 139 | 4 |
| `src/engine/tick/phases/phase01_week_rivalries.ts` | 157 | 3 |
| `src/engine/tick/phases/phase01_week_scouting.ts` | 24 | 4 |
| `src/engine/tick/phases/phase01_week_staff.ts` | 17 | 3 |
| `src/engine/tick/phases/phase01_week_talent_pool.ts` | 20 | 4 |
| `src/engine/tick/phases/phase01_week_training.ts` | 173 | 2 |
| `src/engine/tick/phases/phase01_week_welfare.ts` | 279 | 4 |
| `src/engine/tick/phases/phase01_week_world_circuit.ts` | 23 | 2 |
| `src/engine/tick/phases/phase02_context.ts` | 130 | 11 |
| `src/engine/tick/phases/phase05_monthly_boundary.ts` | 304 | 10 |
| `src/engine/tick/phases/phase06_narrative.ts` | 231 | 7 |
| `src/engine/tick/phases/phase06_oyakata_prep.ts` | 38 | 3 |
| `src/engine/tick/phases/phase06_yearly_boundary.ts` | 293 | 8 |
| `src/engine/tick/phases/welfare/index.ts` | 14 | 184 |
| `src/engine/tick/phases/welfare/transitions.ts` | 328 | 24 |
