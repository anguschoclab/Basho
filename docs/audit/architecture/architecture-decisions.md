# Architecture Decisions

> Status: GENERATED
> Generated: 2026-12-05
> Commit: 8e3a4dd8f
> Methodology: Append-only decision log seeded from the validated refactoring plan. New decisions must include evidence and reversibility/migration notes.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: none

| ID | Decision | Status | Evidence |
| --- | --- | --- | --- |
| ADR-001 | worker remains canonical engine owner | ACTIVE | worker command path + import boundary |
| ADR-002 | interactive basho uses a formally isolated main-thread session adapter for animation | ACTIVE | bashoSlice; animation continuity constraint; worldSyncMachine lease facts |
| ADR-003 | worker remains canonical owner; UI mutations are a checked-out interactive-session lease that must be ordered back before ticks | ACTIVE | uiWorldRevision ordering pins + revisioned LOAD_WORLD acknowledgement |
| ADR-004 | zero-save-backcompatibility is allowed, but deterministic round-trip integrity remains mandatory | ACTIVE | save version gate + saveLoadIntegrity |
| ADR-005 | world synchronization must be an explicit serializable state machine, not emergent refs/booleans | ACTIVE | gameStore-owned worldSyncMachine; pendingTick/queuedTick/simPaused booleans deleted; dispatchSyncEvent sole mutation path |
| ADR-006 | save schema is an explicit compile-enforced codec layer; corrupt input rejects honestly — no sanitizers, backfills, or silent repairs | ACTIVE | persistence/codec exhaustiveness-by-construction; SaveValidationError paths; JSON-boundary collection tripwire; derived avatars/transientContext rebuilt at load; save v1.26.0 |
| ADR-007 | UI reaches engine only through intentional presenter modules (types/format/constants/reads/interactive/actions/utils); entities carrying fog-hidden fields must cross as projections, type-only raw contracts otherwise | ACTIVE | presenterBoundary contract (zero engine value-imports in pages/components/hooks); dissolved engineAccess/worldAccess/uiModels grab-bags; npcFog audit extended to pages/ with talentSeed leaks routed through perceivedTalentSeed |
