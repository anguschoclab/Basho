# Test factory census

Generated from `scripts/audit/report-test-factory-census.ts` — exact AST-level classification of factory-shaped definitions in tests/.

## Totals

- files scanned: 1417
- factory-shaped definitions (exact-name + wrappers): 356
- files with local factories: 271
- MockFactory consumers: 400
- engine/utils consumers: 561
- consumers of both: 105

## Allowlist cross-reference

- entries: 174
- AST-stale entries: 4

| stale entry |
| --- |
| `unit/engine/utils.ts` |
| `unit/hooks/useSaveSlotManager.test.tsx` |
| `unit/pages/HistoryPage.test.tsx` |
| `unit/presenters/heyaUI.test.ts` |

## Files with local factories

| file | exact-name | wrappers | entity types | MockFactory calls | engine/utils calls |
| --- | --- | --- | --- | --- | --- |
| `tests/unit/presenters/entitySearchProjections.test.ts` | 0 | 6 | candidateFixture, heyaFixture, oyakataFixture, rikishiFixture, staffFixture, worldFixture | 7 | 0 |
| `tests/unit/components/stable/SuccessionModal.test.tsx` | 4 | 0 | heya, oyakata, rikishi, world | 0 | 4 |
| `tests/unit/engine/bout/foulReview.test.ts` | 2 | 2 | bout, desperateEast, gyoji, officialsWorld | 0 | 4 |
| `tests/unit/engine/hotpathEquivalence.test.ts` | 1 | 3 | candidate, mkMakuuchi, mkRikishi, worldWithPolicies | 46 | 2 |
| `tests/unit/engine/bout/boutDurationFatigue.test.ts` | 2 | 1 | match, result, world | 1 | 3 |
| `tests/unit/engine/bout/boutResultApplier.dailyOverride.test.ts` | 3 | 0 | match, rikishi, world | 0 | 3 |
| `tests/unit/engine/bout/boutTacticAftermath.test.ts` | 2 | 1 | bout, result, rikishi | 0 | 1 |
| `tests/unit/engine/calendar/juryoCallup.test.ts` | 0 | 3 | mkJuryo, mkMakushita, mkMakuuchi | 0 | 7 |
| `tests/unit/engine/economy/koenkaiBandAdjustment.test.ts` | 1 | 2 | koenkai, koenkaiMember, sponsor | 3 | 5 |
| `tests/unit/engine/lifecycle/PlayoffResolver.test.ts` | 3 | 0 | basho, rikishi, world | 15 | 0 |
| `tests/unit/engine/loop/LoopDecisionEngine.test.ts` | 3 | 0 | heya, rikishi, world | 0 | 2 |
| `tests/unit/engine/npc/npcSponsorStrategyHelpers.test.ts` | 1 | 2 | heyaWithFunds, sponsor, worldWithSponsors | 0 | 22 |
| `tests/unit/pages/HistoryDashboard.test.tsx` | 3 | 0 | heya, rikishi, world | 0 | 0 |
| `tests/unit/presenters/governanceProjections.test.ts` | 2 | 1 | heya, world, worldWithEvents | 0 | 4 |
| `tests/unit/presenters/stableSelectionProjections.test.ts` | 3 | 0 | heya, rikishi, world | 0 | 2 |
| `tests/unit/components/ExhibitionBout.test.tsx` | 2 | 0 | rikishi | 0 | 1 |
| `tests/unit/components/game/MatchDayViewer.test.tsx` | 2 | 0 | match, world | 0 | 1 |
| `tests/unit/components/GamePanelsEmptyState.test.tsx` | 0 | 2 | rel, sponsorOf | 8 | 0 |
| `tests/unit/components/RosterWidget.test.tsx` | 2 | 0 | rikishi, world | 0 | 2 |
| `tests/unit/engine/avatar/lifecycleAvatarContinuity.test.ts` | 1 | 1 | academyWorld, candidate | 3 | 0 |
| `tests/unit/engine/banzuke/BanzukePublisher.absences.test.ts` | 2 | 0 | basho, rikishi | 8 | 0 |
| `tests/unit/engine/basho/maezumoPrelims.test.ts` | 0 | 2 | jk, shinDeshi | 0 | 7 |
| `tests/unit/engine/basho/tsukedashiDebut.test.ts` | 0 | 2 | pendingTdRikishi, tdCandidate | 3 | 3 |
| `tests/unit/engine/bout/bashoMatchIndex.test.ts` | 2 | 0 | basho, match | 1 | 1 |
| `tests/unit/engine/bout/boutAchievements.test.ts` | 1 | 1 | result, rikishi | 0 | 1 |
| `tests/unit/engine/bout/boutNarrative.fallsOut.test.ts` | 2 | 0 | rikishi, world | 0 | 2 |
| `tests/unit/engine/bout/boutNarrative.stats.test.ts` | 2 | 0 | rikishi, world | 0 | 5 |
| `tests/unit/engine/bout/boutNarrative.yusho.test.ts` | 2 | 0 | rikishi, world | 0 | 2 |
| `tests/unit/engine/bout/boutResolver.gyoji.test.ts` | 2 | 0 | bout, rikishi | 0 | 1 |
| `tests/unit/engine/bout/boutResultApplier.absences.test.ts` | 2 | 0 | rikishi, world | 0 | 8 |
| `tests/unit/engine/bout/boutResultApplier.streaks.test.ts` | 2 | 0 | rikishi, world | 0 | 1 |
| `tests/unit/engine/bout/tacticSymmetry.test.ts` | 2 | 0 | basho, rikishi | 2 | 0 |
| `tests/unit/engine/consolidation/v21Regressions.test.ts` | 0 | 2 | mkRel, mkResult | 21 | 1 |
| `tests/unit/engine/core/idIntegrity.test.ts` | 1 | 1 | candidate, retired | 0 | 6 |
| `tests/unit/engine/economy/mergerForeignException.test.ts` | 0 | 2 | foreign, native | 2 | 12 |
| `tests/unit/engine/governance/dohyoIriAttendants.test.ts` | 0 | 2 | attendant, yokozuna | 0 | 7 |
| `tests/unit/engine/npc/personnelWorkerWithdrawal.test.ts` | 2 | 0 | rikishi, world | 0 | 1 |
| `tests/unit/engine/npcAI/economy/foreignSlotPolicy.test.ts` | 2 | 0 | candidate, oyakata | 7 | 6 |
| `tests/unit/engine/npcAI/opponentLearning.test.ts` | 2 | 0 | match, world | 9 | 0 |
| `tests/unit/engine/queries.updateHeyaInWorld.test.ts` | 2 | 0 | heya, world | 0 | 2 |
| `tests/unit/engine/recruitment/foreignPipeline.test.ts` | 0 | 2 | domestic, foreigner | 5 | 2 |
| `tests/unit/engine/schedule/kyujoFilter.test.ts` | 2 | 0 | rikishi, world | 0 | 2 |
| `tests/unit/engine/services/serviceObjects.characterization.test.ts` | 1 | 1 | oyakata, ydcWorld | 0 | 25 |
| `tests/unit/engine/systems/health/isKyujoReset.test.ts` | 0 | 2 | injuredRikishi, worldWithRikishi | 0 | 2 |
| `tests/unit/engine/tick/phases/npc_ai/memory.test.ts` | 1 | 1 | oyakata, perception | 0 | 7 |
| `tests/unit/engine/tick/phases/phase01_basho_bouts.tactics.test.ts` | 2 | 0 | rikishi, world | 4 | 0 |
| `tests/unit/engine/tick/phases/phase01_basho_bouts.test.ts` | 2 | 0 | match, rikishi | 4 | 0 |
| `tests/unit/engine/tick/phases/phase01_week_health.test.ts` | 1 | 1 | heya, injuredRikishi | 10 | 3 |
| `tests/unit/engine/tick/phases/phase01_week_welfare.test.ts` | 1 | 1 | welfareHeya, world | 0 | 2 |
| `tests/unit/engine/tick/phases/phase06_narrative.agent.test.ts` | 2 | 0 | oyakata, world | 0 | 2 |
| `tests/unit/engine/training/TrainingService.test.ts` | 2 | 0 | heya, rikishi | 2 | 1 |
| `tests/unit/engine/training/tsukebito.test.ts` | 0 | 2 | junior, senior | 0 | 11 |
| `tests/unit/engine/world/bashoSlice.integration.test.ts` | 2 | 0 | rikishi, world | 3 | 0 |
| `tests/unit/engine/world/simulateBoutForToday.test.ts` | 2 | 0 | match, rikishi | 4 | 0 |
| `tests/unit/helpers/__audit_verification.test.ts` | 1 | 1 | result, rikishi | 8 | 4 |
| `tests/unit/hooks/useFinancesData.test.tsx` | 2 | 0 | heya, world | 0 | 6 |
| `tests/unit/hooks/useRosterData.test.tsx` | 2 | 0 | rikishi, world | 1 | 1 |
| `tests/unit/hooks/useSponsorsDerived.test.tsx` | 0 | 2 | rel, sponsor | 10 | 0 |
| `tests/unit/pages/RikishiPage.retired.test.tsx` | 0 | 2 | fullRetired, worldFixture | 2 | 0 |
| `tests/unit/presenters/avatarPropagation.test.ts` | 0 | 2 | rikishi, worldWith | 3 | 0 |
| `tests/unit/presenters/bashoNakabi.test.ts` | 2 | 0 | basho, world | 0 | 1 |
| `tests/unit/presenters/projections/sponsorProjection.test.ts` | 0 | 2 | relationshipFor, sponsorWith | 4 | 0 |
| `tests/unit/presenters/rikishi/transformers/publicInjury.test.ts` | 0 | 2 | historyRow, injuredRikishi | 11 | 1 |
| `tests/unit/presenters/tsukebitoProjections.test.ts` | 2 | 0 | rikishi, world | 0 | 2 |
| `tests/helpers/boutTestHelpers.ts` | 0 | 1 | boutWorld | 0 | 1 |
| `tests/perf/scheduleCallups.perf.test.ts` | 0 | 1 | mkDivision | 1 | 4 |
| `tests/unit/audit/saveLoadIntegrity.test.ts` | 1 | 0 | world | 3 | 0 |
| `tests/unit/components/almanac/PastBashosTab.test.tsx` | 0 | 1 | worldWith | 1 | 0 |
| `tests/unit/components/avatar/avatarCoverage.test.tsx` | 0 | 1 | rikishi | 0 | 2 |
| `tests/unit/components/basho/BoutCard.test.tsx` | 1 | 0 | match | 0 | 0 |
| `tests/unit/components/basho/BoutPreMatchOverlay.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/BashoStandingsEvolution.test.tsx` | 1 | 0 | match | 0 | 0 |
| `tests/unit/components/dashboard/CalendarWidget.test.tsx` | 1 | 0 | world | 0 | 5 |
| `tests/unit/components/dashboard/FinancesWidget.test.tsx` | 1 | 0 | world | 0 | 5 |
| `tests/unit/components/dashboard/GlobalCupWidget.test.tsx` | 0 | 1 | buildWorldStub | 2 | 0 |
| `tests/unit/components/dashboard/KenshoManagementWidget.test.tsx` | 1 | 0 | world | 2 | 1 |
| `tests/unit/components/dashboard/PromotionPipelineWidget.test.tsx` | 1 | 0 | world | 0 | 1 |
| `tests/unit/components/dashboard/ScoutingWidget.test.tsx` | 1 | 0 | world | 0 | 2 |
| `tests/unit/components/dashboard/StableWidget.test.tsx` | 1 | 0 | world | 0 | 2 |
| `tests/unit/components/dashboard/TrainingWidget.test.tsx` | 1 | 0 | world | 0 | 2 |
| `tests/unit/components/game/FacilitiesManagementPanel.test.tsx` | 1 | 0 | heya | 1 | 0 |
| `tests/unit/components/game/MentorAssignmentPanel.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/game/SparringPanel.test.tsx` | 1 | 0 | rikishi | 1 | 0 |
| `tests/unit/components/HeyaPreview.test.tsx` | 1 | 0 | heya | 0 | 1 |
| `tests/unit/components/HoshitoriChart.test.tsx` | 1 | 0 | match | 0 | 0 |
| `tests/unit/components/KeshoEditor.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/components/layout/Breadcrumbs.test.tsx` | 0 | 1 | worldFixture | 2 | 1 |
| `tests/unit/components/layout/GlobalEntitySearch.test.tsx` | 0 | 1 | worldFixture | 1 | 0 |
| `tests/unit/components/layout/TopNavBar.test.tsx` | 1 | 0 | world | 8 | 1 |
| `tests/unit/components/MyStableTab.test.tsx` | 1 | 0 | rikishi | 0 | 1 |
| `tests/unit/components/RecruitingTab.test.tsx` | 1 | 0 | candidate | 1 | 8 |
| `tests/unit/components/rikishi/RetiredRikishiProfile.test.tsx` | 0 | 1 | worldFixture | 1 | 0 |
| `tests/unit/components/RosterList.test.tsx` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/contexts/bashoSlice.indexing.test.ts` | 1 | 0 | match | 4 | 0 |
| `tests/unit/contexts/gameHelpers.applyImpact.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/academy/YouthAcademyService.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/advisor/foreignSlotAdvisor.test.ts` | 1 | 0 | candidate | 5 | 0 |
| `tests/unit/engine/agents/financeAgent.test.ts` | 1 | 0 | oyakata | 0 | 5 |
| `tests/unit/engine/agents/governanceAgent.test.ts` | 1 | 0 | oyakata | 0 | 1 |
| `tests/unit/engine/agents/NarrativeAgent.phase.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/agents/rivalryAgent.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/almanac/almanacUpdate.test.ts` | 1 | 0 | match | 0 | 29 |
| `tests/unit/engine/archival/retiredRikishiSummarization.test.ts` | 0 | 1 | fullHistoricalRikishi | 0 | 11 |
| `tests/unit/engine/attendance/attendanceEconomy.test.ts` | 0 | 1 | worldWithGate | 10 | 0 |
| `tests/unit/engine/attendance/cupPresentation.test.ts` | 0 | 1 | champion | 1 | 0 |
| `tests/unit/engine/banzuke/banzukeGai.test.ts` | 0 | 1 | seedJonokuchi | 0 | 3 |
| `tests/unit/engine/banzuke/banzukePublisher.characterization.test.ts` | 0 | 1 | legacyRikishi | 0 | 5 |
| `tests/unit/engine/banzuke/capacity.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/banzuke/specialPrizes.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/basho/nakabi.test.ts` | 1 | 0 | rikishi | 0 | 10 |
| `tests/unit/engine/bout/battleRace.test.ts` | 0 | 1 | battleRikishi | 0 | 1 |
| `tests/unit/engine/bout/battleShared.characterization.test.ts` | 1 | 0 | bout | 0 | 8 |
| `tests/unit/engine/bout/boutAI.wiring.test.ts` | 1 | 0 | rikishi | 12 | 0 |
| `tests/unit/engine/bout/boutContention.test.ts` | 1 | 0 | rikishi | 0 | 13 |
| `tests/unit/engine/bout/boutGripDepth.test.ts` | 0 | 1 | rikishiWithDepth | 0 | 0 |
| `tests/unit/engine/bout/boutNarrative.birthday.test.ts` | 1 | 0 | world | 0 | 15 |
| `tests/unit/engine/bout/boutNarrative.careerHigh.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/bout/boutNarrative.consecutiveKachi.test.ts` | 1 | 0 | world | 0 | 11 |
| `tests/unit/engine/bout/boutNarrative.golden.test.ts` | 1 | 0 | world | 0 | 17 |
| `tests/unit/engine/bout/boutNarrative.kensho.test.ts` | 1 | 0 | world | 0 | 9 |
| `tests/unit/engine/bout/boutNarrative.monoii.test.ts` | 1 | 0 | world | 0 | 19 |
| `tests/unit/engine/bout/boutNarrative.replay.test.ts` | 0 | 1 | boutResult | 0 | 11 |
| `tests/unit/engine/bout/boutNarrative.rivalry.test.ts` | 1 | 0 | world | 0 | 23 |
| `tests/unit/engine/bout/boutNarrative.streak.test.ts` | 1 | 0 | world | 0 | 22 |
| `tests/unit/engine/bout/boutNarrative.unified.test.ts` | 1 | 0 | world | 0 | 61 |
| `tests/unit/engine/bout/competingInjury.test.ts` | 0 | 1 | rikishi | 3 | 0 |
| `tests/unit/engine/bout/dayNineBeats.test.ts` | 0 | 1 | gripResultRikishi | 7 | 27 |
| `tests/unit/engine/bout/edgeCrisis.officiating.test.ts` | 0 | 1 | officialsWorld | 3 | 0 |
| `tests/unit/engine/bout/gyojiImportance.test.ts` | 0 | 1 | rikishi | 5 | 0 |
| `tests/unit/engine/bout/h2h.test.ts` | 0 | 1 | h2HWorld | 58 | 15 |
| `tests/unit/engine/bout/h2hConfidence.test.ts` | 0 | 1 | rikishiWithH2H | 0 | 0 |
| `tests/unit/engine/bout/kenshoDivision.test.ts` | 0 | 1 | worldWithSponsor | 23 | 0 |
| `tests/unit/engine/bout/missedCall.test.ts` | 0 | 1 | officialsWorld | 2 | 0 |
| `tests/unit/engine/bout/physicsTrio.characterization.test.ts` | 1 | 0 | bout | 0 | 0 |
| `tests/unit/engine/bout/sevenSevenPressure.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/bout/veteranDecline.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/calendar/callupCascadeHardBars.test.ts` | 0 | 1 | mkDivision | 0 | 4 |
| `tests/unit/engine/calendar/divisionCallupCascade.test.ts` | 0 | 1 | mkDivision | 0 | 10 |
| `tests/unit/engine/consolidation/v22OpenRegressions.test.ts` | 0 | 1 | lowerDivisionRikishi | 32 | 0 |
| `tests/unit/engine/core/impactResolver.idDedup.test.ts` | 0 | 1 | fixtureWorld | 0 | 3 |
| `tests/unit/engine/core/ImpactResolver.test.ts` | 1 | 0 | heya | 2 | 12 |
| `tests/unit/engine/core/SimulationRunner.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/descriptorBands.test.ts` | 1 | 0 | rikishi | 1 | 0 |
| `tests/unit/engine/economy/bashoTeate.test.ts` | 0 | 1 | worldWith | 0 | 2 |
| `tests/unit/engine/economy/infrastructureBonuses.test.ts` | 0 | 1 | heyaWithInfra | 2 | 0 |
| `tests/unit/engine/economy/koenkaiDemands.test.ts` | 1 | 0 | world | 4 | 0 |
| `tests/unit/engine/economy/mochikyukinPoints.test.ts` | 0 | 1 | sekitori | 0 | 21 |
| `tests/unit/engine/economy/SponsorContractService.hints.test.ts` | 1 | 0 | sponsor | 2 | 2 |
| `tests/unit/engine/economy/SponsorContractService.test.ts` | 1 | 0 | sponsor | 6 | 2 |
| `tests/unit/engine/events/chains/chainService.test.ts` | 1 | 0 | world | 3 | 0 |
| `tests/unit/engine/events/queuedEventNarrative.test.ts` | 1 | 0 | rikishi | 3 | 0 |
| `tests/unit/engine/generation/CandidatePoolService.test.ts` | 1 | 0 | world | 5 | 0 |
| `tests/unit/engine/generation/familyBonds.test.ts` | 0 | 1 | worldWith | 7 | 0 |
| `tests/unit/engine/generation/maezumo.test.ts` | 0 | 1 | recruit | 0 | 0 |
| `tests/unit/engine/generation/suitorResolution.test.ts` | 0 | 1 | inTalksCandidate | 4 | 3 |
| `tests/unit/engine/generation/talentPoolCadence.test.ts` | 0 | 1 | buildWorld | 3 | 0 |
| `tests/unit/engine/governance/dohyoIri.test.ts` | 1 | 0 | rikishi | 0 | 0 |
| `tests/unit/engine/governance/GovernanceService.test.ts` | 1 | 0 | world | 0 | 5 |
| `tests/unit/engine/governance/KihakuService.test.ts` | 1 | 0 | match | 0 | 7 |
| `tests/unit/engine/health/boutInjury.test.ts` | 0 | 1 | hurt | 20 | 0 |
| `tests/unit/engine/health/v18InjuryCleanup.test.ts` | 0 | 1 | injuredRikishi | 2 | 0 |
| `tests/unit/engine/holidayDigest.test.ts` | 1 | 0 | world | 0 | 17 |
| `tests/unit/engine/institutional/benefactorSeek.test.ts` | 0 | 1 | oya | 3 | 1 |
| `tests/unit/engine/institutional/grudges.test.ts` | 0 | 1 | oya | 0 | 1 |
| `tests/unit/engine/institutional/successionClosure.test.ts` | 0 | 1 | agingOyakata | 5 | 1 |
| `tests/unit/engine/legacy/heirLoans.test.ts` | 0 | 1 | masterOyakata | 7 | 0 |
| `tests/unit/engine/lifecycle/BashoHistory.test.ts` | 1 | 0 | basho | 4 | 0 |
| `tests/unit/engine/lifecycle/BashoManager.test.ts` | 0 | 1 | worldForBasho | 1 | 0 |
| `tests/unit/engine/lifecycle/checkYokozunaPromotions.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/lifecycle/foundingDecoupling.test.ts` | 0 | 1 | eligibleVeteran | 0 | 8 |
| `tests/unit/engine/lifecycle/PrizeDistribution.test.ts` | 1 | 0 | rikishi | 14 | 0 |
| `tests/unit/engine/lifecycle/retirementHazardCadence.test.ts` | 0 | 1 | veteran43 | 0 | 0 |
| `tests/unit/engine/lifecycle/retirementNarrative.test.ts` | 1 | 0 | world | 0 | 9 |
| `tests/unit/engine/lifecycle/v18BatchIntegrity.test.ts` | 0 | 1 | sanctionedHeya | 14 | 0 |
| `tests/unit/engine/lifecycle/yokozunaPromotion.test.ts` | 1 | 0 | world | 0 | 4 |
| `tests/unit/engine/loop/advanceUntilInteresting.test.ts` | 0 | 1 | base | 0 | 8 |
| `tests/unit/engine/loop/crisisSerialization.test.ts` | 1 | 0 | world | 4 | 0 |
| `tests/unit/engine/loop/halt.test.ts` | 1 | 0 | world | 0 | 5 |
| `tests/unit/engine/matchmaking/evenDayWestPriority.test.ts` | 0 | 1 | m | 3 | 0 |
| `tests/unit/engine/matchmaking/koreYoriDensity.test.ts` | 0 | 1 | mk | 0 | 1 |
| `tests/unit/engine/matchmaking/lowerDivisionSwiss.test.ts` | 0 | 1 | mk | 12 | 0 |
| `tests/unit/engine/matchmaking/scopedStandings.test.ts` | 0 | 1 | mk | 9 | 0 |
| `tests/unit/engine/matchmaking/v18Scheduling.test.ts` | 0 | 1 | sekitoriJuryo | 9 | 0 |
| `tests/unit/engine/media/dayRecap.test.ts` | 0 | 1 | dayWorld | 0 | 10 |
| `tests/unit/engine/narrative/holisticAlignment.test.ts` | 1 | 0 | world | 0 | 31 |
| `tests/unit/engine/narrative/nhkNarrativeGaps.test.ts` | 1 | 0 | world | 0 | 47 |
| `tests/unit/engine/npc/npcRetirementStrategy.test.ts` | 1 | 0 | oyakata | 0 | 6 |
| `tests/unit/engine/npcAI/agentExecution.test.ts` | 1 | 0 | world | 8 | 0 |
| `tests/unit/engine/npcAI/bashoTactics.test.ts` | 0 | 1 | injuredRikishi | 6 | 1 |
| `tests/unit/engine/npcAI/mediaAgent.test.ts` | 1 | 0 | world | 6 | 0 |
| `tests/unit/engine/npcAI/memoryStore.test.ts` | 1 | 0 | oyakata | 0 | 0 |
| `tests/unit/engine/npcAI/npcWeekly.characterization.test.ts` | 1 | 0 | oyakata | 0 | 3 |
| `tests/unit/engine/npcAI/planConstraints.test.ts` | 0 | 1 | perception | 0 | 1 |
| `tests/unit/engine/npcAI/planOutcomes.test.ts` | 1 | 0 | world | 4 | 2 |
| `tests/unit/engine/npcAI/staffAcademy.test.ts` | 1 | 0 | world | 3 | 0 |
| `tests/unit/engine/queries.getHeyaRoster.test.ts` | 1 | 0 | world | 0 | 18 |
| `tests/unit/engine/queries.getPlayerHeya.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/recruitment/npcRecruitmentStrategy.test.ts` | 1 | 0 | oyakata | 2 | 2 |
| `tests/unit/engine/recruitment/perceivedBidding.test.ts` | 1 | 0 | oyakata | 2 | 2 |
| `tests/unit/engine/recruitment/recruitmentController.test.ts` | 0 | 1 | targetedHeya | 0 | 11 |
| `tests/unit/engine/recruitment/scoutingCalibration.test.ts` | 1 | 0 | oyakata | 6 | 9 |
| `tests/unit/engine/rikishiAgency/disposition.test.ts` | 0 | 1 | rikishi | 7 | 0 |
| `tests/unit/engine/rikishiAgency/escalation.test.ts` | 0 | 1 | volatileRikishi | 9 | 0 |
| `tests/unit/engine/staff/tickStaffWeek.test.ts` | 0 | 1 | buildWorld | 0 | 13 |
| `tests/unit/engine/storage/archival.test.ts` | 0 | 1 | historicalRikishi | 0 | 3 |
| `tests/unit/engine/storage/autosaveRotation.test.ts` | 0 | 1 | worldAtYear | 1 | 0 |
| `tests/unit/engine/strategy/NPCStrategyFramework.test.ts` | 1 | 0 | heya | 0 | 3 |
| `tests/unit/engine/systems/bookmark/BookmarkService.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/systems/generation/CandidateBuilder.test.ts` | 1 | 0 | candidate | 0 | 0 |
| `tests/unit/engine/systems/generation/initializeBasho.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/systems/generation/TalentPoolCandidateRemoval.test.ts` | 1 | 0 | candidate | 0 | 2 |
| `tests/unit/engine/systems/generation/talentPoolScouting.test.ts` | 1 | 0 | candidate | 0 | 7 |
| `tests/unit/engine/systems/legacy/BloodlineService.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/systems/legacy/BloodlineServiceStatGuard.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/systems/narrative/postBashoPress.characterization.test.ts` | 0 | 1 | worldWith | 0 | 10 |
| `tests/unit/engine/systems/narrative/RivalryService.test.ts` | 1 | 0 | world | 0 | 17 |
| `tests/unit/engine/systems/narrative/sparringRivalry.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/systems/NPCPersonaService.test.ts` | 0 | 1 | oyakataWithoutPersona | 0 | 6 |
| `tests/unit/engine/tick/phase01_week_academy.test.ts` | 0 | 1 | heyaWithAcademy | 18 | 0 |
| `tests/unit/engine/tick/phase01_week_staff.integration.test.ts` | 1 | 0 | staff | 0 | 6 |
| `tests/unit/engine/tick/phasePreBashoAssessment.defiance.test.ts` | 0 | 1 | injuredNpc | 0 | 2 |
| `tests/unit/engine/tick/phases/history.bounding.test.ts` | 0 | 1 | bashoResult | 5 | 1 |
| `tests/unit/engine/tick/phases/npc_ai/mood.test.ts` | 1 | 0 | oyakata | 0 | 1 |
| `tests/unit/engine/tick/phases/npc_ai/rotation.test.ts` | 0 | 1 | oyakataForHeya | 5 | 0 |
| `tests/unit/engine/tick/phases/npcSparringAssignment.test.ts` | 1 | 0 | rikishi | 8 | 1 |
| `tests/unit/engine/tick/phases/phase01_week_academy.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/tick/pipelineRunner.hardening.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/engine/tick/pipelineRunner.legacyRemoval.test.ts` | 1 | 0 | world | 0 | 0 |
| `tests/unit/engine/tick/pipelineRunner.snapshot.test.ts` | 1 | 0 | world | 1 | 0 |
| `tests/unit/engine/tick/pipelineRunner.test.ts` | 0 | 1 | pipelineWorld | 3 | 0 |
| `tests/unit/engine/training/physicalMaturation.test.ts` | 0 | 1 | teen | 2 | 0 |
| `tests/unit/engine/training/trainingStatDelta.test.ts` | 0 | 1 | trainee | 0 | 2 |
| `tests/unit/engine/worker/AcademyCommands.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/engine/worker/commandResults.test.ts` | 0 | 1 | baseWorld | 4 | 1 |
| `tests/unit/engine/worker/engine.worker.bookmarkActions.test.ts` | 0 | 1 | worldWithBookmarks | 0 | 2 |
| `tests/unit/engine/worker/engine.worker.finishExhibition.test.ts` | 0 | 1 | worldWithTutorial | 0 | 3 |
| `tests/unit/engine/worker/engine.worker.tutorialActions.test.ts` | 0 | 1 | worldWithTutorial | 0 | 5 |
| `tests/unit/engine/worker/v18CommandGuards.test.ts` | 0 | 1 | twoHeyaWorld | 27 | 0 |
| `tests/unit/engine/worker/v22CommandSeams.test.ts` | 0 | 1 | baseWorld | 12 | 0 |
| `tests/unit/engine/world/endBasho.test.ts` | 0 | 1 | testBasho | 5 | 1 |
| `tests/unit/hooks/useKenshoData.test.tsx` | 1 | 0 | world | 0 | 17 |
| `tests/unit/hooks/useTrainingProfile.test.tsx` | 1 | 0 | world | 0 | 2 |
| `tests/unit/pages/CandidatePoolPage.test.tsx` | 1 | 0 | candidate | 1 | 1 |
| `tests/unit/pages/Dashboard.succession.test.tsx` | 1 | 0 | world | 0 | 3 |
| `tests/unit/pages/EconomyPage.test.tsx` | 1 | 0 | rikishi | 0 | 1 |
| `tests/unit/pages/GlobalCupPage.test.tsx` | 0 | 1 | worldWithCup | 3 | 0 |
| `tests/unit/pages/HistoryDashboard.retiredSummary.test.tsx` | 0 | 1 | testHeya | 0 | 1 |
| `tests/unit/pages/InjuryRecoveryPage.domainsGate.test.tsx` | 1 | 0 | world | 0 | 2 |
| `tests/unit/pages/StaffPage.test.tsx` | 1 | 0 | staff | 1 | 1 |
| `tests/unit/pages/TalentPoolPage.test.tsx` | 1 | 0 | candidate | 1 | 1 |
| `tests/unit/presenters/actionQueue.test.ts` | 1 | 0 | world | 0 | 5 |
| `tests/unit/presenters/bookmarkAccess.test.ts` | 0 | 1 | worldWithBookmarks | 0 | 1 |
| `tests/unit/presenters/digestDroppedCategories.test.ts` | 0 | 1 | worldWith | 0 | 1 |
| `tests/unit/presenters/digestProjections.test.ts` | 0 | 1 | digestWorld | 0 | 2 |
| `tests/unit/presenters/digestTrainingTitle.test.ts` | 0 | 1 | worldWithEvents | 0 | 1 |
| `tests/unit/presenters/eventProjections.test.ts` | 1 | 0 | match | 0 | 86 |
| `tests/unit/presenters/exhibitionProjections.test.ts` | 1 | 0 | world | 0 | 3 |
| `tests/unit/presenters/historyCohortProjections.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/presenters/npcAgentProjections.test.ts` | 1 | 0 | world | 0 | 3 |
| `tests/unit/presenters/officialsProjections.test.ts` | 1 | 0 | world | 0 | 1 |
| `tests/unit/presenters/projections/bashoProjections.nakabi.test.ts` | 1 | 0 | world | 0 | 3 |
| `tests/unit/presenters/projections/globalCupProjections.test.ts` | 0 | 1 | worldWithCup | 3 | 0 |
| `tests/unit/presenters/projections/historyProjections.cohorts.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/presenters/projections/recapProjections.kachiNokori.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/presenters/recapKihakuProjections.test.ts` | 1 | 0 | world | 0 | 2 |
| `tests/unit/presenters/recapProjections.test.ts` | 1 | 0 | match | 0 | 53 |
| `tests/unit/presenters/rikishi/transformers/injury.test.ts` | 0 | 1 | rikishiWith | 2 | 0 |
| `tests/unit/presenters/selectMakuuchiStandings.memo.test.ts` | 1 | 0 | world | 0 | 3 |
| `tests/unit/presenters/selectors.retiredSummary.test.ts` | 0 | 1 | fullRikishi | 0 | 4 |
| `tests/unit/presenters/uiModels.test.ts` | 1 | 0 | world | 3 | 0 |
| `tests/unit/presenters/youthAcademyProjections.test.ts` | 1 | 0 | world | 0 | 2 |

