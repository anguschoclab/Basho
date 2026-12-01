# NPC Agent Specs

Behavior specifications for the in-game NPC oyakata brains implemented in
`src/engine/npc/agents/*.ts` (`spawnFinanceAgent`, `spawnGovernanceAgent`,
`spawnRecruitmentAgent`, `spawnRivalryAgent`, `spawnNarrativeAgent`,
`spawnCrisisAgent`, `spawnMediaAgent` — orchestrated by `npc/weekly/agents.ts`).

These are **design specs, not invocable coding agents** — they were moved out
of `.claude/agents/` (which is reserved for the repo's coding personas) so the
Task/subagent namespace only holds agents that work on the codebase.

| Spec | Engine module |
|---|---|
| `CrisisAgent.md` | `src/engine/npc/agents/CrisisAgent.ts` |
| `FinanceAgent.md` | `src/engine/npc/agents/FinanceAgent.ts` |
| `GovernanceAgent.md` | `src/engine/npc/agents/GovernanceAgent.ts` |
| `MediaAgent.md` | `src/engine/npc/agents/MediaAgent.ts` |
| `NarrativeAgent.md` | `src/engine/npc/agents/NarrativeAgent.ts` |
| `RecruitmentAgent.md` | `src/engine/npc/agents/RecruitmentAgent.ts` |
| `RivalryAgent.md` | `src/engine/npc/agents/RivalryAgent.ts` |

See `docs/AGENT_ARCHITECTURE_PLAN.md` for the parent architecture, the
`ai-agent` skill (`.claude/skills/ai-agent/SKILL.md`) for the test groups and
the player↔NPC parity invariant, and the `player-npc-parity` skill
(`.claude/skills/player-npc-parity/SKILL.md`) for the full-repo parity sweep
methodology.
