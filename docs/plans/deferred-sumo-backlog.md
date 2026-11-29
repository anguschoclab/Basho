# Deferred sumo backlog — consolidated from completed session plans (2026-11-29)

Sweep of all Basho/sumo session plans (formerly `~/.devin/plans/`). Every plan
verified item-by-item against the codebase and git history: **all 9 are
complete and were deleted**. This file is the holding pen for the few
genuinely-open items they left behind. Repo-canonical register remains
`docs/plans/megaplan.md` §3 — item 1 is already tracked there.

## Deferred items

### D1 — O8 yokozuna-count terminal drought (P0 watch) — source: `plan-bc885a73` (C1 watch) → `megaplan.md` §1 O8 / §3 P0

25-yr probe (v6) proved the vacancy-relief paths fire (promotions at Y2034 /
Y2038 / Y2043), but a terminal drought ran 2045→2049: no ozeki won an 11+ yusho
in ~30 basho, and relief is yusho-gated, so a weak-ozeki cohort can out-wait the
valve. Pipeline works; this is a **watch item**, not a confirmed bug.

- **Trigger:** recurs in a future `diagnostic-25yr-sim` run.
- **Candidate fix if it recurs:** a relief path that doesn't require a yusho —
  e.g. promotion on consecutive 13+ jun-yusho — per §3 P0 note.
- **Where:** ozeki→yokozuna promotion logic / vacancy relief (see O8 row in
  `docs/plans/megaplan.md` for file refs).

### D2 — `StrategicPlanner` includes()-over-Set (perf debt) — source: `plan-923d4964` Batch C

`src/engine/npc/StrategicPlanner.ts:34,41` and `npcSponsorStrategyHelpers`
deliberately left in place during the perf batch: the existing comment documents
the includes-over-Set trade-off, and a real fix needs a maintained inverted
index (cross-referencing `league.yushoRace.leaders` / `league.rivalryClusters`
per heya), not a Set hoist. Out of scope then; revisit if NPC-AI phase time
matters (`phase01_week_npc_ai` ~110ms/gate in the `__PERF__` trace).

### D3 — Small-stable structural deficit / finance balance (watch) — source: `plan-c1580c00` 25-yr diagnostic notes

Early-game small stables run a structural deficit (subsidy + grant < overhead +
fixed burn) — the insolvency WARN grew to 7 heyas by 2028 in the diagnostic.
Fold-gating + debt-settlement fixes landed since (`d87776fe`, `651406f3`,
`45fe727f`), which resolved the *die-off*; whether the underlying subsidy/burn
balance still produces chronic distress needs confirmation at the next 25-yr
diagnostic. If WARN persists, look at subsidy/grant sizing vs overhead for
small stables — economy balance, not a code fix yet.

## Verified-complete plans (deleted 2026-11-29)

| Plan | Scope | Proof |
| --- | --- | --- |
| `plan-0f409956a063a678` | ai-agent skill | `.claude/skills/ai-agent/SKILL.md` exists, all filter groups present |
| `plan-186934b8af413bf1` | W AA day-15 + digests (AA1–AA18) | commits `a0faa28c`…`88239a8f`, close-out `704ba9f4`, archived `docs/plans/archive/plan-day15-kyushu.md` |
| `plan-448f19ed8715dc61` | perf hot-path + autosave | W1–W6 verified in code (`pipelineRunner` reference-restore, `boutContention` WeakMap, `appendDeduped` early exit, autosave debounce+cap); W7 investigated/dropped; S5 bench added |
| `plan-923d49642776b343` | perf-audit batch A/B/C | commits `160d4594`/`ac23fb1f`/`27dcccf0`/`a19777e0`; gates + determinism PASS |
| `plan-98f60ded93588d09` | dedup W S–W Z | commits `098a86a5`/`084648bd`/`3be5a09d` + final passes + juryo rivalry-heat follow-up |
| `plan-bc885a733445380b` | stable-count + CA/PA + fog | commits `e4ad80ea`…`a154e459`; all workstreams + deferred items shipped |
| `plan-c1580c0063ce7c9c` | JSA realism WS-1–17 | commits `ffd83ecf`…`5de65d19`; calibration + quotas + ichimon map landed |
| `plan-e4eba621fb81cfe4` | megaplan verify + push | commits `b662742c`/`6c783fb7`; `audit/v10-stash-recovery` on origin |
| `plan-f3b8eea2c0ba2fa5` | day-13/14 Z plan doc | `docs/plans/archive/plan-day13-14-kyushu.md`; impl shipped `b590b051` |

## Notes for the next session

- Stable-lords/arena plans (MEGAPLAN V25–V31, horses, warriors, tourney
  classes, secret-scan fix, backlog audit) were left untouched — different repo.
- `docs/plans/megaplan.md` §3 is the canonical deferred register; fold D2/D3
  into it at the next harmonization pass if they remain open.
