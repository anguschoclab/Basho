# Architecture Decisions

> Status: GENERATED
> Generated: 2026-12-03
> Commit: 30db5ad28
> Methodology: Append-only decision log seeded from the validated refactoring plan. New decisions must include evidence and reversibility/migration notes.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| ID | Decision | Status | Evidence |
| --- | --- | --- | --- |
| ADR-001 | worker remains canonical engine owner | ACTIVE | worker command path + import boundary |
| ADR-002 | interactive basho uses a formally isolated main-thread session adapter for animation | ACTIVE | bashoSlice; animation continuity constraint; worldSyncMachine lease facts |
| ADR-003 | worker remains canonical owner; UI mutations are a checked-out interactive-session lease that must be ordered back before ticks | ACTIVE | uiWorldRevision ordering pins + revisioned LOAD_WORLD acknowledgement |
| ADR-004 | zero-save-backcompatibility is allowed, but deterministic round-trip integrity remains mandatory | ACTIVE | save version gate + saveLoadIntegrity |
| ADR-005 | world synchronization must be an explicit serializable state machine, not emergent refs/booleans | ACTIVE_IN_PROGRESS | src/state/game/worldSyncMachine.ts + provider integration pins |
