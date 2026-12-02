# Architecture Decisions

> Status: GENERATED
> Generated: 2026-12-02
> Commit: 38658c54f
> Methodology: Append-only decision log seeded from the validated refactoring plan. New decisions must include evidence and reversibility/migration notes.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| ID | Decision | Status | Evidence |
| --- | --- | --- | --- |
| ADR-001 | worker remains canonical engine owner | ACTIVE | worker command path + import boundary |
| ADR-002 | interactive basho currently uses main-thread synchronous resolution for animation | ACTIVE_UNDER_REVIEW | bashoSlice; animation continuity constraint |
| ADR-003 | single world-ownership/synchronization model must be chosen before reducer/worker unification | PENDING | Wave 4 decision gate |
| ADR-004 | zero-save-backcompatibility is allowed, but deterministic round-trip integrity remains mandatory | ACTIVE | save version gate + saveLoadIntegrity |
