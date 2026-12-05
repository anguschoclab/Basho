# Presenter Boundary Matrix

> Status: GENERATED
> Generated: 2026-12-05
> Commit: a00cf403e
> Methodology: Import scan of components/pages importing @/engine modules; type-only imports are separated from runtime/value candidates.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

Runtime/value import candidates are the boundary review queue; type-only imports are currently allowed by the boundary convention.

| Kind | Count |
| --- | --- |
| type-only | 218 |
| runtime/value candidates | 3 |


## Runtime/value candidates

| File | Specifier | Clause |
| --- | --- | --- |
| `src/components/stable/GlobalStrategicHubSections.tsx` | `@/engine/types/infrastructure` | `{ type FacilityId }` |
| `src/components/stable/InfrastructurePanel.tsx` | `@/engine/types/infrastructure` | `{ type FacilityId }` |
| `src/pages/HistoryDashboard.tsx` | `@/engine/types/records` | `{ type RecordEntry, type WorldRecords }` |
