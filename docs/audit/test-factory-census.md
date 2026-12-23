# Test factory census

Generated from `scripts/audit/report-test-factory-census.ts` — exact AST-level classification of factory-shaped definitions in tests/.

## Totals

- files scanned: 1442
- factory-shaped definitions (exact-name + wrappers): 227
- files with local factories: 176
- MockFactory consumers: 0
- engine/utils consumers: 0
- consumers of both: 0

## Allowlist cross-reference

- entries: 173
- AST-stale entries: 3

| stale entry |
| --- |
| `unit/hooks/useSaveSlotManager.test.tsx` |
| `unit/pages/HistoryPage.test.tsx` |
| `unit/presenters/heyaUI.test.ts` |

## Files with local factories

| file | exact-name | wrappers | entity types | MockFactory calls | engine/utils calls |
| --- | --- | --- | --- | --- | --- |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 4 | 0 | heya, oyakata, rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutDurationFatigue.test.ts` | 2 | 1 | match, result, world | 0 | 0 |
| `tests/unit/engine/bout/boutResultApplier.dailyOverride.test.ts` | 3 | 0 | match, rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutTacticAftermath.test.ts` | 2 | 1 | bout, result, rikishi | 0 | 0 |
| `tests/unit/engine/lifecycle/PlayoffResolver.test.ts` | 3 | 0 | basho, rikishi, world | 0 | 0 |
| `tests/unit/engine/loop/LoopDecisionEngine.test.ts` | 3 | 0 | heya, rikishi, world | 0 | 0 |
| `tests/unit/pages/HistoryDashboard.test.tsx` | 3 | 0 | heya, rikishi, world | 0 | 0 |
| `tests/unit/presenters/stableSelectionProjections.test.ts` | 3 | 0 | heya, rikishi, world | 0 | 0 |
| `tests/unit/components/BashoStandingsEvolution.test.tsx` | 1 | 1 | match, result | 0 | 0 |
| `tests/unit/components/ExhibitionBout.test.tsx` | 2 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/game/MatchDayViewer.test.tsx` | 2 | 0 | match, world | 0 | 0 |
| `tests/unit/components/RosterWidget.test.tsx` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/banzuke/BanzukePublisher.absences.test.ts` | 2 | 0 | basho, rikishi | 0 | 0 |
| `tests/unit/engine/bout/bashoMatchIndex.test.ts` | 2 | 0 | basho, match | 0 | 0 |
| `tests/unit/engine/bout/boutAchievements.test.ts` | 1 | 1 | result, rikishi | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.fallsOut.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.stats.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.yusho.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutResolver.gyoji.test.ts` | 2 | 0 | bout, rikishi | 0 | 0 |
| `tests/unit/engine/bout/boutResultApplier.absences.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/boutResultApplier.streaks.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/bout/foulReview.test.ts` | 2 | 0 | bout, gyoji | 0 | 0 |
| `tests/unit/engine/bout/tacticSymmetry.test.ts` | 2 | 0 | basho, rikishi | 0 | 0 |
| `tests/unit/engine/core/idIntegrity.test.ts` | 1 | 1 | candidate, retired | 0 | 0 |
| `tests/unit/engine/npc/personnelWorkerWithdrawal.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/npcAI/economy/foreignSlotPolicy.test.ts` | 2 | 0 | candidate, oyakata | 0 | 0 |
| `tests/unit/engine/npcAI/opponentLearning.test.ts` | 2 | 0 | match, world | 0 | 0 |
| `tests/unit/engine/queries.updateHeyaInWorld.test.ts` | 2 | 0 | heya, world | 0 | 0 |
| `tests/unit/engine/schedule/kyujoFilter.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/tick/phases/npc_ai/memory.test.ts` | 1 | 1 | oyakata, perception | 0 | 0 |
| `tests/unit/engine/tick/phases/phase01_basho_bouts.tactics.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/tick/phases/phase01_basho_bouts.test.ts` | 2 | 0 | match, rikishi | 0 | 0 |
| `tests/unit/engine/tick/phases/phase06_narrative.agent.test.ts` | 2 | 0 | oyakata, world | 0 | 0 |
| `tests/unit/engine/training/TrainingService.test.ts` | 2 | 0 | heya, rikishi | 0 | 0 |
| `tests/unit/engine/world/bashoSlice.integration.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/engine/world/simulateBoutForToday.test.ts` | 2 | 0 | match, rikishi | 0 | 0 |
| `tests/unit/helpers/__audit_verification.test.ts` | 1 | 1 | result, rikishi | 0 | 0 |
| `tests/unit/hooks/useFinancesData.test.tsx` | 2 | 0 | heya, world | 0 | 0 |
| `tests/unit/hooks/useRosterData.test.tsx` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/presenters/bashoNakabi.test.ts` | 2 | 0 | basho, world | 0 | 0 |
| `tests/unit/presenters/governanceProjections.test.ts` | 2 | 0 | heya, world | 0 | 0 |
| `tests/unit/presenters/tsukebitoProjections.test.ts` | 2 | 0 | rikishi, world | 0 | 0 |
| `tests/unit/audit/saveLoadIntegrity.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/basho/BoutCard.test.tsx` | 1 | 0 | match | 0 | 0 |
| `tests/unit/components/basho/BoutPreMatchOverlay.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/dashboard/CalendarWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/FinancesWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/KenshoManagementWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/PromotionPipelineWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/ScoutingWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/StableWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/dashboard/TrainingWidget.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/game/FacilitiesManagementPanel.test.tsx` | 1 | 0 | heya | 0 | 0 |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/game/SparringPanel.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/HeyaPreview.test.tsx` | 1 | 0 | heya | 0 | 0 |
| `tests/unit/components/HoshitoriChart.test.tsx` | 1 | 0 | match | 0 | 0 |
| `tests/unit/components/KeshoEditor.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/layout/TopNavBar.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/components/MyStableTab.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/RecruitingTab.test.tsx` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/components/RosterList.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/contexts/bashoSlice.indexing.test.ts` | 1 | 0 | match | 0 | 0 |
| `tests/unit/contexts/gameHelpers.applyImpact.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/academy/YouthAcademyService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/advisor/foreignSlotAdvisor.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/agents/financeAgent.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/agents/governanceAgent.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/agents/NarrativeAgent.phase.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/agents/rivalryAgent.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/almanac/almanacUpdate.test.ts` | 1 | 0 | match | 0 | 0 |
| `tests/unit/engine/avatar/lifecycleAvatarContinuity.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/banzuke/capacity.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/banzuke/specialPrizes.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/basho/nakabi.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/bout/battleShared.characterization.test.ts` | 1 | 0 | bout | 0 | 0 |
| `tests/unit/engine/bout/boutAI.wiring.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/bout/boutContention.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.birthday.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.careerHigh.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.consecutiveKachi.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.golden.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.kensho.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.monoii.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.replay.test.ts` | 0 | 1 | boutResult | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.rivalry.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.streak.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.unified.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/physicsTrio.characterization.test.ts` | 1 | 0 | bout | 0 | 0 |
| `tests/unit/engine/bout/sevenSevenPressure.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/bout/veteranDecline.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/consolidation/v21Regressions.test.ts` | 0 | 1 | mkResult | 0 | 0 |
| `tests/unit/engine/core/ImpactResolver.test.ts` | 1 | 0 | heya | 0 | 0 |
| `tests/unit/engine/core/SimulationRunner.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/descriptorBands.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/economy/koenkaiBandAdjustment.test.ts` | 1 | 0 | sponsor | 0 | 0 |
| `tests/unit/engine/economy/koenkaiDemands.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/economy/SponsorContractService.hints.test.ts` | 1 | 0 | sponsor | 0 | 0 |
| `tests/unit/engine/economy/SponsorContractService.test.ts` | 1 | 0 | sponsor | 0 | 0 |
| `tests/unit/engine/events/chains/chainService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/events/queuedEventNarrative.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/generation/CandidatePoolService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/governance/dohyoIri.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/governance/GovernanceService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/governance/KihakuService.test.ts` | 1 | 0 | match | 0 | 0 |
| `tests/unit/engine/holidayDigest.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/hotpathEquivalence.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/lifecycle/BashoHistory.test.ts` | 1 | 0 | basho | 0 | 0 |
| `tests/unit/engine/lifecycle/checkYokozunaPromotions.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/lifecycle/PrizeDistribution.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/lifecycle/retirementNarrative.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/lifecycle/yokozunaPromotion.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/loop/crisisSerialization.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/loop/halt.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/narrative/holisticAlignment.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/narrative/nhkNarrativeGaps.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/npc/npcRetirementStrategy.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/npc/npcSponsorStrategyHelpers.test.ts` | 1 | 0 | sponsor | 0 | 0 |
| `tests/unit/engine/npcAI/agentExecution.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/npcAI/mediaAgent.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/npcAI/memoryStore.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/npcAI/npcWeekly.characterization.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/npcAI/planConstraints.test.ts` | 0 | 1 | perception | 0 | 0 |
| `tests/unit/engine/npcAI/planOutcomes.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/npcAI/staffAcademy.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/queries.getHeyaRoster.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/queries.getPlayerHeya.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/recruitment/npcRecruitmentStrategy.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/recruitment/perceivedBidding.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/recruitment/scoutingCalibration.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/services/serviceObjects.characterization.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/strategy/NPCStrategyFramework.test.ts` | 1 | 0 | heya | 0 | 0 |
| `tests/unit/engine/systems/bookmark/BookmarkService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/generation/CandidateBuilder.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/systems/generation/initializeBasho.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/generation/TalentPoolCandidateRemoval.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/systems/generation/talentPoolScouting.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/systems/legacy/BloodlineService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/legacy/BloodlineServiceStatGuard.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/narrative/RivalryService.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/narrative/sparringRivalry.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/phase01_week_staff.integration.test.ts` | 1 | 0 | staff | 0 | 0 |
| `tests/unit/engine/tick/phases/history.bounding.test.ts` | 0 | 1 | bashoResult | 0 | 0 |
| `tests/unit/engine/tick/phases/npc_ai/mood.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/tick/phases/npcSparringAssignment.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_academy.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_health.test.ts` | 1 | 0 | heya | 0 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_welfare.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/pipelineRunner.hardening.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/pipelineRunner.legacyRemoval.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/pipelineRunner.snapshot.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/worker/AcademyCommands.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/hooks/useKenshoData.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/hooks/useRecapDerived.test.tsx` | 0 | 1 | retirementEvent | 0 | 0 |
| `tests/unit/hooks/useTrainingProfile.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/pages/CandidatePoolPage.test.tsx` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/pages/Dashboard.succession.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/pages/EconomyPage.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/pages/InjuryRecoveryPage.domainsGate.test.tsx` | 1 | 0 | world | 0 | 0 |
| `tests/unit/pages/StaffPage.test.tsx` | 1 | 0 | staff | 0 | 0 |
| `tests/unit/pages/TalentPoolPage.test.tsx` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/presenters/actionQueue.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/eventProjections.test.ts` | 1 | 0 | match | 0 | 0 |
| `tests/unit/presenters/exhibitionProjections.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/historyCohortProjections.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/npcAgentProjections.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/officialsProjections.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/projections/bashoProjections.nakabi.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/projections/historyProjections.cohorts.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/projections/recapProjections.kachiNokori.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/recapKihakuProjections.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/recapProjections.test.ts` | 1 | 0 | match | 0 | 0 |
| `tests/unit/presenters/rikishi/transformers/publicInjury.test.ts` | 0 | 1 | historyRow | 0 | 0 |
| `tests/unit/presenters/selectMakuuchiStandings.memo.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/uiModels.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/presenters/youthAcademyProjections.test.ts` | 1 | 0 | world | 0 | 0 |

