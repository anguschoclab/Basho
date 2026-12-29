---
name: player-npc-parity
description: Audit player↔NPC feature parity across the entire codebase — every EngineCommand the player can trigger should have an NPC-reachable path through the weekly AI loop, and every NPC capability should surface equivalent information through the same perception/fog-of-war channel the player sees. Use whenever auditing whether NPCs can reach a player-facing system (or whether the player can see what NPCs do), checking a new feature for parity before shipping it, hunting NPC cheat-layer divergence or unfair NPC advantages, verifying a new EngineCommand is reachable by rival heyas, or answering questions like "can NPCs do X?", "do NPCs use this system?", "does the player see what NPCs do?", "is this fair to both sides?". Wraps the parity test group (npcFinanceParity, npcFog, npc-legacy-path, npc-wiring, aiSurfacing, player-advisor-integration, isPlayerOwned, npc-ai-integration) into a sweep → classify → fix → verify workflow that regenerates docs/audit/parity-audit.md.
---

# Player↔NPC Parity Audit

NPC heyas are rival managers playing the same game — not a cheat layer. Parity runs in **two directions**:

1. **Player lever → NPC reach.** If the player can do it through the UI, an NPC oyakata must be able to reach the same effect through the weekly AI loop (`phase01_week_npc_ai` — the only canonical NPC loop; `npc-legacy-path` bans the divergent `tickWeekNPC`).
2. **NPC capability → player equivalent + visibility.** If NPCs can do it, the player needs either the same lever or equivalent information — and every NPC behavior must emit a canonical event that lands in the player-facing feed (`projectNPCAgentActivity` → `NPCAgentFeed`).

Ownership derives from `world.playerHeyaId` **only** — `tests/unit/audit/isPlayerOwned.gate.test.ts` fails if an `isPlayerOwned` field creeps back into engine code.

## Sweep A — player levers → NPC reach

Enumerate the `EngineCommand` union in `src/engine/worker/types.ts` (~67 commands). For each command:

1. Find its handler in `src/engine/worker/commands/*.ts` and the engine service it calls.
2. Grep `src/engine/npc/`, `src/engine/tick/phases/`, and `src/engine/generation/` for an NPC path to the same service or effect.

**NPC reach mechanisms to check** (not exhaustive — add new ones as they appear):

- `spawn*Agent` — Finance, Governance, Recruitment, Rivalry, Narrative, Crisis, Media — orchestrated by `src/engine/npc/weekly/agents.ts`, executed by `src/engine/npc/execution.ts`
- Decision workers — `src/engine/npc/npcAIWorkers.ts`, `src/engine/npc/weekly/workers.ts`
- Strategy calculators — `src/engine/npc/strategy/` (`NPCFinanceCalculator`, `NPCGovernanceCalculator`, `npcRetirementStrategy`, `npcSponsorStrategy`)
- Monthly NPC loops — `src/engine/npc/ticks.ts`
- In-phase behaviors — `maybeAssignNPCMentors`, `maybeAssignNPCSparringPairs`, `electFactionPostures`, `resolveAgencyRequests` inside `phase01_week_npc_ai.ts`
- NPC event handlers — `src/engine/npc/handlers.ts` (`handleNPCCrisis`, `handleNPCMediaEvent`)
- NPC recruitment — `fillVacanciesForNPCWithBidding` in `src/engine/generation/TalentPoolNPCRecruitment.ts`

**Legitimately player-only** (document the reason; don't "fix"):

- Meta/session: `START_WORLD`, `LOAD_WORLD`, `PAUSE_SIM`, `RESUME_SIM`, `TICK_*`
- Pure UI state: `BOOKMARK_*`, `ADVANCE_TUTORIAL_STEP`, `SET_TUTORIAL_FLAG`, `COMPLETE_TUTORIAL`, `FINISH_EXHIBITION`
- Player-agent surfaces: `RESOLVE_LOOP_DECISION` (the decision queue is shared — NPCs resolve their own loop decisions in-engine)

Anything else marked player-only needs a written justification in the report.

## Sweep B — NPC capabilities → player equivalent + visibility

For every `AgentDecisions` domain and `executeAgentDecisions` behavior (`src/engine/npc/npcTypes.ts`, `src/engine/npc/execution.ts`):

- Does the player have an equivalent lever or equivalent information surface?
- Does the behavior emit a canonical event (`NPC_MANAGER_DECISION`, `GOVERNANCE_RULING`, `LIFECYCLE_EVENT`, …) that `src/presenters/projections/npcAgentProjections.ts` maps into `src/components/npc/NPCAgentFeed.tsx`? The `aiSurfacing.contract` test enforces this — NPC activity must be visible, not silent.

## Sweep C — shared rules + fog symmetry

- **Same calculators, same constraints** — `NPCFinanceCalculator` must evaluate the rules the player's `FinanceCalculator` reports (`npcFinanceParity` proves it); foreign-rikishi limits, roster caps, and governance thresholds apply identically to NPCs.
- **Fog symmetry** — hidden truth (`talentSeed`, `potentialStats`, `potential.*`) may never reach an agent decision or a player surface; both sides read the `perceived*` channel. `tests/unit/audit/npcFog.audit.test.ts` statically scans `engine/npc`, `presenters`, `components` — apply the same rule manually anywhere outside those dirs.
- **Shared perception** — `src/engine/npc/advisor/AdvisorService.ts` builds player recommendations through the same assessment/perception builders the NPC weekly loop uses. Post-L7 (C13) the finance channel consumes `buildFinanceAssessment` byte-identically to the NPC evaluators (`sharedTruth` test — direct equality assertion), a strictly stronger invariant than the pre-L7 banded-only sharing; league/meta intel rows continue through `buildLeaguePerception` / `buildMetaPerception`. `player-advisor-integration` proves recommendations derive from world state only. Never 'fix' the advisor back to the perception-only path — the divergence was the defect, not the sharing.
- **Seeded RNG only** — all AI rolls go through `rngForWorld`/`rngFromSeed`/`RNGRegistry`; `Math.random()` anywhere in an NPC path is a determinism bug, not just style.

## Gates

```bash
bun run test -- npcFinanceParity player-advisor-integration npc-legacy-path npc-wiring npcFog aiSurfacing isPlayerOwned npc-ai-integration
```

## Report — `docs/audit/parity-audit.md`

Regenerate (don't accumulate dated copies — keep it a living snapshot):

```markdown
# Player↔NPC Parity Audit

> Generated YYYY-MM-DD by the `player-npc-parity` skill. Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

| Lever / capability | Direction | Status | Evidence (file:line) | Action |
| --- | --- | --- | --- | --- |
| OFFER_CONTRACT | player→NPC | symmetric | TalentPoolNPCRecruitment.ts:326 | — |
| … | npc→player | npc-only-justified | … | … |
| … | player→NPC | **GAP** | — | wire via FinanceAgent |
```

Statuses: `symmetric` · `player-only-justified` · `npc-only-justified` · `GAP` (with severity + fix direction, mirroring the bug-registry style).

## Fix patterns

- **New player-facing system** → give NPCs reach: an agent in `src/engine/npc/agents/`, a decision worker, or an in-phase behavior — plus a canonical event so it surfaces. The player side follows the `add-engine-command` skill path.
- **New NPC capability** → expose the equivalent: player lever or same-channel info surface + a feed event. NPC-only power that the player can't see or match is the bug this skill exists to catch.
- **Every fix** → extend or add a contract test (see the `write-engine-test` skill — meta gates reject naive tests).

## Traps

- `selectNPCHeyasForWeek` rotates ~1/3 of NPC heyas off decision-making each interim week — that's a perf lever, not a parity gap. It *is* a finding if a system is structurally unreachable on skipped weeks (never evaluated, not just rotated).
- `docs/ai-audit.md` is a point-in-time WS0 table — its verdicts (e.g. `handleNPCCrisis` "orphaned") may be stale. Re-verify against source before citing it as evidence.
- Interactive-only paths (`SIMULATE_BOUT`, bout animation) are player UX — NPC parity means NPC bouts resolve under the same physics/tactics rules in the tick, not that NPCs get animation.
- Don't "fix" legitimately player-only commands by inventing NPC usage — document the exemption instead.
