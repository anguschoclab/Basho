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

## Verified fix log

| Lever / capability | Direction | Status | Evidence (file:line) | Resolution |
| --- | --- | --- | --- | --- |
| RECRUIT_SPONSOR / organic sponsor re-acquisition | player→NPC | symmetric (fixed 2026-12-02) | `src/engine/npc/ticks.ts:85` — NPC monthly evaluation was live all along; the true defect was economic, not reach: churn stamped `active:false` while `filterEligibleSponsors` skips inactive, draining the finite worldgen pool one-way | `5107e1543` — churn is now free-agency (active, re-recruitable, soured sentiment leading the affinity sort); probe-measured league sponsor income restored to 9,450k/wk from 1,875k/wk. Remaining minor gaps documented in the commit: no brand-new pool entrants over a campaign, no same-heya re-sign cooldown |

## Sweep pending

Run the `player-npc-parity` skill to populate: Sweep A maps every remaining `EngineCommand` to an NPC reach path (agents in `src/engine/npc/agents/`, `npcAIWorkers`, `npc/strategy/` calculators, `npc/ticks.ts`, in-phase behaviors, `npc/handlers.ts`, `fillVacanciesForNPCWithBidding`); Sweep B maps every `AgentDecisions`/`executeAgentDecisions` behavior to a player lever or the `NPCAgentFeed` surface; Sweep C verifies shared-rule parity and fog symmetry (`perceived*` channel only).
