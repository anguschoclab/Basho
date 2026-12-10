# Orphan Catalog — per-entry verdicts

*Auto-regenerated from `baseline-orphans.json` + the classification maps in
`tests/unit/audit/unreferenced-exports.test.ts`. Run `bun scripts/audit/audit-orphans.ts`
first, then regenerate this file if the baseline changed.*

**Legend** — Status: `intentional` (kept on purpose, reason in the Verdict column) /
`genuine` (confirmed dead, `ORPH-####` tracked). Currently **23 genuine** — the
burn-down deleted superseded duplicates and wired unique capabilities into live paths.

**Ordering** — priority-first (`P0` → `P3`); within each priority, genuine entries
come first, then domain and ORPH id.

## P0 — 44 entries (0 genuine)

| ID | Domain | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|---|
| ORPH-0339 | economy | `UpgradeResult` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0340 | economy | `KACHI_NOKORI_THRESHOLD` | intentional | — | Internal constant consumed by calculateKachiNokori; value pinned by kachiNokori.test |
| ORPH-0476 | economy | `awards` | intentional | — | Consumed by components (HoshitoriChart, HoFInductionCeremony, KenshoManagementWidget) — components are outside the unticked scan scope |
| ORPH-0549 | economy | `applyDemandOutcome` | intentional | — | Internal helper invoked by the resolveKoenkaiDemand path; exported for unit testing |
| ORPH-0550 | economy | `KOENKAI_DEMAND_PROBABILITY` | intentional | — | Internal constant consumed by tickMonthlyKoenkaiDemands; exported for unit testing |
| ORPH-0551 | economy | `KOENKAI_DEMANDS` | intentional | — | Demand table pinned by koenkaiDemands tests |
| ORPH-0552 | economy | `koenkaiDemandDecisionId` | intentional | — | Internal helper; pinned by koenkaiDemands tests |
| ORPH-0553 | economy | `KoenkaiDemandDef` | intentional | — | Type export; koenkai demand def API contract |
| ORPH-0554 | economy | `KoenkaiDemandKind` | intentional | — | Type export; koenkai demand kind API contract |
| ORPH-0555 | economy | `CANDIDATE_POOL_SIZE` | intentional | — | Internal constant consumed by refreshStaffCandidatePool; exported for unit testing |
| ORPH-0556 | economy | `filledSlots` | intentional | — | Internal helper invoked by openSlots; exported for unit testing |
| ORPH-0557 | economy | `monthlyWageBill` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0558 | economy | `SEVERANCE_MONTHS` | intentional | — | Internal constant consumed by severanceCost; pinned by staffPosts tests |
| ORPH-0559 | economy | `severanceCost` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0560 | economy | `skillFromBands` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0561 | economy | `STAFF_POST_SLOTS` | intentional | — | Internal slot table consumed by openSlots; pinned by staffPosts tests |
| ORPH-0590 | economy | `calculateKachiNokori` | intentional | — | Internal helper invoked by getKachiNokoriForRikishi and buildPostBashoPayload; pinned by kachiNokori tests |
| ORPH-0607 | economy | `openSlots` | intentional | — | Staff vacancy counter consumed by the staffPosts hiring gate at :176 |
| ORPH-0372 | health | `ENCOURAGEMENT_MOTIVATION_BOOST` | intentional | — | Config constant for encouragement action |
| ORPH-0373 | health | `calculateWeeklyInjuryChance` | intentional | — | Internal helper invoked by rollWeeklyInjury; exported for unit testing |
| ORPH-0374 | health | `clearInjury` | intentional | — | Internal helper invoked by onBoutResolvedInjury; exported for unit testing |
| ORPH-0375 | health | `toInjuryEvent` | intentional | — | Internal helper invoked by clearInjury; exported for unit testing |
| ORPH-0562 | health | `PHYSIO_WEEKS_PER_SESSION` | intentional | — | Internal constant consumed by physio purchase flow; exported for unit testing |
| ORPH-0592 | health | `RecoveryTickResult` | intentional | — | Return type of tickRikishiRecovery; exported for unit testing |
| ORPH-0181 | training | `WEIGHT_JOURNEY_MIN_GAP` | intentional | — | Config constant for weight journey min gap |
| ORPH-0182 | training | `WEIGHT_JOURNEY_WEEKLY_GAIN` | intentional | — | Internal constant consumed by applyWeightJourneyTick; value pinned by WeightJourney tests |
| ORPH-0183 | training | `WEIGHT_JOURNEY_POWER_BOOST` | intentional | — | Config constant for weight journey power boost |
| ORPH-0184 | training | `WEIGHT_JOURNEY_BALANCE_BOOST` | intentional | — | Config constant for weight journey balance boost |
| ORPH-0185 | training | `shouldEnterWeightJourney` | intentional | — | Internal helper invoked by applyWeightJourneyTick; exported for unit testing |
| ORPH-0322 | training | `diminishingReturnsMult` | intentional | — | Internal helper invoked by calculateGrowthWithModifiers; exported for unit testing |
| ORPH-0323 | training | `getStatCeiling` | intentional | — | Internal helper invoked by getEffectiveCeiling; exported for unit testing |
| ORPH-0324 | training | `normalizeTrainingProfile` | intentional | — | Internal helper invoked by calculateFatigueDelta and calculateGrowthWithModifiers; exported for unit testing |
| ORPH-0325 | training | `isEligibleTsukebito` | intentional | — | Internal helper invoked by assignTsukebito, isJuniorTsukebitoEligible, and setTsukebito; exported for unit testing |
| ORPH-0326 | training | `OTOTODESHI_FATIGUE_PENALTY` | intentional | — | Policy constant consumed by applyWeeklyOtotodeshiEffects; value pinned by TsukebitoService tests |
| ORPH-0327 | training | `OTOTODESHI_MENTAL_GAIN` | intentional | — | Policy constant consumed by applyWeeklyOtotodeshiEffects; value pinned by TsukebitoService tests |
| ORPH-0328 | training | `TSUKEBITO_MORALE_BOOST` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0329 | training | `TSUKEBITO_SENIOR_RANK_THRESHOLD` | intentional | — | Policy constant consumed by isEligibleForTsukebito; value pinned by TsukebitoService tests |
| ORPH-0330 | training | `TSUKEBITO_TECHNIQUE_EXPOSURE` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0331 | training | `TSUKEBITO_TRAINING_BOOST` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0567 | training | `getRestFatigueFloor` | intentional | — | Internal helper invoked by weeklyTraining; pinned by dormitory tests |
| ORPH-0623 | training | `HEIGHT_WEEKLY_MAX_GAIN` | intentional | — | Height growth cap consumed by WeightJourney gain clamp at :235 |
| ORPH-0624 | training | `NATURAL_WEIGHT_WEEKLY_GAIN` | intentional | — | Natural weight gain rate consumed by the weight journey at :259 |
| ORPH-0471 | welfare | `getSeverityWeight` | intentional | — | Internal helper invoked by computeInjuryPressure; exported for unit testing |
| ORPH-0568 | welfare | `harmonyBandFor` | intentional | — | Internal helper invoked by harmony module; pinned by harmony tests |

## P1 — 32 entries (1 genuine)

| ID | Domain | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|---|
| ORPH-0628 | bout | `geographyTemplateContext` | genuine | — | ORPH-0628 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0629 | bout | `PersonGeographyFacts` | intentional | — | Type contract exported for downstream typing |
| ORPH-0311 | governance | `KANREKI_AGE` | intentional | — | Internal constant consumed by isEligibleForKanreki and performKanrekiCeremony; value pinned by kanreki tests |
| ORPH-0312 | governance | `KANREKI_POPULARITY_BOOST` | intentional | — | Internal constant consumed by performKanrekiCeremony; value pinned by kanreki tests |
| ORPH-0313 | governance | `ATTENDANT_POPULARITY_BOOST` | intentional | — | Internal constant consumed by assignYokozunaAttendants; value pinned by yokozunaAttendants tests |
| ORPH-0314 | governance | `isEligibleAttendant` | intentional | — | Internal validation helper used by assignYokozunaAttendants (same file); audit's same-file exclusion is a false positive |
| ORPH-0315 | governance | `CONSECUTIVE_WITHDRAWAL_MULTIPLIER` | intentional | — | Internal constant consumed by recordGomenfuda; value pinned by GomenfudaService tests |
| ORPH-0316 | governance | `GOMENFUDA_REPUTATION_PENALTY` | intentional | — | Internal constant consumed by recordGomenfuda; value pinned by GomenfudaService tests |
| ORPH-0612 | governance | `ClanKey` | intentional | — | Electorate map key type of computeClanElectorate at :69 |
| ORPH-0613 | governance | `EXTERNAL_BOARD_SEATS` | intentional | — | External-board seat count consumed by the elections seat allocation at :263 |
| ORPH-0614 | governance | `UNAFFILIATED` | intentional | — | Sentinel clan key backing clanKeyOf at :38 — the no-ichimon electorate bucket |
| ORPH-0615 | governance | `getMotionCatalogEntry` | intentional | — | Motion-catalog lookup consumed by the service at :185,:349 and re-exported at :399 |
| ORPH-0616 | governance | `SCANDAL_PR_REDUCTION` | intentional | — | PR-cleanup scandal-score decrement consumed by the service's own reduction at :272 |
| ORPH-0405 | narrative | `hydrateDescriptor` | intentional | — | Narrative prose hydration utility |
| ORPH-0406 | narrative | `PressConferenceContext` | intentional | — | Parameter type of generatePressConference; pinned by PostBashoPress tests |
| ORPH-0407 | narrative | `bumpTrigger` | intentional | — | Rivalry heat bump trigger utility |
| ORPH-0484 | narrative | `narrativeDescriptions` | intentional | — | Consumed by src/presenters/uiDigest.ts — presenters are outside the unticked scan scope |
| ORPH-0571 | narrative | `KadobanStatus` | intentional | — | Parameter type of the live promotionBands.kadobanDramaBand API; pinned by promotionBands tests |
| ORPH-0572 | narrative | `promotionBands` | intentional | — | Consumed by src/presenters/projections/promotionProjections.ts — presenters are outside the unticked scan scope |
| ORPH-0573 | narrative | `resolveKadobanDramaBand` | intentional | — | Internal resolver invoked by promotionBands.kadobanDramaBand; exported for unit testing |
| ORPH-0574 | narrative | `resolveOzekiRunBand` | intentional | — | Internal resolver invoked by promotionBands.ozekiRunBand; exported for unit testing |
| ORPH-0575 | narrative | `resolveYokozunaRunBand` | intentional | — | Internal resolver invoked by promotionBands.yokozunaRunBand; exported for unit testing |
| ORPH-0576 | narrative | `resolveYokozunaSupportBand` | intentional | — | Internal resolver invoked by resolveYokozunaRunBand and promotionBands; exported for unit testing |
| ORPH-0466 | recruitment | `getConfidenceFromLevel` | intentional | — | Internal helper invoked by getConfidenceLevel; exported for unit testing |
| ORPH-0467 | recruitment | `getEstimatedValue` | intentional | — | Internal helper invoked by resolveScoutedAttribute; exported for unit testing |
| ORPH-0469 | recruitment | `scoutingNoiseSpread` | intentional | — | Internal helper invoked by perceivedTalentSeed; exported for unit testing |
| ORPH-0470 | recruitment | `getQualityBonus` | intentional | — | Public helper exercised directly by youthAcademy.test.ts |
| ORPH-0564 | recruitment | `ScoutStats` | intentional | — | Type export; scout stats API contract |
| ORPH-0565 | recruitment | `ScoutTierDef` | intentional | — | Type export; scout mission tier API contract |
| ORPH-0619 | recruitment | `OWN_ROSTER_CA_SPREAD` | intentional | — | Own-roster CA fog-of-war spread consumed by perceivedAbility at :45,:95 |
| ORPH-0620 | recruitment | `OWN_ROSTER_PA_SPREAD` | intentional | — | Own-roster PA spread derived from OWN_ROSTER_CA_SPREAD at :39 |
| ORPH-0621 | recruitment | `perceivedAbility` | intentional | — | Module entry — perceivedAbility service consumed via sibling named exports by scouting/fog-of-war |

## P2 — 4 entries (2 genuine)

| ID | Domain | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|---|
| ORPH-0661 | legacy | `buildSuccessorOyakata` | genuine | — | ORPH-0661 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0663 | legacy | `upsertSuccessorIdentity` | genuine | — | ORPH-0663 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0593 | legacy | `mergeTenureDelta` | intentional | — | Internal helper invoked by applyBashoTenure and applyTenureDeltas; exported for unit testing |
| ORPH-0662 | legacy | `transferElderStock` | intentional | — | Consumed by tests; production wiring pending |

## P3 — 177 entries (20 genuine)

| ID | Domain | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|---|
| ORPH-0625 | banzuke | `rankPositionForRikishi` | genuine | — | ORPH-0625 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0632 | core | `resolveContainerPath` | genuine | — | ORPH-0632 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0633 | core | `withContainerPath` | genuine | — | ORPH-0633 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0634 | core | `dropSupersededAdds` | genuine | — | ORPH-0634 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0635 | core | `dropSupersededDeletes` | genuine | — | ORPH-0635 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0636 | core | `reportConflictingNestedWrites` | genuine | — | ORPH-0636 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0637 | core | `applyOyakataCollections` | genuine | — | ORPH-0637 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0638 | core | `applyRikishiRemovals` | genuine | — | ORPH-0638 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0639 | generation | `activeForeignBirthplaceWeights` | genuine | — | ORPH-0639 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0642 | generation | `japaneseBirthplaceWeights` | genuine | — | ORPH-0642 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0644 | generation | `rollJapaneseBirthplace` | genuine | — | ORPH-0644 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0648 | generation | `genotypeConditionedOnPhenotype` | genuine | — | ORPH-0648 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0651 | generation | `resolveFamilyAnchorBirthYear` | genuine | — | ORPH-0651 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0652 | generation | `resolveFamilyBirthPlace` | genuine | — | ORPH-0652 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0653 | generation | `foundingDateForGenesisStable` | genuine | — | ORPH-0653 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0654 | generation | `foundingYearForGenesisStable` | genuine | — | ORPH-0654 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0656 | generation | `ensurePersonIdentity` | genuine | — | ORPH-0656 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0676 | uranai | `actions` | genuine | — | ORPH-0676 — Unticked uranai service module — no tick phase consumes it |
| ORPH-0677 | uranai | `seasonalObservances` | genuine | — | ORPH-0677 — Unticked uranai service module — no tick phase consumes it |
| ORPH-0678 | uranai | `socialTexture` | genuine | — | ORPH-0678 — Unticked uranai service module — no tick phase consumes it |
| ORPH-0472 | almanac | `index` | intentional | — | Domain barrel retained as public API surface — deep-import policy leaves it unconsumed |
| ORPH-0580 | banzuke | `BanzukeDeliberation` | intentional | — | Return type of live deliberateBanzukeMovement; exported for unit testing |
| ORPH-0597 | banzuke | `BanzukeUpdateOptions` | intentional | — | Options type of applyBanzukeUpdate; consumed within banzukeOps at :211 |
| ORPH-0626 | banzuke | `BanzukeUpdateResult` | intentional | — | Type contract exported for downstream typing |
| ORPH-0627 | banzuke | `positionKey` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0116 | bard | `checkTriggeredDrama` | intentional | — | Internal drama trigger invoked by processDramaTick; exported for unit testing |
| ORPH-0117 | bard | `checkBashoDayDrama` | intentional | — | Internal helper invoked by checkTriggeredDrama; exported for unit testing |
| ORPH-0118 | bard | `triggerCrisis` | intentional | — | Internal crisis factory invoked by checkTriggeredDrama; exported for unit testing |
| ORPH-0120 | bard | `VENUE_PROFILES` | intentional | — | Venue profile data for narrative generation |
| ORPH-0332 | basho | `isExhibitionBasho` | intentional | — | Type-guard predicate paired with isHonbasho on the live ExhibitionBashoService (phase05 jungyo pipeline); pinned by exhibitionBasho.test |
| ORPH-0333 | basho | `isHonbasho` | intentional | — | Name predicate consumed by getExhibitionBashoSchedule and getNextEvent; pinned by exhibitionBasho.test |
| ORPH-0598 | basho | `ExhibitionBashoInfo` | intentional | — | Return shape of getExhibitionBashoSchedule; assembled at :80 and consumed by ExhibitionBashoService callers |
| ORPH-0599 | basho | `isPendingShinDeshi` | intentional | — | Shin-deshi predicate consumed by maezumoPrelims entrant/torikumi paths at :64,:117 |
| ORPH-0600 | basho | `MAEZUMO_BOUT_DAYS` | intentional | — | Maezumo bout-day calendar [3,5,7]; consumed by the module's own day filter at :111 |
| ORPH-0601 | basho | `MAEZUMO_MAX_BOUTS` | intentional | — | Maezumo bout cap; consumed by needsMaezumoBout at :96 |
| ORPH-0602 | basho | `MAEZUMO_WINS_TO_GRADUATE` | intentional | — | Maezumo graduation wins threshold; consumed by needsMaezumoBout at :96 |
| ORPH-0603 | basho | `MaezumoTally` | intentional | — | Tally type of tallyMaezumo; consumed by needsMaezumoBout at :95 |
| ORPH-0604 | basho | `tallyMaezumo` | intentional | — | Maezumo tally builder consumed by the module's schedule/graduate paths at :113,:190 |
| ORPH-0122 | bout | `chooseBaseTactic` | intentional | — | Bout AI tactic selection utility |
| ORPH-0124 | bout | `CornerAdviceContext` | intentional | — | Parameter type of buildRecommendation/getAdvice; pinned by CornerAdvice tests |
| ORPH-0125 | bout | `getBoutAnimationFamily` | intentional | — | Internal helper invoked by buildBoutScript; exported for unit testing |
| ORPH-0127 | bout | `calculateTorque` | intentional | — | Internal helper invoked by computeNetTorque; exported for unit testing |
| ORPH-0128 | bout | `computeNetTorque` | intentional | — | Internal helper invoked by evolveGripGeometry and initBeltBattle; exported for unit testing |
| ORPH-0131 | bout | `applyRivalryToRikishi` | intentional | — | Internal helper invoked by resolveBout; exported for unit testing |
| ORPH-0143 | bout | `calculateHansokuChance` | intentional | — | Internal helper invoked by tryHansoku; exported for unit testing |
| ORPH-0144 | bout | `SHINITAI_INSTABILITY_DIFF_THRESHOLD` | intentional | — | Internal constant consumed by tryShinitai; value pinned by shinitai tests |
| ORPH-0145 | bout | `YaochoIndicators` | intentional | — | Return type of evaluateYaochoIndicators consumed by checkYaocho; pinned by yaocho tests |
| ORPH-0146 | bout | `evaluateYaochoIndicators` | intentional | — | Internal helper invoked by checkYaocho; exported for unit testing |
| ORPH-0147 | bout | `calculateYaochoChance` | intentional | — | Internal helper invoked by checkYaocho; exported for unit testing |
| ORPH-0212 | bout | `classifyHiwaza` | intentional | — | Internal classifier exercised directly by hiwaza.test.ts |
| ORPH-0215 | bout | `pickTerminalKimarite` | intentional | — | Internal picker exercised directly by terminalKimarite.test.ts |
| ORPH-0300 | bout | `resolveTacticalClash` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0301 | bout | `getKimariteByClass` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0302 | bout | `getKimariteByJsaCategory` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0303 | bout | `getKimariteCount` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0304 | bout | `getKimariteForFamily` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0473 | bout | `index` | intentional | — | Domain barrel retained as public API surface — deep-import policy leaves it unconsumed |
| ORPH-0582 | bout | `MatchScheduleLike` | intentional | — | Parameter type of resolveAndApplyBout; exported for unit testing |
| ORPH-0583 | bout | `absentRikishi` | intentional | — | Internal helper invoked by tryFusensho (pre-physics walkover check); pinned by fusenshoGate/kyujoFilter/TournamentSimulatorWalkover tests |
| ORPH-0584 | bout | `applyCompetingInjuryPenalty` | intentional | — | Internal helper invoked by resolveBout; pinned by competingInjury.test |
| ORPH-0585 | bout | `FoulSuspicion` | intentional | — | Return type of rollFoulSuspicion; pinned by kinjite.test |
| ORPH-0586 | bout | `pickFoulType` | intentional | — | Internal helper invoked by rollFoulSuspicion; pinned by kinjite.test |
| ORPH-0587 | bout | `spontaneousHenkaChance` | intentional | — | Internal helper invoked by the tachiai NPC-henka loop; pinned by boutAI.desperation.test |
| ORPH-0589 | bout | `MonoiiVerdictParams` | intentional | — | Parameter type of applyMonoiiVerdict; exported for unit testing |
| ORPH-0605 | bout | `TitleDeciderInfo` | intentional | — | Return type of the decider-info resolver at :111; read by boutContention consumers |
| ORPH-0606 | bout | `deriveEdgeFinishBonus` | intentional | — | Edge-finish bonus consumed by edgeCrisis' own resolution at :258 |
| ORPH-0150 | core | `updateHeyaImpact` | intentional | — | Impact builder heya update utility |
| ORPH-0151 | core | `updateRikishiImpact` | intentional | — | Impact factory sibling to the live logEventImpact/retireRikishiImpact worker-command factories; pinned by ImpactBuilder.test |
| ORPH-0152 | core | `updateWorldFieldImpact` | intentional | — | Impact factory sibling to the live logEventImpact/retireRikishiImpact worker-command factories; pinned by ImpactBuilder.test |
| ORPH-0305 | core | `getHeyaRosterIds` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0308 | core | `getEligibleOpponents` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0309 | core | `getStableFinances` | intentional | — | Live module surface — referenced outside its file (3 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0310 | core | `getRikishiBashoStats` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0544 | core | `assertWorldIdIntegrity` | intentional | — | ORPH-0544: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0545 | core | `findDuplicateIds` | intentional | — | ORPH-0545: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0546 | core | `IdIntegrityViolation` | intentional | — | ORPH-0546: idIntegrity audit API type — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0547 | core | `validateWorldIdIntegrity` | intentional | — | ORPH-0547: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0548 | core | `ViolationKind` | intentional | — | ORPH-0548: idIntegrity audit API type — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0630 | core | `appendDeduped` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0631 | core | `EntityUpdateConfig` | intentional | — | Type contract exported for downstream typing |
| ORPH-0350 | generation | `recruitmentBalanceMultiplier` | intentional | — | Consumed by TalentPoolNPCRecruitment (NPC recruitment pipeline); pinned by competitiveBalance tests |
| ORPH-0352 | generation | `EARLY_SHIKONA_CHANCE` | intentional | — | Config constant for early shikona generation |
| ORPH-0353 | generation | `EARLY_SHIKONA_MOTIVATION_BOOST` | intentional | — | Config constant for early shikona motivation boost |
| ORPH-0354 | generation | `assignPersonalityTraits` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0355 | generation | `assignPressPersona` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0356 | generation | `rollBirthday` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0357 | generation | `PRE_SUMO_BACKGROUNDS` | intentional | — | Internal table consumed by applyBackgroundStatModifiers and assignPreSumoBackground; exported for unit testing |
| ORPH-0361 | generation | `generateSponsorId` | intentional | — | Sponsor ID generation utility |
| ORPH-0362 | generation | `generateSponsorNameV2` | intentional | — | Sponsor name generation utility |
| ORPH-0363 | generation | `getTierTraitRanges` | intentional | — | Sponsor tier trait range utility |
| ORPH-0364 | generation | `INDUSTRY_TAGS` | intentional | — | Sponsor generation industry tags; used by world factory |
| ORPH-0365 | generation | `INITIAL_SPONSOR_TIER_DISTRIBUTION` | intentional | — | Config for initial sponsor tier distribution |
| ORPH-0366 | generation | `rollSponsorCategory` | intentional | — | Sponsor category rolling utility |
| ORPH-0367 | generation | `rollTier` | intentional | — | Sponsor tier rolling utility |
| ORPH-0569 | generation | `computePopulationTarget` | intentional | — | Internal helper invoked by computeReplacementGap (live NPC-recruitment equilibrium path); exported for unit testing |
| ORPH-0591 | generation | `deriveStyle` | intentional | — | Internal helper invoked by createCombatStats; exported for unit testing |
| ORPH-0608 | generation | `BUST_CHANCE` | intentional | — | Bust-roll probability consumed by the candidate-stat generator at :244 |
| ORPH-0609 | generation | `BUST_FRACTION_MAX` | intentional | — | Bust stat-loss ceiling consumed by the bust application at :245 |
| ORPH-0610 | generation | `BUST_FRACTION_MIN` | intentional | — | Bust stat-loss floor consumed by the bust application at :245 |
| ORPH-0611 | generation | `isCandidateSignable` | intentional | — | Signability predicate on the live talentPoolReads module at :220; JSA-eligibility contract |
| ORPH-0640 | generation | `activeRikishiBirthplaceTable` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0641 | generation | `BirthplaceWeightedEntry` | intentional | — | Type contract exported for downstream typing |
| ORPH-0643 | generation | `legacyPersonnelForeignWeights` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0645 | generation | `totalActiveForeignWeight` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0646 | generation | `totalActiveJapaneseWeight` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0647 | generation | `Genotype` | intentional | — | Type contract exported for downstream typing |
| ORPH-0649 | generation | `buildRikishiFamilyNetworkUpserts` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0650 | generation | `ensureRikishiFamilyNetwork` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0655 | generation | `collectHumanPersonReferences` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0657 | generation | `HumanRoleCoverage` | intentional | — | Type contract exported for downstream typing |
| ORPH-0658 | generation | `personCoversRole` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0659 | generation | `validatePersonIdentityRegistry` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0378 | history | `tryAddInductee` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0379 | history | `generateCareerSnapshot` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0382 | history | `BashoKey` | intentional | — | Live module surface — referenced outside its file (6 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0388 | history | `computeStatureBand` | intentional | — | Internal helper invoked by runPrestigeDecay; exported for unit testing |
| ORPH-0660 | history | `computeConsecutiveBashoFought` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0477 | keshoMawashi | `KeshoMawashiGenerator` | intentional | — | Compatibility barrel re-exporting the kesho-mawashi generator pipeline — pinned by dedicated tests |
| ORPH-0478 | lifecycle | `CareerService` | intentional | — | Compatibility facade delegating to the unified retirement processor — pinned by dedicated tests |
| ORPH-0617 | lifecycle | `PlayerFoundingEligibility` | intentional | — | Return type of evaluatePlayerFounding at :40 — player stable-founding contract |
| ORPH-0618 | lifecycle | `maybeFoundStable` | intentional | — | Founding entry invoked by the retiree conversion path at :168; re-exported service surface |
| ORPH-0159 | matchmaking | `isMakuuchiDebut` | intentional | — | Internal helper invoked by checkDebutShowcase; exported for unit testing |
| ORPH-0160 | matchmaking | `scoreDrama` | intentional | — | Internal helper invoked by applyDramaBudget and isMakuuchiDebut; exported for unit testing |
| ORPH-0161 | matchmaking | `DEFAULT_MATCHMAKING_RULES` | intentional | — | Default matchmaking rules; used by basho setup |
| ORPH-0163 | matchmaking | `buildCandidatePairs` | intentional | — | Internal helper invoked by generatePairs; exported for unit testing |
| ORPH-0164 | matchmaking | `buildPlayoffPairs` | intentional | — | Matchmaking playoff pair builder utility |
| ORPH-0165 | matchmaking | `buildExhibitionPairs` | intentional | — | Matchmaking exhibition pair builder utility |
| ORPH-0409 | npc | `MetaAdaptationState` | intentional | — | Exported for unit testing; consumed via evaluateAdaptation in production |
| ORPH-0410 | npc | `updateMetaAdaptation` | intentional | — | Internal helper invoked by evaluateAdaptation; exported for unit testing |
| ORPH-0412 | npc | `detectDueDecisions` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0414 | npc | `applyCrisisRescue` | intentional | — | Internal rescue handler invoked in-module; exported for unit testing |
| ORPH-0415 | npc | `consolidateOyakataMemory` | intentional | — | Live module surface — referenced outside its file (5 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0417 | npc | `emptyLeaguePerception` | intentional | — | Empty league perception factory utility |
| ORPH-0418 | npc | `emptyOyakataMemory` | intentional | — | Internal helper invoked by getMemory; exported for unit testing |
| ORPH-0420 | npc | `MAX_OPPONENT_MODELS` | intentional | — | Config constant for the opponent-model eviction cap |
| ORPH-0424 | npc | `MediaHeatBand` | intentional | — | Live module surface — referenced outside its file (13 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0429 | npc | `scoreRecruitForOyakata` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0430 | npc | `getFinanceStrategy` | intentional | — | NPC finance strategy getter utility |
| ORPH-0431 | npc | `getGovernanceStrategy` | intentional | — | NPC governance strategy getter utility |
| ORPH-0433 | npc | `DefaultRetirementStrategy` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0447 | npc | `adjustScore` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0448 | npc | `calculateMoodAdjustedThreshold` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0450 | npc | `evaluateRule` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0454 | npc | `TraitCheck` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0455 | npc | `trySpendResource` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0456 | npc | `CoordinationInput` | intentional | — | Parameter type of applyPlanConstraints; pinned by TacticalCoordinator tests |
| ORPH-0563 | npc | `PENDING_DECISION_SOFT_CAP` | intentional | — | Internal constant consumed by decisionQueue; exported for unit testing |
| ORPH-0664 | npc | `CulturalAgentContext` | intentional | — | Type contract exported for downstream typing |
| ORPH-0665 | npc | `CulturalAgentResult` | intentional | — | Type contract exported for downstream typing |
| ORPH-0461 | persistence | `ElectronArchiveService` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0462 | persistence | `ArchiveConflictError` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0463 | persistence | `OPFSArchiveService` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0465 | persistence | `resetStorageProvider` | intentional | — | Live module surface — referenced outside its file (3 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0594 | persistence | `MigrationContext` | intentional | — | Context type of migrateSave; exported for unit testing |
| ORPH-0595 | persistence | `MigrationResult` | intentional | — | Return type of migrateSave; exported for unit testing |
| ORPH-0666 | persistence | `ExcludedField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0667 | persistence | `FieldSpec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0668 | persistence | `NullableField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0669 | persistence | `OptionalField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0670 | persistence | `heyaSpec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0671 | persistence | `retiredRikishiSummaryCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0672 | persistence | `rikishiStatsCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0673 | persistence | `eventsStateCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0674 | persistence | `sponsorPoolCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0675 | persistence | `saveGameCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0566 | rikishi | `signatureKimarite` | intentional | — | Unticked service consumed via presenters/engineAccess + RikishiCarePanel; not tick-phase-bound |
| ORPH-0171 | shikona | `extractLegacyPrefix` | intentional | — | Internal helper invoked by generateLegacyShikona; exported for unit testing |
| ORPH-0172 | shikona | `extractLegacySuffix` | intentional | — | Internal helper invoked by generateLegacyShikona; exported for unit testing |
| ORPH-0173 | shikona | `RANK_RULES` | intentional | — | Rank rules table for shikona generation |
| ORPH-0174 | shikona | `resolveRankTier` | intentional | — | Rank tier resolution utility |
| ORPH-0320 | shikona | `generateRikishiName` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0622 | shikona | `collectTakenShikonas` | intentional | — | Taken-shikona set consumed by the uniqueness resolver default at :48 |
| ORPH-0187 | utils | `logger` | intentional | — | Shared singleton backing the live debug/info/warn/error wrappers (consumed by bootstrap, useFlowActions, BanzukePublisher); pinned by logger tests |
| ORPH-0205 | utils | `seededWeightedPick` | intentional | — | Random utility for seeded weighted picking |
| ORPH-0577 | utils | `isAtForeignLimit` | intentional | — | Canonical foreign-limit predicate pinned by the foreign-limit-consistency audit test; runtime callers use getForeignCountInHeya |
| ORPH-0578 | utils | `mapWithConcurrency` | intentional | — | Bounded-concurrency async mapper utility (retained API surface) |
| ORPH-0596 | utils | `isCollegeRecruit` | intentional | — | Canonical college-recruit predicate pinned by identity.test; runtime debut path keys off talent-pool poolType instead of origin parsing |
