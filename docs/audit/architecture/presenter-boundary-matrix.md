# Presenter Boundary Matrix

> Status: GENERATED
> Generated: 2026-12-04
> Commit: 154ca32ab
> Methodology: Import scan of components/pages importing @/engine modules; type-only imports are separated from runtime/value candidates.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

Runtime/value import candidates are the boundary review queue; type-only imports are currently allowed by the boundary convention.

| Kind | Count |
| --- | --- |
| type-only | 209 |
| runtime/value candidates | 11 |


## Runtime/value candidates

| File | Specifier | Clause |
| --- | --- | --- |
| `src/components/basho/ScheduleSections.tsx` | `@/engine/types/banzuke` | `{ Division }` |
| `src/components/kesho/KeshoEditor.tsx` | `@/engine/types/keshoMawashi` | `{ KeshoMawashi, TraditionalMotif }` |
| `src/components/kesho/KeshoEditorSections.tsx` | `@/engine/types/keshoMawashi` | `{ KeshoMawashi, TraditionalMotif }` |
| `src/components/media/MediaPageSections.tsx` | `@/engine/types/media` | `{ MediaHeadline, MediaBeat }` |
| `src/components/rivalries/RivalryCard.tsx` | `@/engine/types/banzuke` | `{ toRankPosition }` |
| `src/components/stable/GlobalStrategicHubSections.tsx` | `@/engine/types/infrastructure` | `{ FACILITY_REGISTRY, type FacilityId }` |
| `src/components/stable/InfrastructureDashboard.tsx` | `@/engine/types/infrastructure` | `{ FACILITY_REGISTRY, FacilityId }` |
| `src/components/stable/InfrastructurePanel.tsx` | `@/engine/types/infrastructure` | `{ FACILITY_REGISTRY, type FacilityId }` |
| `src/components/stable/InfrastructureSections.tsx` | `@/engine/types/infrastructure` | `{ FACILITY_REGISTRY, FacilityId }` |
| `src/pages/HistoryDashboard.tsx` | `@/engine/types/records` | `{ createDefaultRecords, type RecordEntry, type WorldRecords }` |
| `src/pages/SchedulePage.tsx` | `@/engine/types/banzuke` | `{ Division }` |
