# Deferred sumo backlog — consolidated from completed session plans (2026-11-29)

Sweep of all Basho/sumo session plans (formerly `~/.devin/plans/`). Every plan
verified item-by-item against the codebase and git history: **all 9 are
complete and were deleted**. The deferred items they left behind are now
**all resolved** (D1/D2/D3 below — D3's balance watch confirmed healthy in
the v15 25-yr diagnostic). Repo-canonical registers remain
`docs/plans/megaplan.md` §3 and `docs/audit/bug-registry-v22.md`.

## Deferred items

### D1 — O8 yokozuna-count terminal drought ✅ RESOLVED 2026-11-29

25-yr probe (v6) proved the vacancy-relief paths fire (promotions at Y2034 /
Y2038 / Y2043), but a terminal drought ran 2045→2049: no ozeki won an 11+ yusho
in ~30 basho, and relief is yusho-gated, so a weak-ozeki cohort can out-wait the
valve.

- **Fix landed:** deep-drought relief — after `YOKOZUNA_VACANCY_DEEP_STREAK`=8
  vacant basho, consecutive 13+ jun-yusho promote (no yusho required), ordered
  ahead of the broad 13+ prestige gate in the else-if chain.
  `src/engine/banzuke/publish/performance.ts` + 3 regression tests.

### D2 — `StrategicPlanner` includes()-over-Set ✅ RESOLVED 2026-11-29

`StrategicPlanner.ts` `hasYushoLeaderInHeya` / `involvedInRivalryCluster`
iterated leaders × roster per heya per plan. Now a WeakMap-keyed inverted
index over the `LeaguePerception` object (rebuilt per pass → no staleness):
one O(leaders+clusters) build, then O(roster) per heya.

### D3 — Small-stable structural deficit ✅ ADDRESSED 2026-11-29 (watch confirmed healthy in v15)

v7 confirmed the WARN persists (~7-10/36 heyas chronically insolvent).
`JSA_STABLE_WEEKLY_GRANT` 50k → 120k — the figure predated roster-scaled
overhead and left ~¥200k/wk structural deficit on small stables. Effect is
progressive (noise for big stables, ~35% deficit cut for the bottom tier).
**v15 25-yr diagnostic confirmed the trajectory downward**: transient
26-27/45 at genesis settle → chronic core ~8-14/46 steady-state (better than
the documented ~7-10/36 band). No further lever needed; residual WARN is a
small hard core, not a growing deficit.

**2026-12-03 re-measurement (5-yr paired diagnostic, seed sim-25yr-diagnostic-v2,
pre-cultural `186bf1c6b` vs merged cultural tip `4994c8dd8` — byte-identical in
both runs, so pre-existing and cultural-neutral):** insolvency counts 7→16→16→15
across years 2026-2029 with average funds declining ¥16.5M→¥12.1M and worst-heya
min −¥15.4M. Years 1-5 are still inside the v15 genesis-settle transient window,
so this does not contradict the steady-state verdict — but two new observations
need classification in any future economy pass: (a) even multi-sekitori stables
(Kokonoe 6sek, Oshima 5-6sek) sit in the insolvent set, i.e. the deficit is not
exclusively small-stable; (b) `succession_no_heir` closures accumulate steadily
(0→2→4 heyas by year 4), an heirless-succession funnel issue distinct from cash.
A full 25-yr re-run on the merged tip is the confirming measurement.

### D4 — Engine worker bundle weight reduction ⏸ OPEN (cap re-baselined 2026-12-03 as interim)

`engine.worker` is a fully self-contained bundling of the entire static
engine (tick, npc, generation, economy, governance, uranai, person-identity)
and measured **1,182,403 bytes** against the **1,000,000-byte** budget on
2026-12-03. Analysis found no waste or duplication to carve out cheaply:
bard domain JSONs are already lazy-loaded shared chunks, and worker-internal
chunk splitting would only re-slice the same bytes rather than reduce them.
The cultural/person-identity slices contributed roughly half the breach
(~100-150KB minified of the 182KB overage) as legitimate feature growth.

- **Interim:** budget re-baselined 1.0MB → 1.25MB with documented
  justification in `tests/slow/audit/bundleBudget.test.ts` (user-approved
  2026-12-03).
- **Deferred real work:** a long careful engine-weight reduction effort —
  candidate levers are dead-weight audit inside the statically-inlined
  subsystems (npc/tick/generation), slimmer serialization of hot type
  unions, lazy-loading simulation phases where determinism permits, and
  reviewing whether the worker genuinely needs every narrative/press system
  statically linked. Any reduction work must preserve byte-level determinism
  and re-measure with `bench-pipelines` + the bundleBudget gate.

### D5 — U20 cultural-compatibility interaction consumption 🔶 PARTIAL (core landed; staff leg open)

The uranai/cultural plan (section 3.4) requires folklore compatibility to
influence the cultural *response* at actual interaction completion —
`MentorshipService`, `SparringService`, `DegeikoService`, staff weekly
context — with shared experience dominant. Verified 2026-12-03: none of those
services reference compatibility/aishō at all, and no `culturalInteractions`
test suite exists. What landed instead is display/social texture (stable
aishō climate, interview mentions, profile display). Hard constraints from
the plan: shared experience must dominate; compatibility stays folklore-only
with zero objective ability/training/health/morale-math/judging/bout-outcome
effect; consume once per completion, never farmed by repeated assignment;
no O(N²) all-pairs precomputed matrix. Test-first per the plan contract:
write the U20 suite before touching the interaction services.

**2026-12-03 update:** core implemented and verified — `interactionResponses.ts`
wired into mentor/sparring/degeiko weekly completion; 7-test U20 suite green
covering once-per-completion, anti-farming, shared-experience dominance,
directional asymmetry, no-matrix structure, and cross-heya degeiko; 225
training/uranai/merge regression tests green. **Remaining open leg:** staff
weekly context — no pairwise staff-completion event exists in the current
staff system, so there is nothing to hook without first defining what a staff
interaction completion is; needs a design decision before implementation.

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
- `docs/plans/megaplan.md` §3 is the canonical deferred register; D1–D3 folded
  in as resolved at the 2026-11-30 harmonization pass.
- Live watch items live in `docs/audit/bug-registry-v22.md` (v15 residuals +
  the two remaining §2 open rows: V20-E20, V20-D1 `jsaFee` sliver).
