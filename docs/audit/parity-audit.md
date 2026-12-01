# Player↔NPC Parity Audit

> Generated 2026-12-01 by the `player-npc-parity` skill — **baseline seeded at skill creation; a full sweep has not yet been run.** Rows below are known-structure seeds, not verified verdicts. Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

## Legend

Statuses: `symmetric` · `player-only-justified` · `npc-only-justified` · `GAP`. Directions: `player→NPC` (player lever, NPC reach) and `npc→player` (NPC capability, player lever/visibility).

## Known player-only commands (documented exemptions)

| Lever | Direction | Status | Evidence | Action |
| --- | --- | --- | --- | --- |
| START_WORLD / LOAD_WORLD / PAUSE_SIM / RESUME_SIM / TICK_DAY / TICK_MULTIPLE_DAYS | player→NPC | player-only-justified | `src/engine/worker/types.ts` — session/meta commands | — |
| BOOKMARK_ENTITY / UNBOOKMARK_ENTITY / UPDATE_BOOKMARK_NOTE | player→NPC | player-only-justified | UI-state only | — |
| ADVANCE_TUTORIAL_STEP / SET_TUTORIAL_FLAG / COMPLETE_TUTORIAL / FINISH_EXHIBITION | player→NPC | player-only-justified | tutorial flow | — |
| RESOLVE_LOOP_DECISION | player→NPC | player-only-justified | shared decision queue; NPCs resolve their own loop decisions in-engine | — |

## Sweep pending

Run the `player-npc-parity` skill to populate: Sweep A maps every remaining `EngineCommand` to an NPC reach path (agents in `src/engine/npc/agents/`, `npcAIWorkers`, `npc/strategy/` calculators, `npc/ticks.ts`, in-phase behaviors, `npc/handlers.ts`, `fillVacanciesForNPCWithBidding`); Sweep B maps every `AgentDecisions`/`executeAgentDecisions` behavior to a player lever or the `NPCAgentFeed` surface; Sweep C verifies shared-rule parity and fog symmetry (`perceived*` channel only).
