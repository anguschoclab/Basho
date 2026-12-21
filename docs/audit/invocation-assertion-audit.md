# Invocation assertion audit

Generated from `scripts/audit/report-invocation-assertions.ts`. Every negative-bare and cardinality-only invocation assertion in tests/, with companion-evidence classification. Review evidence, not automatic proof of legitimacy.

## Totals

- negative-bare: 100
- cardinality-only: 155
- invocationAnyMatcher (expect.any/anything in With-assertions): 17
- with positive invocation control in same test: 130
- with state/return sibling evidence: 114
- with exact-args sibling evidence: 84
- isolated (zero sibling assertions — highest-risk): 52

## Isolated occurrences (no companion evidence in the same test)

| file | line | form | callee | test |
| --- | --- | --- | --- | --- |
| `tests/unit/build/bootstrap-deferred.test.tsx` | 43 | cardinality-only | `loadDomainsMock` | initializeApp calls BardEngine.loadDomains via dynamic import |
| `tests/unit/build/bootstrap.test.ts` | 69 | cardinality-only | `mockRender` | renders <App/> after loadDomains() resolves |
| `tests/unit/components/ClickableName.test.tsx` | 111 | negative-bare | `parentHandler` | calls e.stopPropagation() on click |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 123 | cardinality-only | `onInteract` | fires on Enter on the widget itself |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 130 | cardinality-only | `onInteract` | fires on Space on the widget itself |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 140 | negative-bare | `onInteract` | ignores Enter bubbled up from a child button |
| `tests/unit/components/FactionStep.test.tsx` | 98 | cardinality-only | `defaultProps.onNext` | Next button calls onNext |
| `tests/unit/components/game/boutCardComponents.test.tsx` | 75 | cardinality-only | `onConfirm` | clicking the confirm control fires onConfirm |
| `tests/unit/components/game/MatchDayViewer.test.tsx` | 333 | negative-bare | `onBoutClick` | ignores clicks on matches without a resolvable boutId |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 131 | cardinality-only | `onRemoveMentor` | calls onRemoveMentor when remove is clicked |
| `tests/unit/components/KeshoEditor.test.tsx` | 58 | cardinality-only | `mockSetKeshoConfig` | clicking a preset applies its colors via the editor |
| `tests/unit/components/layout/GlobalEntitySearch.test.tsx` | 275 | negative-bare | `spy` | onFocusGlobalSearch subscription is cleaned up on unmount |
| `tests/unit/components/layout/HolidayDialog.test.tsx` | 69 | cardinality-only | `onCancel` | calls onCancel when cancel is clicked |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 89 | cardinality-only | `onClick` | calls onClick handler when row is clicked |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 99 | cardinality-only | `onClick` | calls onClick handler on Enter and Space keydown |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 108 | negative-bare | `onClick` | ignores non-activation keys on rows |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 85 | cardinality-only | `onBuild` | calls onBuild when build button is clicked |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 207 | cardinality-only | `onUpgrade` | calls onUpgrade when upgrade button is clicked |
| `tests/unit/components/RequireWorld.test.tsx` | 79 | negative-bare | `mockNavigate` | does not call navigate when world exists |
| `tests/unit/components/SaveSlotManager.test.tsx` | 211 | negative-bare | `mockImportSave` | no file selected → importSave not called |
| `tests/unit/components/shared/RikishiEntityLink.test.tsx` | 48 | negative-bare | `onParentClick` | stops click propagation |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 234 | cardinality-only | `onClose` | onClose is wired to Dialog onOpenChange |
| `tests/unit/components/wizard/IdentityStep.test.tsx` | 38 | cardinality-only | `defaultProps.onRandomName` | calls onRandomName when random name button is clicked |
| `tests/unit/contexts/bashoSlice.autosave.test.ts` | 61 | negative-bare | `mockAutosave` | ADVANCE_DAY does not call autosaveWithSignal (reducer purity) |
| `tests/unit/contexts/bashoSlice.autosave.test.ts` | 68 | negative-bare | `mockAutosave` | SIMULATE_ALL_BOUTS does not call autosaveWithSignal |
| `tests/unit/contexts/flowActionsPendingTick.test.tsx` | 78 | cardinality-only | `dispatch` | dispatches %s normally when no tick is pending |
| `tests/unit/electron/logger.test.ts` | 50 | negative-bare | `debugSpy` | debug does NOT log by default (level=info) |
| `tests/unit/electron/mainSecurity.test.ts` | 208 | cardinality-only | `event.preventDefault` | will-navigate blocks navigation to foreign origins |
| `tests/unit/electron/mainSecurity.test.ts` | 236 | cardinality-only | `event.preventDefault` | will-navigate blocks unparseable URLs (fail-closed) |
| `tests/unit/electron/mainSecurity.test.ts` | 273 | cardinality-only | `event.preventDefault` | will-attach-webview prevents attachment |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 26 | cardinality-only | `spy` | generateInitialWorld clears the lanes so a new same-seed world starts clean |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 34 | cardinality-only | `spy` | deserializeWorld clears the lanes so a loaded world replays deterministically |
| `tests/unit/engine/scoutingStore.test.ts` | 46 | negative-bare | `warnSpy` | does not warn when rikishi exists |
| `tests/unit/engine/tick/basho.pipeline.test.ts` | 312 | negative-bare | `worldEngine.simulateBoutsForDay` | advanceOneDay during interim does NOT call phase01_basho_bouts |
| `tests/unit/engine/tick/tickDaily.test.ts` | 305 | negative-bare | `warnSpy` | does not warn when input is within bounds |
| `tests/unit/engine/tick/tickDaily.test.ts` | 335 | negative-bare | `warnSpy` | does not warn when input is within bounds |
| `tests/unit/engine/utils/Logger.test.ts` | 32 | negative-bare | `debugSpy` | suppresses debug when level is info |
| `tests/unit/engine/utils/Logger.test.ts` | 39 | negative-bare | `infoSpy` | suppresses info when level is warn |
| `tests/unit/engine/utils/Logger.test.ts` | 46 | negative-bare | `warnSpy` | suppresses warn when level is error |
| `tests/unit/engine/worker/npcOwnershipGuard.test.ts` | 69 | cardinality-only | `rt.syncAndDigest` | BUILD_INFRASTRUCTURE on the player's heya still applies |
| `tests/unit/helpers/mockGameContext.test.ts` | 43 | cardinality-only | `advanceDay` | accepts method overrides and they win over the no-op defaults |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 44 | cardinality-only | `spy` | / focuses the global search input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 53 | cardinality-only | `spy` | Cmd+K focuses the global search input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 62 | cardinality-only | `spy` | Ctrl+K focuses the global search input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 77 | negative-bare | `spy` | ignores / typed inside an input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 86 | negative-bare | `spy` | ignores plain k (no modifier) so it does not hijack typing |
| `tests/unit/hooks/useOpfsQuotaListener.test.tsx` | 82 | negative-bare | `mockToast` | no toast after unmount |
| `tests/unit/hooks/useSaveSlotManager.continue.test.tsx` | 59 | cardinality-only | `onLoadSuccess` | calls onLoadSuccess when loadFromAutosave returns true |
| `tests/unit/store/commandQueue.test.ts` | 42 | negative-bare | `mockPostMessage` | sendCommand rejects non-tick commands when pendingTick is true |
| `tests/unit/store/commandQueue.test.ts` | 85 | negative-bare | `mockPostMessage` | sendCommand rejects tick commands when pendingTick is true (existing behavior) |
| `tests/unit/store/concurrentStress.test.ts` | 114 | cardinality-only | `mockPostMessage` | rapid tick commands are serialized |
| `tests/unit/store/gameStore.test.ts` | 157 | negative-bare | `mockWorker.postMessage` | second TICK_DAY is dropped while pendingTick is true |

## invocationAnyMatcher occurrences

| file | line | matcher | test |
| --- | --- | --- | --- |
| `tests/unit/contexts/electronStorageProvider.test.ts` | 109 | toHaveBeenCalledWith | starts empty and logs when hydration fails |
| `tests/unit/contexts/gameHelpers.test.ts` | 84 | toHaveBeenLastCalledWith | coalesces a rapid burst into a single save |
| `tests/unit/contexts/gameHelpers.test.ts` | 113 | toHaveBeenCalledWith | immediate option saves synchronously and supersedes a pending debounce |
| `tests/unit/electron/preload.test.ts` | 33 | toHaveBeenCalledWith | exposes electronCustom API via contextBridge |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 33 | toHaveBeenCalledWith | handles winning streak properly by avoiding domination thresholds |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 59 | toHaveBeenCalledWith | handles losing streak properly |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 85 | toHaveBeenCalledWith | handles domination properly |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 113 | toHaveBeenCalledWith | handles domination for P2 properly |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 141 | toHaveBeenCalledWith | handles deadlock properly |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 159 | toHaveBeenCalledWith | handles first meeting properly |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 177 | toHaveBeenCalledWith | handles recent meeting properly (fallback of streak) |
| `tests/unit/engine/storage/saveload.test.ts` | 195 | toHaveBeenCalledWith | returns null and logs error when storage.getItem throws |
| `tests/unit/engine/storage/saveload.test.ts` | 218 | toHaveBeenCalledWith | returns null and logs error when JSON.parse throws (malformed JSON) |
| `tests/unit/engine/storage/saveload.test.ts` | 247 | toHaveBeenCalledWith | returns null and logs error when SerializationService.deserializeWorld throws |
| `tests/unit/engine/tick/tickDaily.test.ts` | 118 | toHaveBeenCalledWith | runs month boundary logic when calendar crosses month |
| `tests/unit/engine/tick/tickDaily.test.ts` | 142 | toHaveBeenCalledWith | runs year boundary logic when calendar crosses year |
| `tests/unit/engine/utils/loggingMigration.test.ts` | 31 | toHaveBeenCalledWith | routes recovery warning through logger.warn with context 'safeCall' |

## Per-file concentration

| file | negative-bare | cardinality-only | isolated |
| --- | --- | --- | --- |
| `tests/unit/engine/storage/electronArchive.test.ts` | 7 | 14 | 0 |
| `tests/unit/engine/storage/OPFSFileSystem.test.ts` | 1 | 17 | 0 |
| `tests/unit/engine/worker/v22CommandSeams.test.ts` | 9 | 1 | 0 |
| `tests/unit/lib/a11y.test.ts` | 4 | 6 | 0 |
| `tests/unit/contexts/gameHelpers.test.ts` | 5 | 4 | 0 |
| `tests/unit/components/SaveSlotManager.test.tsx` | 5 | 3 | 1 |
| `tests/unit/electron/mainSecurity.test.ts` | 2 | 6 | 3 |
| `tests/unit/components/layout/TopNavBar.test.tsx` | 3 | 4 | 0 |
| `tests/unit/engine/storage/opfsArchive.core.test.ts` | 0 | 7 | 0 |
| `tests/unit/hooks/useSaveSlotManager.test.tsx` | 3 | 4 | 0 |
| `tests/unit/build/bootstrap.test.ts` | 1 | 5 | 1 |
| `tests/unit/engine/strategy/NPCStrategyFramework.test.ts` | 1 | 5 | 0 |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 1 | 4 | 3 |
| `tests/unit/engine/storage/saveload.test.ts` | 4 | 1 | 0 |
| `tests/unit/engine/utils/Logger.test.ts` | 3 | 2 | 3 |
| `tests/unit/hooks/useCalendarActions.test.tsx` | 0 | 5 | 0 |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 2 | 3 | 5 |
| `tests/unit/components/saveLoadDialogSignal.test.ts` | 0 | 4 | 0 |
| `tests/unit/contexts/flowActionsPendingTick.test.tsx` | 1 | 3 | 1 |
| `tests/unit/store/commandQueue.test.ts` | 2 | 2 | 2 |
| `tests/unit/store/concurrentStress.test.ts` | 1 | 3 | 1 |
| `tests/unit/components/layout/GlobalEntitySearch.test.tsx` | 2 | 1 | 1 |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 1 | 2 | 3 |
| `tests/unit/components/RequireWorld.test.tsx` | 2 | 1 | 1 |
| `tests/unit/contexts/electronStorageProvider.test.ts` | 1 | 2 | 0 |
| `tests/unit/electron/logger.test.ts` | 3 | 0 | 1 |
| `tests/unit/engine/tick/basho.pipeline.test.ts` | 1 | 2 | 1 |
| `tests/unit/hooks/useSaveSlotManager.continue.test.tsx` | 1 | 2 | 1 |
| `tests/unit/pages/StaffPage.test.tsx` | 2 | 1 | 0 |
| `tests/unit/store/commandRejection.test.ts` | 1 | 2 | 0 |
| `tests/unit/build/bootstrap-deferred.test.tsx` | 0 | 2 | 1 |
| `tests/unit/components/basho/BoutCard.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/boutCanvas/draw.test.ts` | 0 | 2 | 0 |
| `tests/unit/components/ExhibitionBout.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/game/MatchDayViewer.test.tsx` | 2 | 0 | 1 |
| `tests/unit/components/game/perceptionComponents.test.tsx` | 2 | 0 | 0 |
| `tests/unit/components/OnboardingTourDialog.test.tsx` | 0 | 2 | 0 |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 0 | 2 | 2 |
| `tests/unit/components/rikishi/RikishiCarePanelSections.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/training/rikishiIdentityLinks.test.tsx` | 2 | 0 | 0 |
| `tests/unit/contexts/bashoSlice.autosave.test.ts` | 2 | 0 | 2 |
| `tests/unit/engine/archival/retiredRikishiSummarization.test.ts` | 0 | 2 | 0 |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 0 | 2 | 2 |
| `tests/unit/engine/loop/multiDayHalt.test.ts` | 0 | 2 | 0 |
| `tests/unit/engine/tick/tickDaily.test.ts` | 2 | 0 | 2 |
| `tests/unit/engine/worker/v18CommandGuards.test.ts` | 2 | 0 | 0 |
| `tests/unit/hooks/useBashoPageState.endBasho.test.tsx` | 1 | 1 | 0 |
| `tests/unit/hooks/useOpfsQuotaListener.test.tsx` | 1 | 1 | 1 |
| `tests/unit/state/workerWorldPending.test.tsx` | 1 | 1 | 0 |
| `tests/unit/store/gameStore.test.ts` | 2 | 0 | 1 |
| `tests/unit/components/ClickableName.test.tsx` | 1 | 0 | 1 |
| `tests/unit/components/FactionStep.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/game/BanzukeReveal.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/game/boutCardComponents.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/GamePanelsEmptyState.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/KeshoEditor.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/layout/HolidayDialog.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/menu/rikishiIdentityLinks.test.tsx` | 1 | 0 | 0 |
| `tests/unit/components/menu/SaveSlotManagerSections.test.tsx` | 1 | 0 | 0 |
| `tests/unit/components/shared/RikishiEntityLink.test.tsx` | 1 | 0 | 1 |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/ui/EmptyState.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/wizard/IdentityStep.test.tsx` | 0 | 1 | 1 |
| `tests/unit/engine/consolidation/v21Regressions.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/lifecycle/retirementEdgeCases.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/scoutingStore.test.ts` | 1 | 0 | 1 |
| `tests/unit/engine/storage/opfsArchive.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phase01_week_economy.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phase01_week_world_circuit.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_health.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/utils/asyncPool.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/utils/loggingMigration.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/utils/seed.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/worker/npcOwnershipGuard.test.ts` | 0 | 1 | 1 |
| `tests/unit/helpers/domStubs.test.ts` | 1 | 0 | 0 |
| `tests/unit/helpers/mockGameContext.test.ts` | 0 | 1 | 1 |
| `tests/unit/hooks/useDomainsReady.test.tsx` | 0 | 1 | 0 |
| `tests/unit/pages/RikishiPage.retired.test.tsx` | 1 | 0 | 0 |
| `tests/unit/store/culturalCommandFlow.test.ts` | 1 | 0 | 0 |
| `tests/unit/electron/preload.test.ts` | 0 | 0 | 0 |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 0 | 0 | 0 |

