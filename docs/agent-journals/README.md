# Agent Journals

Tracked learnings accumulated by the repo's persona agents (formerly the
`.jules/` directory, which was gitignored local memory — these files are now
committed so the knowledge survives clones and teammates).

Each agent's persona lives in `.claude/agents/<name>.md` and instructs the
agent to read its journal here before working and append new findings.

| Agent       | Persona                      | Journal                  |
| ----------- | ---------------------------- | ------------------------ |
| 🏛️ Curator  | `.claude/agents/curator.md`  | [curator.md](curator.md) |
| 📜 Scribe   | `.claude/agents/scribe.md`   | [scribe.md](scribe.md)   |
| ✨ Polish   | `.claude/agents/polish.md`   | [polish.md](polish.md)   |
| 🎭 Bard     | `.claude/agents/bard.md`     | [bard.md](bard.md)       |
| 🧱 Mason    | `.claude/agents/mason.md`    | [mason.md](mason.md)     |
| 🧪 Scout    | `.claude/agents/scout.md`    | [scout.md](scout.md)     |
| 🛡️ Sentinel | `.claude/agents/sentinel.md` | [sentinel.md](sentinel.md) |
| ⚡ Bolt     | `.claude/agents/bolt.md`     | [bolt.md](bolt.md)       |

Merged personas (v22 consolidation): **Palette** folded into Polish (journal
entries carry `_(from Palette, merged)_`); **Lens** folded into Curator
(`_(from Lens, merged)_`); **perf-auditor** and **engine-reviewer** retired —
their checklists live in the `perf-audit` skill and
`scripts/audit/engine-reviewer.ts` + its slow-tier gate.

The seven `*Agent.md` files that used to sit in `.claude/agents/` are design
specs for the in-game NPC oyakata brains (`src/engine/npc/agents/*.ts`), not
coding agents — they now live in `docs/npc-agent-specs/`.

## Journal format

Each entry is dated and carries **Data** (the datum/field involved),
**Learning** (what was verified empirically), and **Pattern** (the reusable
rule). Entries should record only what cost effort to discover — population
rates, scope caveats, reconciliation quirks — not what the code already
makes obvious.
