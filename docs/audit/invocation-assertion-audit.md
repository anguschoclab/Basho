# Invocation assertion audit

Generated from `scripts/audit/report-invocation-assertions.ts`. Every negative-bare and cardinality-only invocation assertion in tests/, with companion-evidence classification. Review evidence, not automatic proof of legitimacy.

## Totals

- negative-bare: 102
- cardinality-only: 182
- invocationAnyMatcher (expect.any/anything in With-assertions): 0
- with positive invocation control in same test: 158
- with state/return sibling evidence: 138
- with exact-args sibling evidence: 89
- isolated (zero sibling assertions — highest-risk): 25

## Isolated occurrences (no companion evidence in the same test)

| file | line | form | callee | test |
| --- | --- | --- | --- | --- |
| `tests/unit/build/bootstrap-deferred.test.tsx` | 43 | cardinality-only | `loadDomainsMock` | initializeApp calls BardEngine.loadDomains via dynamic import |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 123 | cardinality-only | `onInteract` | fires on Enter on the widget itself |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 130 | cardinality-only | `onInteract` | fires on Space on the widget itself |
| `tests/unit/components/FactionStep.test.tsx` | 98 | cardinality-only | `defaultProps.onNext` | Next button calls onNext |
| `tests/unit/components/game/boutCardComponents.test.tsx` | 75 | cardinality-only | `onConfirm` | clicking the confirm control fires onConfirm |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 131 | cardinality-only | `onRemoveMentor` | calls onRemoveMentor when remove is clicked |
| `tests/unit/components/layout/HolidayDialog.test.tsx` | 69 | cardinality-only | `onCancel` | calls onCancel when cancel is clicked |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 89 | cardinality-only | `onClick` | calls onClick handler when row is clicked |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 99 | cardinality-only | `onClick` | calls onClick handler on Enter and Space keydown |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 85 | cardinality-only | `onBuild` | calls onBuild when build button is clicked |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 207 | cardinality-only | `onUpgrade` | calls onUpgrade when upgrade button is clicked |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 234 | cardinality-only | `onClose` | onClose is wired to Dialog onOpenChange |
| `tests/unit/components/wizard/IdentityStep.test.tsx` | 38 | cardinality-only | `defaultProps.onRandomName` | calls onRandomName when random name button is clicked |
| `tests/unit/electron/mainSecurity.test.ts` | 208 | cardinality-only | `event.preventDefault` | will-navigate blocks navigation to foreign origins |
| `tests/unit/electron/mainSecurity.test.ts` | 236 | cardinality-only | `event.preventDefault` | will-navigate blocks unparseable URLs (fail-closed) |
| `tests/unit/electron/mainSecurity.test.ts` | 273 | cardinality-only | `event.preventDefault` | will-attach-webview prevents attachment |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 26 | cardinality-only | `spy` | generateInitialWorld clears the lanes so a new same-seed world starts clean |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 34 | cardinality-only | `spy` | deserializeWorld clears the lanes so a loaded world replays deterministically |
| `tests/unit/helpers/mockGameContext.test.ts` | 43 | cardinality-only | `advanceDay` | accepts method overrides and they win over the no-op defaults |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 44 | cardinality-only | `spy` | / focuses the global search input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 53 | cardinality-only | `spy` | Cmd+K focuses the global search input |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 62 | cardinality-only | `spy` | Ctrl+K focuses the global search input |
| `tests/unit/hooks/useMainMenuState.test.tsx` | 76 | negative-bare | `createWorld` | does not auto-create when a worker world is already in transit |
| `tests/unit/hooks/useMainMenuState.test.tsx` | 92 | cardinality-only | `createWorld` | creates exactly one world even as seed state updates trigger re-renders |
| `tests/unit/hooks/useSaveSlotManager.continue.test.tsx` | 59 | cardinality-only | `onLoadSuccess` | calls onLoadSuccess when loadFromAutosave returns true |

## invocationAnyMatcher occurrences

| file | line | matcher | test |
| --- | --- | --- | --- |

## Per-file concentration

| file | negative-bare | cardinality-only | isolated |
| --- | --- | --- | --- |
| `tests/unit/engine/storage/electronArchive.test.ts` | 7 | 14 | 0 |
| `tests/unit/engine/storage/OPFSFileSystem.test.ts` | 1 | 17 | 0 |
| `tests/unit/lib/a11y.test.ts` | 4 | 8 | 0 |
| `tests/unit/engine/worker/v22CommandSeams.test.ts` | 9 | 1 | 0 |
| `tests/unit/components/SaveSlotManager.test.tsx` | 5 | 4 | 0 |
| `tests/unit/contexts/gameHelpers.test.ts` | 5 | 4 | 0 |
| `tests/unit/electron/mainSecurity.test.ts` | 2 | 6 | 3 |
| `tests/unit/engine/storage/saveload.test.ts` | 4 | 4 | 0 |
| `tests/unit/hooks/useSaveSlotManager.test.tsx` | 3 | 5 | 0 |
| `tests/unit/components/layout/TopNavBar.test.tsx` | 3 | 4 | 0 |
| `tests/unit/engine/h2h.generateH2HCommentary.test.ts` | 0 | 7 | 0 |
| `tests/unit/engine/storage/opfsArchive.core.test.ts` | 0 | 7 | 0 |
| `tests/unit/hooks/useKeyboardShortcuts.test.tsx` | 2 | 5 | 3 |
| `tests/unit/build/bootstrap.test.ts` | 1 | 5 | 0 |
| `tests/unit/components/dashboard/BaseWidget.test.tsx` | 1 | 5 | 2 |
| `tests/unit/engine/strategy/NPCStrategyFramework.test.ts` | 1 | 5 | 0 |
| `tests/unit/store/commandQueue.test.ts` | 2 | 4 | 0 |
| `tests/unit/engine/utils/Logger.test.ts` | 3 | 2 | 0 |
| `tests/unit/hooks/useCalendarActions.test.tsx` | 0 | 5 | 0 |
| `tests/unit/components/layout/GlobalEntitySearch.test.tsx` | 2 | 2 | 0 |
| `tests/unit/components/layout/page-shell/ListCard.test.tsx` | 1 | 3 | 2 |
| `tests/unit/components/saveLoadDialogSignal.test.ts` | 0 | 4 | 0 |
| `tests/unit/contexts/electronStorageProvider.test.ts` | 1 | 3 | 0 |
| `tests/unit/contexts/flowActionsPendingTick.test.tsx` | 1 | 3 | 0 |
| `tests/unit/hooks/useMainMenuState.test.tsx` | 2 | 2 | 2 |
| `tests/unit/store/concurrentStress.test.ts` | 1 | 3 | 0 |
| `tests/unit/components/RequireWorld.test.tsx` | 2 | 1 | 0 |
| `tests/unit/electron/logger.test.ts` | 3 | 0 | 0 |
| `tests/unit/engine/tick/basho.pipeline.test.ts` | 1 | 2 | 0 |
| `tests/unit/hooks/useOpfsQuotaListener.test.tsx` | 1 | 2 | 0 |
| `tests/unit/hooks/useSaveSlotManager.continue.test.tsx` | 1 | 2 | 1 |
| `tests/unit/pages/StaffPage.test.tsx` | 2 | 1 | 0 |
| `tests/unit/store/commandRejection.test.ts` | 1 | 2 | 0 |
| `tests/unit/build/bootstrap-deferred.test.tsx` | 0 | 2 | 1 |
| `tests/unit/components/basho/BoutCard.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/boutCanvas/draw.test.ts` | 0 | 2 | 0 |
| `tests/unit/components/ClickableName.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/ExhibitionBout.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/game/MatchDayViewer.test.tsx` | 2 | 0 | 0 |
| `tests/unit/components/game/perceptionComponents.test.tsx` | 2 | 0 | 0 |
| `tests/unit/components/OnboardingTourDialog.test.tsx` | 0 | 2 | 0 |
| `tests/unit/components/recruitment/YouthAcademyPanel.test.tsx` | 0 | 2 | 2 |
| `tests/unit/components/rikishi/RikishiCarePanelSections.test.tsx` | 1 | 1 | 0 |
| `tests/unit/components/training/rikishiIdentityLinks.test.tsx` | 2 | 0 | 0 |
| `tests/unit/contexts/bashoSlice.autosave.test.ts` | 2 | 0 | 0 |
| `tests/unit/engine/archival/retiredRikishiSummarization.test.ts` | 0 | 2 | 0 |
| `tests/unit/engine/generation/worldgenDeterminism.test.ts` | 0 | 2 | 2 |
| `tests/unit/engine/loop/multiDayHalt.test.ts` | 0 | 2 | 0 |
| `tests/unit/engine/tick/tickDaily.test.ts` | 2 | 0 | 0 |
| `tests/unit/engine/utils/loggingMigration.test.ts` | 0 | 2 | 0 |
| `tests/unit/engine/worker/v18CommandGuards.test.ts` | 2 | 0 | 0 |
| `tests/unit/hooks/useBashoPageState.endBasho.test.tsx` | 1 | 1 | 0 |
| `tests/unit/state/workerWorldPending.test.tsx` | 1 | 1 | 0 |
| `tests/unit/store/gameStore.test.ts` | 2 | 0 | 0 |
| `tests/unit/components/FactionStep.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/game/BanzukeReveal.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/game/boutCardComponents.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/GamePanelsEmptyState.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/KeshoEditor.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/layout/HolidayDialog.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/menu/rikishiIdentityLinks.test.tsx` | 1 | 0 | 0 |
| `tests/unit/components/menu/SaveSlotManagerSections.test.tsx` | 1 | 0 | 0 |
| `tests/unit/components/shared/RikishiEntityLink.test.tsx` | 1 | 0 | 0 |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 0 | 1 | 1 |
| `tests/unit/components/ui/EmptyState.test.tsx` | 0 | 1 | 0 |
| `tests/unit/components/wizard/IdentityStep.test.tsx` | 0 | 1 | 1 |
| `tests/unit/engine/consolidation/v21Regressions.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/lifecycle/retirementEdgeCases.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/scoutingStore.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/storage/opfsArchive.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phase01_week_economy.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phase01_week_world_circuit.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_health.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/utils/asyncPool.test.ts` | 1 | 0 | 0 |
| `tests/unit/engine/utils/seed.test.ts` | 0 | 1 | 0 |
| `tests/unit/engine/worker/npcOwnershipGuard.test.ts` | 0 | 1 | 0 |
| `tests/unit/helpers/domStubs.test.ts` | 1 | 0 | 0 |
| `tests/unit/helpers/mockGameContext.test.ts` | 0 | 1 | 1 |
| `tests/unit/hooks/useDomainsReady.test.tsx` | 0 | 1 | 0 |
| `tests/unit/pages/RikishiPage.retired.test.tsx` | 1 | 0 | 0 |
| `tests/unit/store/culturalCommandFlow.test.ts` | 1 | 0 | 0 |

