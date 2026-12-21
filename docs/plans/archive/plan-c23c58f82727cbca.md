# Fix e2e smoke tests — validated, test-first plan

> **STATUS: COMPLETE AT CLOSURE, REOPENED BY A POST-CLOSURE REGRESSION — verified 2026-12-20. Do not archive yet.**
> Evidence for closure: commit `8d996547d` landed the planned implementation. In a detached clean worktree at that commit on 2026-12-20, the six targeted unit test files passed (`6 passed`, `26 tests`), `bun run type-check` exited 0, `search-oyakata` passed individually in 37.5s, and the full smoke project passed `7 passed (2.5m)`. Production anchors are present at current HEAD: worker `syncAndDigest` posts `WORLD_UPDATED` before digest/completion (`src/engine/worker/runtime.ts:75-87`), `workerUpdatePending` disarms only after reference-equal commit (`src/state/game/provider/useWorkerSync.ts:88-118`), world-mutation dispatch returns acceptance (`src/state/game/provider/useFlowActions.ts:48-58`), `confirmEndBasho` does not navigate on a dropped command (`src/hooks/useBashoPageState.ts:146-154`), the debug bridge exists (`src/state/game/GameContext.tsx:56-65`), global overlays render inside the root route (`src/app/routes.tsx:75-88`), and the orphaned-scrim sweep exists (`src/app/App.tsx:17-47`).
> Current regression evidence: at post-D13 HEAD the same full smoke run ended `1 failed / 7 passed`; the only failure was `search-oyakata.e2e.test.ts:200` with `talent pools populated after advancing the sim — Expected true / Received false`. A sequential single-spec rerun failed the same way at the 300s test timeout, so this is not merely parallelization flake. A direct engine probe at commit `4b3c77435` with seed `search-oyakata-e2e-v1` still populated visible pools by day 14 (high_school 371 hidden/29 visible, university 222/28, foreign 127/23), so the failure is not a simple “engine never refreshes pools” outage; it needs a fresh traced investigation of the interactive worker/decision-halt/UI-convergence path. The clean re-run attempted during verification was invalidated because a foreign workstream began editing production files mid-run (including a transient `battleShared.ts` parse error), so there is no clean current full-suite signal beyond the two consistent search failures already observed.
> Honest scope note: the exact central helper names prescribed in Phase 3 (`readStoreSnapshot`, `waitForWorkerIdle`, `sendWorkerCommand`) are not present even at `8d996547d`; the landed fix used spec-local/helper-inline synchronization instead. The outcome gate was nevertheless green at closure. Treat the current search failure as a new regression or reopened residual, not as proof that the Dec-5 implementation never worked.

Repair the four failing smoke specs by migrating stale world/store probes, hardening the Playwright harness around worker synchronization, and fixing three small validated sync/UI-honesty defects in app code — with all unit tests written and failing before any production implementation, and golden-path/workstream runtime work gated on traced reproduction evidence.

## Validation of the draft plan — verdicts integrated

Each draft finding/assumption audited against the codebase. Verdicts: **APPROVED** (evidence confirms), **PARTIAL** (real but materially mischaracterized), **DISPROVEN**, **UNCERTAIN** (cannot confirm without reproduction).

### Draft finding 1: stale post-segmentation world paths in specs — **APPROVED**
- `cultural-flow.e2e.test.ts` reads `w.culture` (line 114+), `w.events`, `w.pendingDecisions`. Verified against `src/engine/types/world.ts`: culture is `world.narrative.culture` (narrative segment, `events` required), decisions are `world.decisions.pendingDecisions`. This alone deterministically fails the `waitForFunction` at line 85 — the 20s timeout after "Save policy" in the report is fully explained. Production culture path is sound end-to-end (`cultureCommands.test.ts` proves `SET_RITUAL_POLICY` round-trips through `world.narrative.culture` in the real worker).
- `search-oyakata.e2e.test.ts` reads root `w.pendingDecisions` (lines 151/207/224) and root `w.playerKnowledge` (lines 289-301/386). Verified live paths: `decisions.pendingDecisions`, `recruitment.playerKnowledge` (`src/presenters/worldAccess.ts`, `src/engine/recruitment/scoutingStore.ts` never write a root key). Because the decision-resolution loop never sees decisions, the pool never gets scouted — the 300s timeout is explained.
- `workstream-features.e2e.test.ts` reads `world.mediaState` — live path `world.economy.mediaState`. This only voids the recap assertion (loop continues regardless), so it is a coverage defect, not the timeout cause. Draft's framing is correct.

### Draft finding 2: stale `pendingTick`/`queuedTick` probes — **APPROVED, and upgraded to primary harness defect**
- Commit `c8b1b8bbf` deleted the flat booleans; `store.pendingTick` is now `undefined` forever, so the spec-local `idle()` helpers (`cultural-flow:26`, `search-oyakata:109/116/225/255/358`) evaluate `!undefined === true` and return immediately. Commands fire mid-tick and `sendCommand` silently drops them (gameStore drops all non-PAUSE/RESUME commands while `worldSync.workerBusy`, surfacing only `commandRejected`). This is a second, independent, deterministic failure cause in both specs — arguably more important than the world paths because it corrupts the entire command sequence, not just assertions. helpers.ts:736-738 itself was migrated correctly; the spec-inline copies were not.

### Draft finding 3: search graft corrupts the segmented world — **APPROVED**
- The graft replaces `recruitment` with `{ talentPool }` only (dropping `playerKnowledge` and any sibling fields) and overwrites `economy: {}` wholesale, destroying `mediaState`/`sponsorPool`/`governanceLog`. Also confirmed: raw `LOAD_WORLD clientRevision: 0` bypasses the uiWorldRevision path. Mitigation validated as feasible: after `waitForWorkerIdle`, a raw load does not corrupt machine state (`acknowledgedRevision` uses Math.max; `syncInFlightRevision` is null when idle), so the graft is *safe but ugly*. A canonical debug bridge (`window.__BASHO_GAME_ACTIONS__` exposing `updateWorld`+`syncWorld` from the provider) is approved as the preferred option because the repo already exposes `__BASHO_WORLD__`/`__BASHO_STORE__` debug handles unconditionally — it is consistent, small, and exercises the real sync path. Cost is one useEffect in GameContext.

### Draft finding 4: workstream pointer-event deadlock — **APPROVED as symptom; root cause RE-ATTRIBUTED; harness remedy PARTIALLY DISPROVEN**
- The 522s click-retry log against `<div data-state="open" aria-hidden="true" class="fixed inset-0 z-50 bg-scrim/80">` is confirmed in the artifact.
- **New evidence this validation:** the final page snapshot of the same failed run shows the app back at the menu/wizard ("Resume Career" + "Select your stable"). The world-loss/unintended-redirect symptom is therefore **real in the Dec-5 run, not a stale artifact**. `useRequireWorld` redirects only when `!world && !workerWorld` and autosave restore is impossible or exhausted — so something nulled or lost the world mid-test (candidates: worker error/never-loaded world, null-world `WORLD_UPDATED`, restore race). The orphaned scrim is most plausibly a *downstream* effect: the route unmounted while a Radix dialog was open/closing, orphaning its overlay. This inverts the draft's implicit causality — the scrim is the victim, not the villain.
- **PARTIALLY DISPROVEN remedy:** the draft proposes harness code that removes/neutralizes orphaned scrim elements. Deleting React-owned DOM nodes risks fighting React's reconciler and masks the upstream product bug. Corrected approach: detect/log overlay state, use bounded DOM-level clicks for sim-driving (they bypass hit-testing entirely, so an orphaned scrim cannot deadlock the test), never delete overlay nodes in harness code, and fix the upstream world-loss in product code once reproduced.
- Also confirmed: `App.tsx`'s existing sweep clears only body `pointer-events`, not overlay divs; `repairStaleOverlayState` likewise never removes the scrim. Consistent with the above.

### Draft finding 5: golden-path machine-guns week clicks — **APPROVED as harness defect; stall root cause UNCERTAIN**
- helpers.ts clicks advance every ~700ms regardless of `workerBusy`; clicks 2+ are dropped by `sendCommand`. Dropped clicks are harmless to the engine but the harness then misreads the UI state. The trace shows three clicks then permanent fall into the "controls briefly unmount" branch — root cause NOT confirmable from artifacts (no console, no trace: see finding 13). Ranked hypotheses carried into repro step: (a) worker error/stuck tick; (b) `shouldHaltAdvance` re-halting on same-week decisions/events with no resolvable dialog; (c) onboarding tour opening *after* the 1s `dismissOnboardingTour` probe (world generation under parallel load exceeds 1s — the tour trigger fires on the first `WORLD_UPDATED`, which can land after the probe) hiding the app tree under `aria-hidden` with no open dialog content for `resolveCrisisIfPresent` to find; (d) overlay/aria-lock residue. Hypothesis (c) is newly strengthened by the trigger-timing reading of `checkTourTrigger` and is cheap to eliminate deterministically (suppress tours in non-onboarding specs).

### Draft finding 6: worker-event ordering race — **PARTIAL: inversion real, severity reassessed, scope expanded**
- Confirmed in `src/engine/worker/runtime.ts`: `syncAndDigest()` posts `DIGEST_UPDATED`/`TICK_COMPLETED` **before** `WORLD_UPDATED`. Non-tick command paths likewise post digest before world. The inversion is real.
- **Severity correction:** the worker's canonical world is already final when completion is posted, so commands sent in the gap operate on correct worker state — this is not a world-corruption race. The genuinely broken invariant is adjacent: **`workerUpdatePending` is a lie**. `useWorkerSync` dispatches `workerWorldApplied` in the `onWorldUpdated` callback *before* `startTransition(() => dispatch(updateWorld))` has even been scheduled — the machine facet that `requiredWorldSyncActions` uses to gate `LOAD_WORLD`/tick-drain clears in the same microtask it arms, so it never actually gates anything. This is a **new validated finding** the draft missed, and it is the correct framing for the fix.
- Approved production changes (both, minimal):
  1. Reverse `syncAndDigest` ordering: `WORLD_UPDATED` before digest/completion. `WORLD_UPDATED[clearsPendingTick]` already clears `workerBusy`, so ordering the world first makes busy-clearing strictly consistent with world arrival. Verified no existing test depends on the inverted order (grep across worker/state/store tests — only count-based assertions).
  2. Make `workerUpdatePending` truthful in `useWorkerSync`: arm on receipt, clear (`workerWorldApplied`) only when `state.world` is reference-equal to the world object that was received (the structured-clone object passes through unchanged identity into the reducer — verified: `updateWorld` stores the object as-is). Stale-drop path still clears via `staleWorkerWorldDropped`. Testability confirmed: `useWorkerSync` takes `startTransition` as a parameter, so a hook-level test can inject a capturing fake.

### Draft finding 7: `confirmEndBasho` navigates even when END_BASHO is dropped — **APPROVED as a real UI-honesty bug, priority downgraded**
- `dispatchWorldMutation` returns undefined; `useBashoPageState.confirmEndBasho` navigates unconditionally. Verified. However: in normal flow the End-Basho control only becomes visible after the day-15 world lands (i.e., after the tick cleared), so the drop window is narrow in practice — it requires overlapping multi-day commands or retries. No evidence links it to the golden failure. Keep as a small test-covered fix, sequenced after the sync-invariant fixes. Requires: `dispatchWorldMutation` returns boolean in `useFlowActions`, `GameContextValue.endBasho` type changes `() => void` → `() => boolean` in `gameContextInstance.ts` (only consumer is `useBashoPageState` — verified by grep; keyboard shortcut callers use simulate* only).

### Draft finding 8: untracked codec files — **APPROVED**; do not touch or revert.

### Additional validated findings absent from the draft
9. **(folded into 6)** `workerUpdatePending` lifecycle is broken at the source.
10. **Workstream world loss is real** (see 4) — step 7 scope must explicitly include `useRequireWorld` redirect conditions, null-world worker events, and autosave-restore failure, not just overlays/modals.
11. **Reload rationale correction:** `useRequireWorld` restores the autosave *in place* on cold-boot game routes (B30 logic; reload-restore specs pass), so `page.goto` in cultural-flow is not fatal — but autosave writes are debounced, so a reload can restore a *stale* pre-command world. In-app navigation is still preferred for determinism; the deliberate reload portion keeps the proven reload-restore contract.
12. **`worldSync` idle predicate** must include: `!workerBusy && !tickQueued && !workerUpdatePending && syncInFlightRevision === null`, plus UI convergence (`__BASHO_WORLD__` reference-equal to `workerWorld`) for post-tick waits. Once finding 6's fix lands, `workerUpdatePending === false` implies commit, but the reference check remains a cheap belt-and-braces assertion.
13. **No local traces exist:** `playwright.config` uses `trace: on-first-retry` with `retries: 0` locally, so failures yield only `error-context.md` — which is why the golden/workstream root causes could not be confirmed from artifacts. All repro runs must pass `--trace=on` (or `--trace retain-on-failure`) explicitly.

## Unit test strategy — evaluation and required additions

### Existing coverage (audited, sufficient where noted)
- Sync machine: `worldSyncMachine.test.ts` (10 cases), `v18WorkerSyncOrder` (real provider + fake worker), `v22WorkerLoadSync`, `pendingTickRecovery`, `leaseWriteContract` — good coverage of *intended* machine semantics.
- Command gating: `culturalCommandFlow`, `commandQueue`, `commandRejection`, `gameStore` — drop semantics pinned.
- Worker: `worker.helper`, `workerOwnershipGates`, `v18CommandGuards`, `v22CommandSeams`, `engine.worker.nullWorldTick`, `cultureCommands` — count-based event assertions only; **no ordering assertions** (gap).
- Interactive basho: `flowActionsPendingTick`, `bashoSlice.*` — drop-when-busy pinned; **no acceptance-return assertions** (gap).
- Onboarding: `OnboardingTourDialog` — completion wiring pinned.
- Meta gates: factoryDiscipline, testTimeoutBudget, noSubprocessInUnitTests, weakAssertionAudit apply automatically to new tests.

### New tests required — ALL constructed in Phase 1, before any production edit
- **T1 — worker event ordering** (`tests/unit/engine/worker/worker.helper.test.ts`, extend): for `TICK_DAY` and `TICK_MULTIPLE_DAYS`, assert `indexOf("WORLD_UPDATED") < indexOf("TICK_COMPLETED")` in the posted event sequence; for a non-tick `syncAndDigest` command path, assert `WORLD_UPDATED` precedes `DIGEST_UPDATED`. Fails today (inverted order). No new harness needed — the file already captures `postMessage` sequences.
- **T2 — truthful `workerUpdatePending` lifecycle** (new `tests/unit/state/workerWorldPending.test.tsx`): render `useWorkerSync` directly with fake state/dispatch and a capturing `startTransition` that does not execute its callback. (a) RED: after the `onWorldUpdated` callback fires, `worldSync.workerUpdatePending` must still be true until the reducer world becomes reference-equal to the received world — fails today because `workerWorldApplied` is dispatched immediately. (b) after applying the captured transition and re-rendering with the new world reference, the machine clears the facet. (c) stale drop path: a world older than current `uiWorldRevision` clears the facet without ever committing. Uses MockFactory worlds; no subprocess, no long sims — meta-gate compliant.
- **T3 — END_BASHO acceptance** (extend `tests/unit/contexts/flowActionsPendingTick.test.tsx`): idle → `endBasho()` returns `true`; busy → returns `false` and no dispatch. Plus new `tests/unit/hooks/useBashoPageState.endBasho.test.tsx` (or co-located): with `endBasho` mocked false, `confirmEndBasho` does not navigate; with true, navigates to `/recap`. RED today (returns undefined).
- **T4 — debug bridge** (only if the canonical graft bridge is implemented; small test in the v22/provider test group): `window.__BASHO_GAME_ACTIONS__` exposes working `updateWorld`+`syncWorld`, and using them produces a `LOAD_WORLD` with incremented clientRevision. Written in Phase 1 alongside the others since the bridge decision is already made (approved, preferred).
- **No new unit tests needed for:** cultural command correctness, recruitment knowledge writes, world segmentation/serialization (all covered); e2e harness helpers themselves (validated by the e2e specs they serve; extracting pure idle predicates for unit testing is optional and not required).
- RED-gate: run `bunx vitest run <new/changed test files>` and confirm each new test fails for the intended reason before Phase 2 begins. Record the failure output. Then `bun run test` baseline must otherwise stay green.

## Implementation schedule — strict test-first

### Phase 0 — Traced reproduction, no code edits
Run each failing spec individually with tracing and capture console:
```bash
bunx playwright test tests/e2e/cultural-flow.e2e.test.ts --project=smoke --workers=1 --trace=on
bunx playwright test tests/e2e/search-oyakata.e2e.test.ts --project=smoke --workers=1 --trace=on
bunx playwright test tests/e2e/golden-path.e2e.test.ts --project=smoke --workers=1 --trace=on
bunx playwright test tests/e2e/workstream-features.e2e.test.ts --project=smoke --workers=1 --trace=on
```
Extract worker ERROR/console events and sync-state transitions from traces. Purpose: confirm the deterministic harness failures reproduce post-Wave-4, and capture golden/workstream runtime evidence *before* harness changes mask it. Cultural/search root causes are already proven static defects; their repro is a baseline, not a diagnostic prerequisite.

### Phase 1 — RED: construct all unit tests (T1–T4)
Write/extend the test files above. No production edits in this phase. Verify each fails for the intended reason; verify the rest of `bun run test` remains green.

### Phase 2 — GREEN: minimal production fixes, in dependency order
1. `src/engine/worker/runtime.ts` — `syncAndDigest`: post `WORLD_UPDATED` first, then digest/completion. T1 → green.
2. `src/state/game/provider/useWorkerSync.ts` — truthful `workerUpdatePending`: track the received world object (ref), stop dispatching `workerWorldApplied` in the callback; add an effect that dispatches it only when `state.world` is reference-equal to the tracked object; stale-drop path unchanged. Watch for: unit tests that invoke `onWorldUpdated` directly (v22 group) bypass the store's workerWorld assignment — adjust those tests to set `workerWorld`/use the ref-based semantics honestly, since the e2e graft will no longer use this path. T2 → green.
3. `src/state/game/provider/useFlowActions.ts` — `dispatchWorldMutation` returns boolean acceptance; `endBasho` propagates it. `src/state/game/gameContextInstance.ts` — type update. `src/hooks/useBashoPageState.ts` — navigate to `/recap` only when accepted. T3 → green.
4. `src/state/game/GameContext.tsx` — narrow debug bridge `window.__BASHO_GAME_ACTIONS__ = { updateWorld, syncWorld }` in a useEffect, consistent with existing `__BASHO_WORLD__`/`__BASHO_STORE__` handles. T4 → green.
5. Gate: `bun run type-check` + targeted eslint on changed files + full `bun run test` green.

### Phase 3 — e2e harness + spec migration (test-only edits)
`tests/e2e/helpers.ts`:
- `readStoreSnapshot(page)`: worldSync facets, commandRejected, error, worldVersion.
- `waitForWorkerIdle(page, timeout)`: full idle predicate (finding 12) + short settle.
- `sendWorkerCommand(page, command, opts)`: idle-wait, assert boolean acceptance, fail fast with `commandRejected` detail, optional worldVersion-advance wait.
- `advanceToBasho`: click once, then wait for idle/convergence; never machine-gun clicks; on halt, run decision/crisis resolution then continue.
- Dialog resolution: repair aria/body locks, wait idle before clicking world-backed actions, wait for the decision/dialog to clear afterward, surface store error/rejection in failure messages.
- Overlay policy (corrected per finding 4): detect and log orphaned scrims for diagnostics; use bounded DOM-level clicks for sim-driving/navigation fallback; **do not delete overlay DOM nodes**; never suppress detection of genuinely open dialog content.
- Onboarding: deterministic suppression for non-onboarding specs — pre-seed the localStorage dismissal flag before wizard completion where the spec allows, and close any already-open tour; do not rely on the 1s visibility probe (finding 5c).
- `driveBashoToRecap`: confirm the End-Tournament alertdialog specifically (scope the dialog query, pick the confirm button); after confirmation wait for `/recap` OR `Finalize Basho` OR world/history evidence `END_BASHO` landed; do not break on the expected post-publish "No Active Tournament" empty state; emit compact diagnostics (url, phase, day, sync snapshot, dialogs, rejections) before timeout.
- `SerializedWorld`/`LiveWorldHandle` interface cleanup: remove flat `events` etc., type the segmented shape honestly.

`cultural-flow.e2e.test.ts`: migrate all probes to `narrative.culture`/`narrative.events`/`decisions.pendingDecisions`; replace local idle with shared helper; route commands through `sendWorkerCommand`; use in-app navigation for initial setup; keep deliberate reload with autosave-restore wait. Preserve all assertions unchanged.

`search-oyakata.e2e.test.ts`: migrate probes; replace idle probes with shared helper; fix graft — spread existing `recruitment`, write scouting under `recruitment.playerKnowledge`, delete the `economy: {}` overwrite; re-sync through `__BASHO_GAME_ACTIONS__.updateWorld + syncWorld` and assert convergence (fallback: raw LOAD_WORLD only when fully idle, documented as scaffolding). Keep all search assertions unchanged.

`workstream-features.e2e.test.ts`: `world.economy.mediaState`; bounded overlay-aware `navTo` (normal click with short timeout → diagnose/repair → one DOM-click fallback with diagnostics — never a 500s retry); worker-idle-aware day advancement. Preserve conditional seed-dependent assertions.

`golden-path.e2e.test.ts`: diagnostics/comments only unless Phase 0/4 evidence demands more.

### Phase 4 — sequential verification loop
Per spec, `--workers=1`: cultural-flow → search-oyakata → golden-path → workstream-features. Fix-forward only what evidence proves. If golden/workstream still fail, the trace now exists — classify against the ranked hypotheses (worker error; halt-loop with unresolvable decision; onboarding/aria lock; world loss/redirect per finding 10 — inspect `useRequireWorld` conditions, null-world worker events, autosave failure) and implement the proven product fix with its own RED test first, per the same discipline.

### Phase 5 — full suite + final gates
`bun run test:e2e:smoke` full parallel run. If failures appear only under parallelism while sequential runs pass, investigate with trace evidence before considering any worker-count change — parallelism caps are a last resort and must not mask product races. Final: `bun run test`, `bun run type-check`, lint on changed files.

## Files to modify
- `tests/unit/engine/worker/worker.helper.test.ts` — T1 ordering assertions (Phase 1)
- `tests/unit/state/workerWorldPending.test.tsx` — NEW, T2 (Phase 1)
- `tests/unit/contexts/flowActionsPendingTick.test.tsx` — T3 extension (Phase 1)
- `tests/unit/hooks/useBashoPageState.endBasho.test.tsx` — NEW, T3 (Phase 1)
- provider/v22 test group — T4 + adjustments for direct `onWorldUpdated` invocations (Phase 1/2)
- `src/engine/worker/runtime.ts` — event ordering (Phase 2)
- `src/state/game/provider/useWorkerSync.ts` — truthful pending lifecycle (Phase 2)
- `src/state/game/provider/useFlowActions.ts`, `src/state/game/gameContextInstance.ts`, `src/hooks/useBashoPageState.ts` — acceptance boolean (Phase 2)
- `src/state/game/GameContext.tsx` — debug bridge (Phase 2)
- `tests/e2e/helpers.ts` + the four spec files (Phase 3)
- `playwright.config.ts` — only if repro justifies `retain-on-failure` tracing (optional)

## Verification
- [ ] Phase 1: new tests fail for intended reasons; rest of suite green
- [ ] Phase 2: `bunx vitest run` targeted files green; `bun run test` full green; `bun run type-check`; eslint changed files
- [ ] Phase 4: each spec passes individually with `--workers=1`
- [ ] Phase 5: `bun run test:e2e:smoke` full suite green

## Risks / considerations
- Smoke suite is inherently long (golden/workstream several minutes each); verification cost is dominated by e2e.
- The `workerUpdatePending` fix changes synchronization timing semantics (tick drain now genuinely waits for React commit). Pinned semantics tests (v18/v22) may need honest updates if they encoded the broken behavior — adjust tests only where they asserted the lie, never the other way around.
- Reversing worker event ordering is small but central; mitigated by T1 + full unit suite + traced e2e.
- The search graft remains artificial scaffolding even when canonical — acceptable, isolated, non-destructive.
- Do not touch the untracked codec files (`src/engine/persistence/codec/`, `tests/unit/engine/persistence/codecCore.test.ts`).
- Backwards compatibility with save files is explicitly not a constraint (user directive); no migration shims will be added for test-only concerns.
