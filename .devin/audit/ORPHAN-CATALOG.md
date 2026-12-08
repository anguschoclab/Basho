# Orphan Catalog — per-entry verdicts

*Auto-regenerated from `baseline-orphans.json` + the classification maps in
`tests/unit/audit/unreferenced-exports.test.ts`. Run `bun scripts/audit/audit-orphans.ts`
first, then regenerate this file if the baseline changed.*

**Legend** — Status: `intentional` (kept on purpose, reason in the Verdict column) /
`genuine` (confirmed dead, `ORPH-####` tracked). Currently **23 genuine** — the
burn-down deleted superseded duplicates and wired unique capabilities into live paths.

## almanac — 1 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0472 | `index` | intentional | — | Domain barrel retained as public API surface — deep-import policy leaves it unconsumed |

## banzuke — 5 entries (1 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0580 | `BanzukeDeliberation` | intentional | — | Return type of live deliberateBanzukeMovement; exported for unit testing |
| ORPH-0597 | `BanzukeUpdateOptions` | intentional | — | Options type of applyBanzukeUpdate; consumed within banzukeOps at :211 |
| ORPH-0625 | `rankPositionForRikishi` | genuine | — | ORPH-0625 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0626 | `BanzukeUpdateResult` | intentional | — | Type contract exported for downstream typing |
| ORPH-0627 | `positionKey` | intentional | — | Consumed by tests; production wiring pending |

## bard — 4 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0116 | `checkTriggeredDrama` | intentional | — | Internal drama trigger invoked by processDramaTick; exported for unit testing |
| ORPH-0117 | `checkBashoDayDrama` | intentional | — | Internal helper invoked by checkTriggeredDrama; exported for unit testing |
| ORPH-0118 | `triggerCrisis` | intentional | — | Internal crisis factory invoked by checkTriggeredDrama; exported for unit testing |
| ORPH-0120 | `VENUE_PROFILES` | intentional | — | Venue profile data for narrative generation |

## basho — 9 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0332 | `isExhibitionBasho` | intentional | — | Type-guard predicate paired with isHonbasho on the live ExhibitionBashoService (phase05 jungyo pipeline); pinned by exhibitionBasho.test |
| ORPH-0333 | `isHonbasho` | intentional | — | Name predicate consumed by getExhibitionBashoSchedule and getNextEvent; pinned by exhibitionBasho.test |
| ORPH-0598 | `ExhibitionBashoInfo` | intentional | — | Return shape of getExhibitionBashoSchedule; assembled at :80 and consumed by ExhibitionBashoService callers |
| ORPH-0599 | `isPendingShinDeshi` | intentional | — | Shin-deshi predicate consumed by maezumoPrelims entrant/torikumi paths at :64,:117 |
| ORPH-0600 | `MAEZUMO_BOUT_DAYS` | intentional | — | Maezumo bout-day calendar [3,5,7]; consumed by the module's own day filter at :111 |
| ORPH-0601 | `MAEZUMO_MAX_BOUTS` | intentional | — | Maezumo bout cap; consumed by needsMaezumoBout at :96 |
| ORPH-0602 | `MAEZUMO_WINS_TO_GRADUATE` | intentional | — | Maezumo graduation wins threshold; consumed by needsMaezumoBout at :96 |
| ORPH-0603 | `MaezumoTally` | intentional | — | Tally type of tallyMaezumo; consumed by needsMaezumoBout at :95 |
| ORPH-0604 | `tallyMaezumo` | intentional | — | Maezumo tally builder consumed by the module's schedule/graduate paths at :113,:190 |

## bout — 30 entries (1 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0122 | `chooseBaseTactic` | intentional | — | Bout AI tactic selection utility |
| ORPH-0124 | `CornerAdviceContext` | intentional | — | Parameter type of buildRecommendation/getAdvice; pinned by CornerAdvice tests |
| ORPH-0125 | `getBoutAnimationFamily` | intentional | — | Internal helper invoked by buildBoutScript; exported for unit testing |
| ORPH-0127 | `calculateTorque` | intentional | — | Internal helper invoked by computeNetTorque; exported for unit testing |
| ORPH-0128 | `computeNetTorque` | intentional | — | Internal helper invoked by evolveGripGeometry and initBeltBattle; exported for unit testing |
| ORPH-0131 | `applyRivalryToRikishi` | intentional | — | Internal helper invoked by resolveBout; exported for unit testing |
| ORPH-0143 | `calculateHansokuChance` | intentional | — | Internal helper invoked by tryHansoku; exported for unit testing |
| ORPH-0144 | `SHINITAI_INSTABILITY_DIFF_THRESHOLD` | intentional | — | Internal constant consumed by tryShinitai; value pinned by shinitai tests |
| ORPH-0145 | `YaochoIndicators` | intentional | — | Return type of evaluateYaochoIndicators consumed by checkYaocho; pinned by yaocho tests |
| ORPH-0146 | `evaluateYaochoIndicators` | intentional | — | Internal helper invoked by checkYaocho; exported for unit testing |
| ORPH-0147 | `calculateYaochoChance` | intentional | — | Internal helper invoked by checkYaocho; exported for unit testing |
| ORPH-0212 | `classifyHiwaza` | intentional | — | Internal classifier exercised directly by hiwaza.test.ts |
| ORPH-0215 | `pickTerminalKimarite` | intentional | — | Internal picker exercised directly by terminalKimarite.test.ts |
| ORPH-0300 | `resolveTacticalClash` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0301 | `getKimariteByClass` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0302 | `getKimariteByJsaCategory` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0303 | `getKimariteCount` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0304 | `getKimariteForFamily` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0473 | `index` | intentional | — | Domain barrel retained as public API surface — deep-import policy leaves it unconsumed |
| ORPH-0582 | `MatchScheduleLike` | intentional | — | Parameter type of resolveAndApplyBout; exported for unit testing |
| ORPH-0583 | `absentRikishi` | intentional | — | Internal helper invoked by tryFusensho (pre-physics walkover check); pinned by fusenshoGate/kyujoFilter/TournamentSimulatorWalkover tests |
| ORPH-0584 | `applyCompetingInjuryPenalty` | intentional | — | Internal helper invoked by resolveBout; pinned by competingInjury.test |
| ORPH-0585 | `FoulSuspicion` | intentional | — | Return type of rollFoulSuspicion; pinned by kinjite.test |
| ORPH-0586 | `pickFoulType` | intentional | — | Internal helper invoked by rollFoulSuspicion; pinned by kinjite.test |
| ORPH-0587 | `spontaneousHenkaChance` | intentional | — | Internal helper invoked by the tachiai NPC-henka loop; pinned by boutAI.desperation.test |
| ORPH-0589 | `MonoiiVerdictParams` | intentional | — | Parameter type of applyMonoiiVerdict; exported for unit testing |
| ORPH-0605 | `TitleDeciderInfo` | intentional | — | Return type of the decider-info resolver at :111; read by boutContention consumers |
| ORPH-0606 | `deriveEdgeFinishBonus` | intentional | — | Edge-finish bonus consumed by edgeCrisis' own resolution at :258 |
| ORPH-0628 | `geographyTemplateContext` | genuine | — | ORPH-0628 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0629 | `PersonGeographyFacts` | intentional | — | Type contract exported for downstream typing |

## core — 21 entries (7 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0150 | `updateHeyaImpact` | intentional | — | Impact builder heya update utility |
| ORPH-0151 | `updateRikishiImpact` | intentional | — | Impact factory sibling to the live logEventImpact/retireRikishiImpact worker-command factories; pinned by ImpactBuilder.test |
| ORPH-0152 | `updateWorldFieldImpact` | intentional | — | Impact factory sibling to the live logEventImpact/retireRikishiImpact worker-command factories; pinned by ImpactBuilder.test |
| ORPH-0305 | `getHeyaRosterIds` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0308 | `getEligibleOpponents` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0309 | `getStableFinances` | intentional | — | Live module surface — referenced outside its file (3 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0310 | `getRikishiBashoStats` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0544 | `assertWorldIdIntegrity` | intentional | — | ORPH-0544: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0545 | `findDuplicateIds` | intentional | — | ORPH-0545: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0546 | `IdIntegrityViolation` | intentional | — | ORPH-0546: idIntegrity audit API type — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0547 | `validateWorldIdIntegrity` | intentional | — | ORPH-0547: idIntegrity audit API — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0548 | `ViolationKind` | intentional | — | ORPH-0548: idIntegrity audit API type — consumed by simulationInvariants/saveLoadIntegrity tests; test refs don't count as runtime references |
| ORPH-0630 | `appendDeduped` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0631 | `EntityUpdateConfig` | intentional | — | Type contract exported for downstream typing |
| ORPH-0632 | `resolveContainerPath` | genuine | — | ORPH-0632 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0633 | `withContainerPath` | genuine | — | ORPH-0633 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0634 | `dropSupersededAdds` | genuine | — | ORPH-0634 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0635 | `dropSupersededDeletes` | genuine | — | ORPH-0635 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0636 | `reportConflictingNestedWrites` | genuine | — | ORPH-0636 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0637 | `applyOyakataCollections` | genuine | — | ORPH-0637 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0638 | `applyRikishiRemovals` | genuine | — | ORPH-0638 — Unreferenced export surface — internal helper never imported externally |

## economy — 18 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0339 | `UpgradeResult` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0340 | `KACHI_NOKORI_THRESHOLD` | intentional | — | Internal constant consumed by calculateKachiNokori; value pinned by kachiNokori.test |
| ORPH-0476 | `awards` | intentional | — | Consumed by components (HoshitoriChart, HoFInductionCeremony, KenshoManagementWidget) — components are outside the unticked scan scope |
| ORPH-0549 | `applyDemandOutcome` | intentional | — | Internal helper invoked by the resolveKoenkaiDemand path; exported for unit testing |
| ORPH-0550 | `KOENKAI_DEMAND_PROBABILITY` | intentional | — | Internal constant consumed by tickMonthlyKoenkaiDemands; exported for unit testing |
| ORPH-0551 | `KOENKAI_DEMANDS` | intentional | — | Demand table pinned by koenkaiDemands tests |
| ORPH-0552 | `koenkaiDemandDecisionId` | intentional | — | Internal helper; pinned by koenkaiDemands tests |
| ORPH-0553 | `KoenkaiDemandDef` | intentional | — | Type export; koenkai demand def API contract |
| ORPH-0554 | `KoenkaiDemandKind` | intentional | — | Type export; koenkai demand kind API contract |
| ORPH-0555 | `CANDIDATE_POOL_SIZE` | intentional | — | Internal constant consumed by refreshStaffCandidatePool; exported for unit testing |
| ORPH-0556 | `filledSlots` | intentional | — | Internal helper invoked by openSlots; exported for unit testing |
| ORPH-0557 | `monthlyWageBill` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0558 | `SEVERANCE_MONTHS` | intentional | — | Internal constant consumed by severanceCost; pinned by staffPosts tests |
| ORPH-0559 | `severanceCost` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0560 | `skillFromBands` | intentional | — | Internal helper; pinned by staffPosts tests |
| ORPH-0561 | `STAFF_POST_SLOTS` | intentional | — | Internal slot table consumed by openSlots; pinned by staffPosts tests |
| ORPH-0590 | `calculateKachiNokori` | intentional | — | Internal helper invoked by getKachiNokoriForRikishi and buildPostBashoPayload; pinned by kachiNokori tests |
| ORPH-0607 | `openSlots` | intentional | — | Staff vacancy counter consumed by the staffPosts hiring gate at :176 |

## generation — 41 entries (9 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0350 | `recruitmentBalanceMultiplier` | intentional | — | Consumed by TalentPoolNPCRecruitment (NPC recruitment pipeline); pinned by competitiveBalance tests |
| ORPH-0352 | `EARLY_SHIKONA_CHANCE` | intentional | — | Config constant for early shikona generation |
| ORPH-0353 | `EARLY_SHIKONA_MOTIVATION_BOOST` | intentional | — | Config constant for early shikona motivation boost |
| ORPH-0354 | `assignPersonalityTraits` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0355 | `assignPressPersona` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0356 | `rollBirthday` | intentional | — | Internal helper invoked by applyPersonaAssignment; exported for unit testing |
| ORPH-0357 | `PRE_SUMO_BACKGROUNDS` | intentional | — | Internal table consumed by applyBackgroundStatModifiers and assignPreSumoBackground; exported for unit testing |
| ORPH-0361 | `generateSponsorId` | intentional | — | Sponsor ID generation utility |
| ORPH-0362 | `generateSponsorNameV2` | intentional | — | Sponsor name generation utility |
| ORPH-0363 | `getTierTraitRanges` | intentional | — | Sponsor tier trait range utility |
| ORPH-0364 | `INDUSTRY_TAGS` | intentional | — | Sponsor generation industry tags; used by world factory |
| ORPH-0365 | `INITIAL_SPONSOR_TIER_DISTRIBUTION` | intentional | — | Config for initial sponsor tier distribution |
| ORPH-0366 | `rollSponsorCategory` | intentional | — | Sponsor category rolling utility |
| ORPH-0367 | `rollTier` | intentional | — | Sponsor tier rolling utility |
| ORPH-0569 | `computePopulationTarget` | intentional | — | Internal helper invoked by computeReplacementGap (live NPC-recruitment equilibrium path); exported for unit testing |
| ORPH-0591 | `deriveStyle` | intentional | — | Internal helper invoked by createCombatStats; exported for unit testing |
| ORPH-0608 | `BUST_CHANCE` | intentional | — | Bust-roll probability consumed by the candidate-stat generator at :244 |
| ORPH-0609 | `BUST_FRACTION_MAX` | intentional | — | Bust stat-loss ceiling consumed by the bust application at :245 |
| ORPH-0610 | `BUST_FRACTION_MIN` | intentional | — | Bust stat-loss floor consumed by the bust application at :245 |
| ORPH-0611 | `isCandidateSignable` | intentional | — | Signability predicate on the live talentPoolReads module at :220; JSA-eligibility contract |
| ORPH-0639 | `activeForeignBirthplaceWeights` | genuine | — | ORPH-0639 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0640 | `activeRikishiBirthplaceTable` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0641 | `BirthplaceWeightedEntry` | intentional | — | Type contract exported for downstream typing |
| ORPH-0642 | `japaneseBirthplaceWeights` | genuine | — | ORPH-0642 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0643 | `legacyPersonnelForeignWeights` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0644 | `rollJapaneseBirthplace` | genuine | — | ORPH-0644 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0645 | `totalActiveForeignWeight` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0646 | `totalActiveJapaneseWeight` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0647 | `Genotype` | intentional | — | Type contract exported for downstream typing |
| ORPH-0648 | `genotypeConditionedOnPhenotype` | genuine | — | ORPH-0648 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0649 | `buildRikishiFamilyNetworkUpserts` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0650 | `ensureRikishiFamilyNetwork` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0651 | `resolveFamilyAnchorBirthYear` | genuine | — | ORPH-0651 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0652 | `resolveFamilyBirthPlace` | genuine | — | ORPH-0652 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0653 | `foundingDateForGenesisStable` | genuine | — | ORPH-0653 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0654 | `foundingYearForGenesisStable` | genuine | — | ORPH-0654 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0655 | `collectHumanPersonReferences` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0656 | `ensurePersonIdentity` | genuine | — | ORPH-0656 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0657 | `HumanRoleCoverage` | intentional | — | Type contract exported for downstream typing |
| ORPH-0658 | `personCoversRole` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0659 | `validatePersonIdentityRegistry` | intentional | — | Consumed by tests; production wiring pending |

## governance — 11 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0311 | `KANREKI_AGE` | intentional | — | Internal constant consumed by isEligibleForKanreki and performKanrekiCeremony; value pinned by kanreki tests |
| ORPH-0312 | `KANREKI_POPULARITY_BOOST` | intentional | — | Internal constant consumed by performKanrekiCeremony; value pinned by kanreki tests |
| ORPH-0313 | `ATTENDANT_POPULARITY_BOOST` | intentional | — | Internal constant consumed by assignYokozunaAttendants; value pinned by yokozunaAttendants tests |
| ORPH-0314 | `isEligibleAttendant` | intentional | — | Internal validation helper used by assignYokozunaAttendants (same file); audit's same-file exclusion is a false positive |
| ORPH-0315 | `CONSECUTIVE_WITHDRAWAL_MULTIPLIER` | intentional | — | Internal constant consumed by recordGomenfuda; value pinned by GomenfudaService tests |
| ORPH-0316 | `GOMENFUDA_REPUTATION_PENALTY` | intentional | — | Internal constant consumed by recordGomenfuda; value pinned by GomenfudaService tests |
| ORPH-0612 | `ClanKey` | intentional | — | Electorate map key type of computeClanElectorate at :69 |
| ORPH-0613 | `EXTERNAL_BOARD_SEATS` | intentional | — | External-board seat count consumed by the elections seat allocation at :263 |
| ORPH-0614 | `UNAFFILIATED` | intentional | — | Sentinel clan key backing clanKeyOf at :38 — the no-ichimon electorate bucket |
| ORPH-0615 | `getMotionCatalogEntry` | intentional | — | Motion-catalog lookup consumed by the service at :185,:349 and re-exported at :399 |
| ORPH-0616 | `SCANDAL_PR_REDUCTION` | intentional | — | PR-cleanup scandal-score decrement consumed by the service's own reduction at :272 |

## health — 6 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0372 | `ENCOURAGEMENT_MOTIVATION_BOOST` | intentional | — | Config constant for encouragement action |
| ORPH-0373 | `calculateWeeklyInjuryChance` | intentional | — | Internal helper invoked by rollWeeklyInjury; exported for unit testing |
| ORPH-0374 | `clearInjury` | intentional | — | Internal helper invoked by onBoutResolvedInjury; exported for unit testing |
| ORPH-0375 | `toInjuryEvent` | intentional | — | Internal helper invoked by clearInjury; exported for unit testing |
| ORPH-0562 | `PHYSIO_WEEKS_PER_SESSION` | intentional | — | Internal constant consumed by physio purchase flow; exported for unit testing |
| ORPH-0592 | `RecoveryTickResult` | intentional | — | Return type of tickRikishiRecovery; exported for unit testing |

## history — 5 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0378 | `tryAddInductee` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0379 | `generateCareerSnapshot` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0382 | `BashoKey` | intentional | — | Live module surface — referenced outside its file (6 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0388 | `computeStatureBand` | intentional | — | Internal helper invoked by runPrestigeDecay; exported for unit testing |
| ORPH-0660 | `computeConsecutiveBashoFought` | intentional | — | Consumed by tests; production wiring pending |

## keshoMawashi — 1 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0477 | `KeshoMawashiGenerator` | intentional | — | Compatibility barrel re-exporting the kesho-mawashi generator pipeline — pinned by dedicated tests |

## legacy — 4 entries (2 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0593 | `mergeTenureDelta` | intentional | — | Internal helper invoked by applyBashoTenure and applyTenureDeltas; exported for unit testing |
| ORPH-0661 | `buildSuccessorOyakata` | genuine | — | ORPH-0661 — Unreferenced export surface — internal helper never imported externally |
| ORPH-0662 | `transferElderStock` | intentional | — | Consumed by tests; production wiring pending |
| ORPH-0663 | `upsertSuccessorIdentity` | genuine | — | ORPH-0663 — Unreferenced export surface — internal helper never imported externally |

## lifecycle — 3 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0478 | `CareerService` | intentional | — | Compatibility facade delegating to the unified retirement processor — pinned by dedicated tests |
| ORPH-0617 | `PlayerFoundingEligibility` | intentional | — | Return type of evaluatePlayerFounding at :40 — player stable-founding contract |
| ORPH-0618 | `maybeFoundStable` | intentional | — | Founding entry invoked by the retiree conversion path at :168; re-exported service surface |

## matchmaking — 6 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0159 | `isMakuuchiDebut` | intentional | — | Internal helper invoked by checkDebutShowcase; exported for unit testing |
| ORPH-0160 | `scoreDrama` | intentional | — | Internal helper invoked by applyDramaBudget and isMakuuchiDebut; exported for unit testing |
| ORPH-0161 | `DEFAULT_MATCHMAKING_RULES` | intentional | — | Default matchmaking rules; used by basho setup |
| ORPH-0163 | `buildCandidatePairs` | intentional | — | Internal helper invoked by generatePairs; exported for unit testing |
| ORPH-0164 | `buildPlayoffPairs` | intentional | — | Matchmaking playoff pair builder utility |
| ORPH-0165 | `buildExhibitionPairs` | intentional | — | Matchmaking exhibition pair builder utility |

## narrative — 10 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0405 | `hydrateDescriptor` | intentional | — | Narrative prose hydration utility |
| ORPH-0406 | `PressConferenceContext` | intentional | — | Parameter type of generatePressConference; pinned by PostBashoPress tests |
| ORPH-0407 | `bumpTrigger` | intentional | — | Rivalry heat bump trigger utility |
| ORPH-0484 | `narrativeDescriptions` | intentional | — | Consumed by src/presenters/uiDigest.ts — presenters are outside the unticked scan scope |
| ORPH-0571 | `KadobanStatus` | intentional | — | Parameter type of the live promotionBands.kadobanDramaBand API; pinned by promotionBands tests |
| ORPH-0572 | `promotionBands` | intentional | — | Consumed by src/presenters/projections/promotionProjections.ts — presenters are outside the unticked scan scope |
| ORPH-0573 | `resolveKadobanDramaBand` | intentional | — | Internal resolver invoked by promotionBands.kadobanDramaBand; exported for unit testing |
| ORPH-0574 | `resolveOzekiRunBand` | intentional | — | Internal resolver invoked by promotionBands.ozekiRunBand; exported for unit testing |
| ORPH-0575 | `resolveYokozunaRunBand` | intentional | — | Internal resolver invoked by promotionBands.yokozunaRunBand; exported for unit testing |
| ORPH-0576 | `resolveYokozunaSupportBand` | intentional | — | Internal resolver invoked by resolveYokozunaRunBand and promotionBands; exported for unit testing |

## npc — 22 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0409 | `MetaAdaptationState` | intentional | — | Exported for unit testing; consumed via evaluateAdaptation in production |
| ORPH-0410 | `updateMetaAdaptation` | intentional | — | Internal helper invoked by evaluateAdaptation; exported for unit testing |
| ORPH-0412 | `detectDueDecisions` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0414 | `applyCrisisRescue` | intentional | — | Internal rescue handler invoked in-module; exported for unit testing |
| ORPH-0415 | `consolidateOyakataMemory` | intentional | — | Live module surface — referenced outside its file (5 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0417 | `emptyLeaguePerception` | intentional | — | Empty league perception factory utility |
| ORPH-0418 | `emptyOyakataMemory` | intentional | — | Internal helper invoked by getMemory; exported for unit testing |
| ORPH-0420 | `MAX_OPPONENT_MODELS` | intentional | — | Config constant for the opponent-model eviction cap |
| ORPH-0424 | `MediaHeatBand` | intentional | — | Live module surface — referenced outside its file (13 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0429 | `scoreRecruitForOyakata` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0430 | `getFinanceStrategy` | intentional | — | NPC finance strategy getter utility |
| ORPH-0431 | `getGovernanceStrategy` | intentional | — | NPC governance strategy getter utility |
| ORPH-0433 | `DefaultRetirementStrategy` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0447 | `adjustScore` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0448 | `calculateMoodAdjustedThreshold` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0450 | `evaluateRule` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0454 | `TraitCheck` | intentional | — | Live module surface — referenced outside its file (4 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0455 | `trySpendResource` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0456 | `CoordinationInput` | intentional | — | Parameter type of applyPlanConstraints; pinned by TacticalCoordinator tests |
| ORPH-0563 | `PENDING_DECISION_SOFT_CAP` | intentional | — | Internal constant consumed by decisionQueue; exported for unit testing |
| ORPH-0664 | `CulturalAgentContext` | intentional | — | Type contract exported for downstream typing |
| ORPH-0665 | `CulturalAgentResult` | intentional | — | Type contract exported for downstream typing |

## persistence — 16 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0461 | `ElectronArchiveService` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0462 | `ArchiveConflictError` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0463 | `OPFSArchiveService` | intentional | — | Live module surface — referenced outside its file (1 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0465 | `resetStorageProvider` | intentional | — | Live module surface — referenced outside its file (3 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0594 | `MigrationContext` | intentional | — | Context type of migrateSave; exported for unit testing |
| ORPH-0595 | `MigrationResult` | intentional | — | Return type of migrateSave; exported for unit testing |
| ORPH-0666 | `ExcludedField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0667 | `FieldSpec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0668 | `NullableField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0669 | `OptionalField` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0670 | `heyaSpec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0671 | `retiredRikishiSummaryCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0672 | `rikishiStatsCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0673 | `eventsStateCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0674 | `sponsorPoolCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |
| ORPH-0675 | `saveGameCodec` | intentional | — | Wave-5 explicit save codec foundation — committed for schema-first serialization wiring |

## recruitment — 9 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0466 | `getConfidenceFromLevel` | intentional | — | Internal helper invoked by getConfidenceLevel; exported for unit testing |
| ORPH-0467 | `getEstimatedValue` | intentional | — | Internal helper invoked by resolveScoutedAttribute; exported for unit testing |
| ORPH-0469 | `scoutingNoiseSpread` | intentional | — | Internal helper invoked by perceivedTalentSeed; exported for unit testing |
| ORPH-0470 | `getQualityBonus` | intentional | — | Public helper exercised directly by youthAcademy.test.ts |
| ORPH-0564 | `ScoutStats` | intentional | — | Type export; scout stats API contract |
| ORPH-0565 | `ScoutTierDef` | intentional | — | Type export; scout mission tier API contract |
| ORPH-0619 | `OWN_ROSTER_CA_SPREAD` | intentional | — | Own-roster CA fog-of-war spread consumed by perceivedAbility at :45,:95 |
| ORPH-0620 | `OWN_ROSTER_PA_SPREAD` | intentional | — | Own-roster PA spread derived from OWN_ROSTER_CA_SPREAD at :39 |
| ORPH-0621 | `perceivedAbility` | intentional | — | Module entry — perceivedAbility service consumed via sibling named exports by scouting/fog-of-war |

## rikishi — 1 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0566 | `signatureKimarite` | intentional | — | Unticked service consumed via presenters/engineAccess + RikishiCarePanel; not tick-phase-bound |

## shikona — 6 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0171 | `extractLegacyPrefix` | intentional | — | Internal helper invoked by generateLegacyShikona; exported for unit testing |
| ORPH-0172 | `extractLegacySuffix` | intentional | — | Internal helper invoked by generateLegacyShikona; exported for unit testing |
| ORPH-0173 | `RANK_RULES` | intentional | — | Rank rules table for shikona generation |
| ORPH-0174 | `resolveRankTier` | intentional | — | Rank tier resolution utility |
| ORPH-0320 | `generateRikishiName` | intentional | — | Live module surface — referenced outside its file (2 consumer(s) via deep path or type-position import the auditor cannot resolve) |
| ORPH-0622 | `collectTakenShikonas` | intentional | — | Taken-shikona set consumed by the uniqueness resolver default at :48 |

## training — 18 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0181 | `WEIGHT_JOURNEY_MIN_GAP` | intentional | — | Config constant for weight journey min gap |
| ORPH-0182 | `WEIGHT_JOURNEY_WEEKLY_GAIN` | intentional | — | Internal constant consumed by applyWeightJourneyTick; value pinned by WeightJourney tests |
| ORPH-0183 | `WEIGHT_JOURNEY_POWER_BOOST` | intentional | — | Config constant for weight journey power boost |
| ORPH-0184 | `WEIGHT_JOURNEY_BALANCE_BOOST` | intentional | — | Config constant for weight journey balance boost |
| ORPH-0185 | `shouldEnterWeightJourney` | intentional | — | Internal helper invoked by applyWeightJourneyTick; exported for unit testing |
| ORPH-0322 | `diminishingReturnsMult` | intentional | — | Internal helper invoked by calculateGrowthWithModifiers; exported for unit testing |
| ORPH-0323 | `getStatCeiling` | intentional | — | Internal helper invoked by getEffectiveCeiling; exported for unit testing |
| ORPH-0324 | `normalizeTrainingProfile` | intentional | — | Internal helper invoked by calculateFatigueDelta and calculateGrowthWithModifiers; exported for unit testing |
| ORPH-0325 | `isEligibleTsukebito` | intentional | — | Internal helper invoked by assignTsukebito, isJuniorTsukebitoEligible, and setTsukebito; exported for unit testing |
| ORPH-0326 | `OTOTODESHI_FATIGUE_PENALTY` | intentional | — | Policy constant consumed by applyWeeklyOtotodeshiEffects; value pinned by TsukebitoService tests |
| ORPH-0327 | `OTOTODESHI_MENTAL_GAIN` | intentional | — | Policy constant consumed by applyWeeklyOtotodeshiEffects; value pinned by TsukebitoService tests |
| ORPH-0328 | `TSUKEBITO_MORALE_BOOST` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0329 | `TSUKEBITO_SENIOR_RANK_THRESHOLD` | intentional | — | Policy constant consumed by isEligibleForTsukebito; value pinned by TsukebitoService tests |
| ORPH-0330 | `TSUKEBITO_TECHNIQUE_EXPOSURE` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0331 | `TSUKEBITO_TRAINING_BOOST` | intentional | — | Policy constant consumed by applyWeeklyTsukebitoBenefits; value pinned by TsukebitoService tests |
| ORPH-0567 | `getRestFatigueFloor` | intentional | — | Internal helper invoked by weeklyTraining; pinned by dormitory tests |
| ORPH-0623 | `HEIGHT_WEEKLY_MAX_GAIN` | intentional | — | Height growth cap consumed by WeightJourney gain clamp at :235 |
| ORPH-0624 | `NATURAL_WEIGHT_WEEKLY_GAIN` | intentional | — | Natural weight gain rate consumed by the weight journey at :259 |

## uranai — 3 entries (3 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0676 | `actions` | genuine | — | ORPH-0676 — Unticked uranai service module — no tick phase consumes it |
| ORPH-0677 | `seasonalObservances` | genuine | — | ORPH-0677 — Unticked uranai service module — no tick phase consumes it |
| ORPH-0678 | `socialTexture` | genuine | — | ORPH-0678 — Unticked uranai service module — no tick phase consumes it |

## utils — 5 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0187 | `logger` | intentional | — | Shared singleton backing the live debug/info/warn/error wrappers (consumed by bootstrap, useFlowActions, BanzukePublisher); pinned by logger tests |
| ORPH-0205 | `seededWeightedPick` | intentional | — | Random utility for seeded weighted picking |
| ORPH-0577 | `isAtForeignLimit` | intentional | — | Canonical foreign-limit predicate pinned by the foreign-limit-consistency audit test; runtime callers use getForeignCountInHeya |
| ORPH-0578 | `mapWithConcurrency` | intentional | — | Bounded-concurrency async mapper utility (retained API surface) |
| ORPH-0596 | `isCollegeRecruit` | intentional | — | Canonical college-recruit predicate pinned by identity.test; runtime debut path keys off talent-pool poolType instead of origin parsing |

## welfare — 2 entries (0 genuine)

| ID | Symbol | Status | What it does | Verdict |
|---|---|---|---|---|
| ORPH-0471 | `getSeverityWeight` | intentional | — | Internal helper invoked by computeInjuryPressure; exported for unit testing |
| ORPH-0568 | `harmonyBandFor` | intentional | — | Internal helper invoked by harmony module; pinned by harmony tests |
