# System Surfacing Audit

> Generated 2026-12-08 by the `system-surfacing` skill — **first full sweep** (prior content was seeded structure). Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

## Method

- Gate suite: `bun run test -- tests/unit/audit` — 76 files / 829 tests green at sweep time (includes 16 `*-surface` tests, `importBoundary`, `route-reachability`, `event-log-categories`, `dtoCompleteness`, `aiSurfacing.contract`, `orphanCatalogFreshness`, `dead-service-wiring`, `duplicateExportGate`).
- Orphan catalog (`.devin/audit/ORPHAN-CATALOG.md`): all entries classified `intentional` — zero genuine orphans.
- Command dispatch: all 75 `EngineCommand` union members have dispatch evidence — the six initially suspect (BUY_MYOSEKI, LEASE_MYOSEKI, LIST_MYOSEKI_FOR_SALE, RETURN_MYOSEKI_LEASE, REQUEST_BAILOUT, SET_TRAINING_STATE) dispatch through the hooks layer (`useMyosekiMarket`, `useEconomyDerived`, `useTrainingState`), which a components/pages/state-only scan misses.
- Write-only scan: every top-level `WorldState` field (38 post-segmentation) checked for reads across `src/presenters`, `src/components`, `src/pages`, `src/state`, and engine consumers.

Layers: **L1 wired** · **L2 surfaced** · **L3 usable** — verdicts per the skill legend.

## Findings — resolved this sweep

| Domain / system | L1 | L2 | L3 | Verdict | Evidence | Resolution |
| --- | --- | --- | --- | --- | --- | --- |
| `world.isInitialSeed` | written at worldgen | none | — | write-only state | `WorldFactory.ts:150` wrote it; serialized both directions; zero logic reads anywhere | **deleted** — field, serialization, and write removed (save v1.24.0) |
| `world.selectedRikishiId` | none | none | — | vestigial dead field | zero writes AND zero reads in all of `src/` — even the NON_PERSISTED justification ("UI selection, not simulation state") outlived the feature; only `idIntegrity` still validated the reference | **deleted** — interface entry, NON_PERSISTED entry, idIntegrity check removed |

## Findings — gate fallout repaired this sweep

| Item | Verdict | Evidence | Resolution |
| --- | --- | --- | --- |
| `CandidateCard` duplicate export | collision | `RecruitingTabSections.tsx` + `TalentPoolSections.tsx` both exported the name after the TalentPoolPage split | renamed to `TalentCandidateCard` in the latter |
| `recruitment-surface` scan miss | scaffolding-follow | the surface test greps `TalentPoolPage.tsx` for `FOREIGN_RIKISHI_LIMIT_PER_HEYA`, which the split moved into the sections file | scan extended to both files — honest coverage, not weakened |

## Verified rows

| Domain / system | L1 wired | L2 surfaced | L3 usable | Verdict | Evidence |
| --- | --- | --- | --- | --- | --- |
| Command dispatch surface (75 commands) | COMMAND_HANDLERS | hooks + pages | routed | fully-surfaced | hooks-layer dispatch verified for the six grep-invisible commands |
| Orphan surface | — | — | — | clean | ORPHAN-CATALOG all-intentional; freshness gate green |
| ~~`world.ftue`~~ | ~~write-only after all~~ | — | — | **DELETED** | the "wired" verdict was a regex artifact — BSD grep `\b` matched nothing literally, so the file-list check hit `tutorialState` readers instead. Rigorous rg recheck: zero UI/engine consumers outside the write path; BashoHistory read `isActive` only to increment its own counter; `suppressedEvents` never read. The FTUE suppression design was never wired — `tutorialState` is the live system. Deleted end-to-end; save schema v1.25.0. **Scan lesson: use rg, not BSD grep, for word boundaries.** |
| `world.heyaBrandIdentities` | engine-internal (kesho factory, succession) | indirect via kesho rendering | — | wired | not write-only |
| `world.dayIndexGlobal` / `activeRikishiIds` / `isInitialSeed`-class internals | engine bookkeeping | n/a | n/a | internal-justified | engine-consumed; never meant for surfacing |

## Segment-subfield scan extension (completed same day)

The follow-up scan extended into all 8 segment interfaces (59 subfields). **No write-only fields found.** Every subfield without UI reads has engine consumers and falls into legitimate classes:

- **tick bookkeeping** — RuntimeControlState (postBashoDays, autonomousSim/Policy, daysSinceLastWeeklyTick, …) — sim-control internals, never meant for surfacing
- **resolution bookkeeping** — activeChains/chainCooldowns, resolvedDecisionIds — chain/decision lifecycle state; the player-visible output arrives through fired events, not raw state
- **NPC-internal/fog-hidden** — perceptionCache, npcScoutingPriorities, npcBidPolicies, bashoNpcPosture — correctly invisible under fog-of-war; npcFog gate enforces the channel
- **consumed-in-engine** — matchmakingOverride (schedule.ts), attendanceState (basho attendance sim), pendingRikishiRequests/pendingDegeikoInvites (pre-resolution queues whose resolutions emit events)

## Coverage honesty note

The sweep leaned on the 829-test gate suite for domain-level L1→L2→L3 verification rather than manual per-domain tracing of all ~40 engine domain dirs. The write-only scan was exhaustive for top-level fields. Segment-nested fields (inside `world.narrative`, `world.economy`, etc.) were NOT individually scanned this pass — a follow-up should extend the write-only scan into segment subfields now that segmentation is complete.

## Follow-ups

1. ~~Investigate the `ftue` vs `tutorialState` parallelism~~ — resolved: `ftue` was write-only (see table); deleted. `tutorialState` remains the live tutorial system.
2. ~~The v22 registry row for `world.matchmakingOverride`~~ — RE-VERIFIED this sweep: now consumed by `schedule.ts:136,400` (torikumi override mechanic) and cleared by `core/world.ts:111`. The original precedent row is stale; no action needed.
