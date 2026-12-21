# Fix e2e smoke tests — revalidated plan with proven talent-pool cadence root cause

Supersedes plan-c23c58f82727cbca.md: integrates a full validation audit of that draft and reframes the reopened search-oyakata regression around a now-empirically-proven engine root cause — the fortnightly talent-pool refresh is gated on exact `dayIndex % 14 === 0` divisibility while the weekly tick cadence is rolling, so any interactive decision-halt displacement permanently disables pool refresh; all new work is scheduled strictly test-first.

> **STATUS: SUPERSEDING VALIDATED PLAN — 2026-12-20.** This file replaces `plan-c23c58f82727cbca.md` as the working plan. The prior plan's Phase 1–2 work (T1–T4 tests + sync/UI production fixes) is **landed and verified at HEAD** — do not redo it. The reopened `search-oyakata` regression is now root-caused with empirical evidence (Finding 14 below) and the remaining work is: (A) a test-first engine fix for the talent-pool refresh cadence, (B) the never-implemented Phase-3 harness hardening, now correctly scoped as secondary.

## Part 1 — Validation verdicts on the original draft (audit complete)

Verdicts: **APPROVED** / **PARTIAL** / **DISPROVEN** / **UNCERTAIN**, with post-closure status.

### Findings 1–8 (carried from the draft's own validation, re-verified at HEAD)

1. **Stale post-segmentation world paths in specs — APPROVED, FIXED AT HEAD.** `cultural-flow` now reads `narrative.culture`, `search-oyakata` reads `decisions.pendingDecisions` / `recruitment.playerKnowledge` (verified in current spec source). These migrations landed and the cultural-flow spec passes at HEAD.
2. **Stale `pendingTick` probes — APPROVED, FIXED AT HEAD.** Spec-local idle helpers now probe `worldSync.workerBusy` (e.g. `cultural-flow:36-42`, `search-oyakata:124-130`). However they probe **only** `workerBusy` — the full predicate mandated by finding 12 was never implemented (see Finding 16).
3. **Search graft corrupts the segmented world — APPROVED, PARTIALLY FIXED.** The graft (`search-oyakata.e2e.test.ts:270-341`) still uses raw `sendCommand LOAD_WORLD clientRevision: 0` and still writes a hand-built `recruitment` object — the canonical `__BASHO_GAME_ACTIONS__` bridge migration was never done, though the bridge itself exists in production (`GameContext.tsx:56-65`). Residual harness debt, not the regression cause.
4. **Workstream pointer-event deadlock / world loss — APPROVED as re-attributed; NOT currently reproducing.** Workstream-features passes at HEAD. The upstream world-loss root cause was never separately confirmed or fixed; treat as latent. Harness remedy correction stands: never delete overlay DOM nodes.
5. **Golden-path machine-gun clicks — APPROVED, NOT reproducing at HEAD.** Golden-path passes. The machine-gun click pattern in `helpers.ts advanceDays` remains as-designed-flaky but harmless because drops are synchronous no-ops.
6. **Worker event ordering inversion + `workerUpdatePending` lie — APPROVED, FIXED AT HEAD.** Verified: `runtime.ts:75-87` posts `WORLD_UPDATED` before digest/completion; `useWorkerSync.ts:88-118` disarms `workerUpdatePending` only on reference-equal commit or stale-drop. T1/T2 exist and pass.
7. **`confirmEndBasho` navigates on dropped command — APPROVED, FIXED AT HEAD.** `useFlowActions.ts:48-58` returns boolean; `useBashoPageState.ts:146-154` gates navigation. T3 exists and passes.
8. **Untracked codec files — APPROVED.** Still present, still foreign-owned. Do not touch.

### Findings 9–13 (the draft's additional findings)

9–12. **Folded/lifecycle findings — FIXED AT HEAD except 12.** Finding 12's mandated idle predicate (`!workerBusy && !tickQueued && !workerUpdatePending && syncInFlightRevision === null` + UI convergence) was **never implemented anywhere** — not in helpers, not in specs. Confirmed by grep: every idle probe checks `worldSync?.workerBusy` alone. This is the core unlanded harness work.
13. **No local traces — STILL TRUE.** `playwright.config` keeps `trace: on-first-retry, retries: 0` locally. Any future repro must pass `--trace=on` explicitly.

### NEW findings from this validation round (2026-12-20)

14. **ROOT CAUSE OF THE REOPENED REGRESSION — PROVEN, not a hypothesis.**
    `tickWeekTalentPool` (`src/engine/generation/TalentPoolMaintenance.ts:92`) gates the fortnightly refresh on `dayIndex > 0 && dayIndex % 14 === 0` — an **absolute-calendar exact-divisibility** check — while the weekly tick itself is a **rolling cadence** (`daysSinceLastWeeklyTick >= 7`, held at threshold across blocked ticks in `haltBlockedTick`, `tickDaily.ts:255-271`). These two cadences align only in pristine, halt-free play. The math: weekly ticks fire at days `t0 + 7k`; the refresh can only ever fire when `t0 ≡ 0 or 7 (mod 14)`. Any blocking decision that suppresses a gate-day pipeline displaces `t0` off that phase, and because blocked days still consume `dayIndexGlobal` while the counter holds at 7, the misalignment is **permanent** — `refreshAllPools` can never fire again for the rest of the save (only the yearly `tickTalentPoolYear` ever refills pools).
    **Empirical proof** (read-only probe replicating the exact worker cadence: genesis seed `search-oyakata-e2e-v1`, 7-day chunks via `advanceDaysFastOrchestrator`, best-case instant resolution of every required decision with its first option):
    - chunk 1 (days 1-7): weekly tick fires pristine on day 7 — pools empty (nothing to reveal; see Finding 15).
    - chunk 2 (days 8-14): a required `kyujo_decision` (`kyujo_RK-1833C777_11`, basho day 11) mints mid-chunk; `shouldBlockTick` suppresses the **day-14 gate itself** — end-of-chunk state `day=14, ctr=7` shows the pipeline never ran on the exact refresh day. Even after instant resolution, subsequent weekly ticks land on days 15, 22, 29… — mod-14 residues `{1, 8}` forever, **never 0**.
    - chunk 5: world frozen at the senshuraku wall (`bashoDay=16`, day 31). Final: `cands=0`, all pools `h0/v0`. **Reproduces the e2e failure exactly, with zero harness involvement.**
    This also explains the probe-vs-spec divergence the prior investigation flagged: the earlier headless probe ran effectively autonomous (no interactive decisions ever mint — `evaluatePendingDecisions` returns early when `autonomousSim`), so gates stay pristine and day-14 refresh lands. The regression trigger post-D13 is that bout-physics/injury tuning now produces a moderate+ injury (hence a blocking kyujo decision) inside the first basho week for this seed; the underlying defect was always there. **This is a real gameplay defect, not test noise**: in interactive play, one unlucky injury near a gate day silently kills the entire recruitment pipeline for a year.
15. **Genesis pools are empty — the first fortnight has a single point of failure.** `WorldFactory.ts:183-187` comments "Initialize and populate talent pools" but the genesis `tickWeekTalentPool` resolution runs at `dayIndexGlobal = 0`, where the `dayIndex > 0` guard blocks refresh and passive reveal has an empty hidden pool to draw from. No candidates exist anywhere until the day-14 refresh — so when Finding 14 kills that one shot, the pipeline is empty until the senshuraku wall freezes the world (~day 31 at the earliest, day ~18 pristine). Additionally, `TICK_MULTIPLE_DAYS` in the worker (`lifecycle.ts:170-216`) never passes `haltOnPendingDecision`, so a 7-day chunk always burns all 7 days even after a decision mints mid-chunk — guaranteeing any decision minted before a chunk's gate day suppresses that gate. (The spec's comment claiming TICK_MULTIPLE_DAYS "halts early" is wrong intra-chunk; the worker only breaks *between* chunks via `shouldHaltAdvance`.)
16. **The spec's decision resolution reads the stale UI world — compounding starvation.** The advance loop reads `pendingDecisions` from `window.__BASHO_WORLD__` (the reducer world, which converges behind the worker under `startTransition` load) and only resolves `d.required` loop decisions. Non-loop crises like the observed `media_firestorm` (a direct `pendingCrisis`, not in `pendingDecisions`) can only be cleared through the CrisisModal DOM — which itself renders from the same stale UI world. Even with perfect timing, the thin `workerBusy`-only idle probe means commands are sent while `workerUpdatePending`/`tickQueued` are still outstanding. Secondary to Finding 14 (best-case resolution still fails) but a real flake source.
17. **First-basho compression amplifies everything.** Genesis leaves `interimDaysRemaining` undefined, so `(undefined ?? 0)` trips every transition threshold immediately: interim→banzuke_reveal day 1, →pre_basho day 2, →active_basho day 3. This is intentional (WorldFactory comment) but means the entire pool-seeding window is days 7-14 of a basho that freezes at the wall around day 18-31 — there is no slack.
18. **`talentPoolSupply.test.ts` cadence coupling.** Existing tests build worlds with `dayIndexGlobal: 70` (70 % 14 === 0) and `week: 10`, so the refresh currently fires inside them. Any cadence change must update these setups explicitly (they pin behavior via `MockFactory.createTalentPool` defaults) — expect 2-4 test files to need mechanical setup adjustments.

## Part 2 — Unit test strategy (revalidated)

### Already landed — do not rewrite (verified present and passing at HEAD)
- T1 `tests/unit/engine/worker/worker.helper.test.ts` — worker event ordering.
- T2 `tests/unit/state/workerWorldPending.test.tsx` — truthful `workerUpdatePending` lifecycle (163 lines).
- T3 `tests/unit/hooks/useBashoPageState.endBasho.test.tsx` + flowActions extension — END_BASHO acceptance.
- T4 `tests/unit/state/debugActionsBridge.test.tsx` — debug bridge.
- `tests/unit/app/routerContextBoundary.test.ts` — overlay mounting.

### NEW tests required — ALL constructed and verified RED before any production edit
- **T5 — cadence displacement unit test** (`tests/unit/engine/generation/talentPoolCadence.test.ts`, new): build a world where the weekly pipeline runs on a non-`%14` day after displacement (e.g. `week: 3, dayIndexGlobal: 15`, pool state `lastRefreshWeek: 1`, empty hidden reserves); assert `tickWeekTalentPool` refreshes pools based on elapsed weeks. Also the inverse: same week but `lastRefreshWeek` one week back → no refresh. RED today (currently keyed on `dayIndex % 14`).
- **T6 — interactive-halt regression test** (`tests/unit/engine/tick/talentPoolHaltRegression.test.ts`, new): replicate the proven failure headlessly at the engine level — genesis world (`generateInitialWorld` small-seed is too heavy for unit/ per meta-gate `noSubprocessInUnitTests` — check the gate; if genesis is disallowed, construct via MockFactory with realistic counters). Simulate: run weekly gates with a blocking decision suppressing the day-14 gate, resolve it late, then assert pools are populated within the next weekly tick. Must fail today and pass after the fix. If `generateInitialWorld` trips the unit meta-gate, the test belongs in `tests/slow/` — decide by running the gate, not by preference.
- **T7 — empty-pool self-healing invariant** (same file as T5): with the pipeline totally empty (`candidates: {}`, empty indices) and cadence not yet due, assert the emergency reseed fires anyway (new defensive invariant — see Phase 2). RED today.
- **T8 — genesis seeding** (`tests/unit/engine/generation/worldFactoryGenesisPools.test.ts` or extended WorldFactory test group): a freshly generated world has non-empty hidden reserves in all three pool types at creation, and `lastRefreshWeek` is stamped to the genesis week so the fortnightly cadence stays aligned. RED today (genesis pools are empty — Finding 15). If genesis cost trips the unit meta-gate/timings budget, this moves to `tests/slow/` under the same rule as T6 — but check whether existing fast tests already call `generateInitialWorld` before deciding (several engine tests do).
- **Harness helpers need no unit tests** (per original draft, still correct) — they are validated by the e2e specs they serve.
- RED-gate: run `bunx vitest run` on the new files, record the intended failures, confirm the rest of `bun run test` stays green. Meta-gates (`factoryDiscipline`, `testTimeoutBudget`, `weakAssertionAudit`) apply automatically.

## Part 3 — Implementation schedule, strictly test-first

### Phase 0 — Traced reproduction: **COMPLETE**
The probe evidence above is the reproduction — no further repro needed for the root cause. (The probe script lived at `/tmp/probe-talent-pool-cadence.ts`; recreate it from this plan's description if needed. Do not commit it.) Optional: one `--trace=on` sequential run of the failing spec to confirm the in-browser manifestation matches, but this is not a blocker — the engine proof is definitive.

### Phase 1 — RED: construct T5/T6/T7/T8, no production edits
Verify each fails for the intended reason. Update `docs/audit/test-timings.json` baseline entries for the new files per AGENTS.md before committing (timings meta-test fails otherwise); pin test-quality baseline entries for foreign in-flight files to their exact HEAD-scanned values when regenerating.

### Phase 2 — GREEN: minimal engine fix (the only production change required for the regression)
1. **`src/engine/generation/TalentPoolMaintenance.ts`** — replace the absolute-divisibility gate with an elapsed-weeks cadence: fire `refreshAllPools` when `world.week - (pool.lastRefreshWeek ?? 0) >= 2` for any of the three pools (they share cadence in practice). In pristine play this is behavior-identical to today (first refresh at week 3 = day 14 — verified: genesis `lastRefreshWeek` initializes to `world.week` = 1, so week 3 − 1 = 2 fires exactly when the old `%14` gate did), which means **zero balance/determinism change for all halt-free play**; only displaced paths change, going from never-refresh to refresh-on-time.
2. **`src/engine/generation/TalentPoolStateService.ts`** — stamp `lastRefreshWeek = world.week` per pool inside `refreshAllPools` (currently never written after creation — the field exists at `types/talent.ts:210` but is dead). Also stamp it in `tickTalentPoolYear` so a yearly refill resets the fortnightly gap instead of double-filling.
3. **Empty-pipeline self-heal** (T7): in `tickWeekTalentPool`, if total candidates across pools is zero (or hidden+visible indices are all empty), refresh regardless of cadence — cheap insurance against any pathological drain (e.g. the emergency demographic floor dumping all hidden into a visible pool that then withdraws en masse).
4. Follow impact-composition rules: `refreshAllPools` builds one impact with minimal patches; per AGENTS.md, plain-object segment values deep-merge, but write explicit fields anyway since `lastRefreshWeek` is per-pool nested state.
5. Update `tests/unit/engine/recruitment/talentPoolSupply.test.ts` (and any sibling whose fixtures relied on `dayIndexGlobal % 14`) so the cadence precondition is explicit in the setup (`lastRefreshWeek` + `week`), not incidental.
6. Gates: T5/T6/T7 green; `bun run test` full green; `bun run type-check` (NOT `bunx tsc`); eslint on changed files.

### Phase 3 — IN SCOPE (user-approved): genesis pool seeding, gated on measurement
The WorldFactory comment documents intent to "initialize and populate" but genesis pools are empty. Seeding at genesis makes scouting meaningful in weeks 1-2 and removes the single-point-of-failure entirely. **User decision: include it, with the measurement gate.**
1. **Test-first:** T8 written RED in Phase 1 alongside T5/T6/T7.
2. **Implementation:** in `WorldFactory.ts:183-187`, resolve a `refreshAllPools` impact during world creation (replacing or augmenting the currently ineffective genesis `tickWeekTalentPool` resolution) so hidden reserves start filled to cap and `lastRefreshWeek` stamps the genesis week. Follow impact-composition rules per AGENTS.md; keep the existing comment honest by updating it to describe what actually happens.
3. **Measurement gate — must pass before the phase is considered done:** run the sim harness per the `sim` skill — at minimum a 2-year headless autosim comparison (pre/post) of debut-age distribution, intake counts, active-population trajectory, and foreign-rikishi limits; ideally the 25-year diagnostic if runtime is acceptable. Expected, acceptable deltas: slightly earlier first signings, healthier week 1-2 scouting intel. Red flags requiring tuning rather than shipping blind: debut-age drift, roster-cap pressure, NPC bidding collapse. Because genesis RNG consumption shifts every downstream stream, determinism double-run must still pass (same seed → same world) — determinism is intra-version, not cross-version.
4. **Ordering note:** implement Phase 3 *after* Phase 2 is verified green in isolation, so the behavior-preserving cadence fix is validated on its own before the balance-affecting seeding lands. They may ship in one commit series but must be separately verifiable.

### Phase 4 — e2e harness hardening (the never-landed Phase 3, correctly scoped as flake-resistance, test-only edits)
Prerequisite: Phase 2 green. None of this is needed to prove the engine fix, but it is required for durable suite health:
1. `tests/e2e/helpers.ts` — implement the canonical helpers originally prescribed: `readStoreSnapshot`, `waitForWorkerIdle` with the full predicate (finding 12: `!workerBusy && !tickQueued && !workerUpdatePending && syncInFlightRevision === null` plus UI convergence for post-tick waits), `sendWorkerCommand` with acceptance assertion and `commandRejected` detail surfacing.
2. `search-oyakata.e2e.test.ts` — migrate the advance loop to read decisions/crises from `workerWorld` (canonical, never stale) instead of `__BASHO_WORLD__`; resolve `pendingCrisis` of type `loop_decision` directly via `RESOLVE_LOOP_DECISION` rather than relying solely on the CrisisModal DOM; migrate the graft to `__BASHO_GAME_ACTIONS__.updateWorld + syncWorld` with convergence assertion (fixes Finding 3 residual).
3. `cultural-flow` / `golden-path` / `workstream-features` — migrate idle probes to the shared helper; keep all assertions unchanged. No overlay-DOM deletion anywhere.
4. Verification per spec sequentially with `--workers=1`, then `bun run test:e2e:smoke` full.

### Phase 5 — final gates
`bun run test`, `bun run type-check`, `bun run lint` on changed files, full smoke suite. If failures appear only under parallelism, investigate with `--trace=on` evidence before any worker-count change.

## Files to modify
- `tests/unit/engine/generation/talentPoolCadence.test.ts` — NEW, T5/T7 (Phase 1)
- `tests/unit/engine/tick/talentPoolHaltRegression.test.ts` (or `tests/slow/` if the meta-gate requires) — NEW, T6 (Phase 1)
- `src/engine/generation/TalentPoolMaintenance.ts` — cadence gate + self-heal (Phase 2)
- `src/engine/generation/TalentPoolStateService.ts` — stamp `lastRefreshWeek` in `refreshAllPools` + `tickTalentPoolYear` (Phase 2)
- `tests/unit/engine/recruitment/talentPoolSupply.test.ts` (+ possibly `phase01_week_talent_pool.test.ts`, `replacementLoop.test.ts`) — explicit cadence setup (Phase 2)
- `docs/audit/test-timings.json` — baseline entries for new test files (Phase 1/2, per AGENTS.md)
- `src/engine/generation/WorldFactory.ts` — genesis pool seeding (Phase 3, in scope)
- `tests/unit/engine/generation/worldFactoryGenesisPools.test.ts` — NEW, T8 (Phase 1; possibly `tests/slow/` per meta-gate)
- `tests/e2e/helpers.ts`, `tests/e2e/search-oyakata.e2e.test.ts`, `cultural-flow.e2e.test.ts`, `golden-path.e2e.test.ts`, `workstream-features.e2e.test.ts` — Phase 4 hardening
- Do NOT touch: untracked codec files, the foreign impact-merge workstream files (`ImpactBuilder.ts`, `impactMerge.ts`, governance/matchmaking files + their tests, `scopedStandings.ts`), or any uncommitted foreign edits.

## Verification
- [x] Phase 1: T5/T6/T7 fail for the intended reasons; rest of `bun run test` green — DONE (T8 also red as designed)
- [x] Phase 2: new tests green; full `bun run test` green; `bun run type-check` exits 0; eslint clean on changed files — DONE, committed c5e843f78
- [x] Determinism spot-check: pristine-play parity confirmed — first population day 14 / week 3 identical pre/post fix
- [x] Probe re-run: populated pools at day 21 (cands=800, h371/v29) despite day-14 gate suppression; final day-31 h316/v84
- [x] `search-oyakata` passes sequentially with `--workers=1` — 30.8s (was 300s timeout)
- [x] Phase 3: T8 green; measurement gate PASS (Y1 debuts 132→149, Y2 steady-state 181→179, medAge 17/16 unchanged, pop equilibrium holds); determinism double-run byte-identical pre+post; landed in ea7bfb16b (user-swept combined commit). Latent scanPool object-shape coverage bug fixed; engineRestoration/globalCupParity couplings updated
- [x] Phase 4: migrated specs pass individually (search-oyakata 30.8s, cultural-flow 21.9s) — committed 34e5487a5; golden-path/workstream-features needed no migration (no machine-level probes — only semantic world waits)
- [x] Phase 4b (autosave-convergence hardening, exposed by first full smoke): two layered defects found and fixed test-side — (1) `readAutosaveSave` read only localStorage, but the web backend is IndexedDB (`basho-saves`/`kv`); (2) the fixed 2500ms post-graft margins were nondeterministic AND the first semantic replacement predicated only on the graft — an intermediate write can carry the graft before the pipeline converges the staff state the Staff-search section depends on. Fixed: IDB-first read in helpers; all four reload flush sites now wait semantically on the exact persisted state each downstream section requires (graft-#1 predicate includes staff presence). Verified: search-oyakata 4/4 consecutive passes ~27s each; cultural-flow solo 22.6s; FULL SMOKE 8/8 in 1.1m incl. search-oyakata under parallel load; typecheck/eslint/test:quality clean; bun run test 12338 passed with only 3 foreign bout-workstream failures (their in-flight oshitaoshi golden-master churn). Root mechanism of the pipeline lag (debounce/coalesce under serialization load) is benign — writes converge within seconds; no production data-loss evidenced.

## Risks / considerations
- **Foreign workstream in flight**: ~29 modified files + untracked audit tests belong to the impact-merge composition workstream. Never `git add -A`; stage exact paths only; do not revert or rebase over them. Re-verify test-quality baseline pinning per AGENTS.md when adding test files.
- **The cadence fix is intentionally behavior-preserving in pristine play** — the strongest available safety property. The only behavioral delta is on halt-displaced paths, which currently can never refresh at all (strictly a bug, not a balance feature).
- **T6 placement**: if `generateInitialWorld` in a unit test trips `noSubprocessInUnitTests` or the timings budget (genesis is heavy), the test moves to `tests/slow/` — but then it cannot gate Phase 2 in the fast loop; compensate by making T5's MockFactory-based coverage thorough enough to pin the cadence semantics directly.
- **Genesis seeding (Phase 3)** is balance-affecting and user-approved with the measurement gate. It is sequenced after the isolated Phase-2 verification so the two changes never mask each other's regressions; if measurement shows unacceptable drift, the tuning belongs in recruitment constants, not in reverting the seeding blindly.
- **Save compatibility** is explicitly not a constraint (user directive): existing saves with dead cadences self-heal under the new gate because `lastRefreshWeek` reads back weeks or months in the past, so the first post-load weekly tick refreshes immediately.
- Smoke suite cost is dominated by e2e runtime (~2-4 min per full run); batch verification efficiently.
