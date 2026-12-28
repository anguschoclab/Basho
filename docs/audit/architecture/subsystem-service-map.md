# Subsystem Service Map

> Status: GENERATED
> Generated: 2026-12-28
> Commit: f880fecea
> Methodology: Service filename scan plus exact basename references across tick, worker, presenter, and other source files.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/subsystem-service-map-c2.md

| Service | Domain | Path | Tick refs | Worker refs | Presenter refs | Other refs |
| --- | --- | --- | --- | --- | --- | --- |
| `AchievementService` | achievements | `src/engine/achievements/AchievementService.ts` | 1 | 0 | 0 | 1 |
| `AttendanceService` | attendance | `src/engine/attendance/AttendanceService.ts` | 0 | 0 | 0 | 7 |
| `ExhibitionBashoService` | basho | `src/engine/basho/ExhibitionBashoService.ts` | 1 | 0 | 0 | 0 |
| `NakabiService` | basho | `src/engine/basho/NakabiService.ts` | 1 | 0 | 2 | 1 |
| `BookmarkService` | bookmark | `src/engine/bookmark/BookmarkService.ts` | 0 | 1 | 1 | 1 |
| `TraditionalCalendarService` | calendar | `src/engine/calendar/TraditionalCalendarService.ts` | 0 | 0 | 0 | 3 |
| `GlobalCupService` | economy | `src/engine/economy/GlobalCupService.ts` | 2 | 0 | 0 | 0 |
| `InfrastructureService` | economy | `src/engine/economy/InfrastructureService.ts` | 2 | 1 | 0 | 3 |
| `KachiNokoriService` | economy | `src/engine/economy/KachiNokoriService.ts` | 1 | 0 | 1 | 0 |
| `KenshoService` | economy | `src/engine/economy/KenshoService.ts` | 0 | 0 | 0 | 2 |
| `MochikyukinService` | economy | `src/engine/economy/MochikyukinService.ts` | 1 | 0 | 0 | 2 |
| `OutsideIncomeService` | economy | `src/engine/economy/OutsideIncomeService.ts` | 1 | 0 | 0 | 1 |
| `SponsorContractService` | economy | `src/engine/economy/SponsorContractService.ts` | 1 | 1 | 2 | 0 |
| `SponsorshipService` | economy | `src/engine/economy/SponsorshipService.ts` | 0 | 0 | 3 | 8 |
| `TravelAllowanceService` | economy | `src/engine/economy/TravelAllowanceService.ts` | 1 | 0 | 0 | 1 |
| `chainService` | events | `src/engine/events/chains/chainService.ts` | 1 | 0 | 0 | 1 |
| `CandidatePoolService` | generation | `src/engine/generation/CandidatePoolService.ts` | 1 | 1 | 1 | 2 |
| `FamilyBondService` | generation | `src/engine/generation/FamilyBondService.ts` | 0 | 0 | 0 | 2 |
| `FamilyNetworkService` | generation | `src/engine/generation/FamilyNetworkService.ts` | 0 | 0 | 0 | 7 |
| `MaezumoService` | generation | `src/engine/generation/MaezumoService.ts` | 0 | 0 | 0 | 2 |
| `PersonIdentityService` | generation | `src/engine/generation/PersonIdentityService.ts` | 0 | 0 | 0 | 11 |
| `TalentPoolService` | generation | `src/engine/generation/TalentPoolService.ts` | 3 | 1 | 4 | 3 |
| `TalentPoolStateService` | generation | `src/engine/generation/TalentPoolStateService.ts` | 0 | 0 | 0 | 5 |
| `GomenfudaService` | governance | `src/engine/governance/services/GomenfudaService.ts` | 1 | 1 | 1 | 0 |
| `GovernanceService` | governance | `src/engine/governance/services/GovernanceService.ts` | 0 | 1 | 0 | 1 |
| `KihakuService` | governance | `src/engine/governance/services/KihakuService.ts` | 0 | 0 | 1 | 3 |
| `MyosekiTradingService` | governance | `src/engine/governance/services/MyosekiTradingService.ts` | 1 | 1 | 0 | 1 |
| `PoliticalFavorsService` | governance | `src/engine/governance/services/PoliticalFavorsService.ts` | 0 | 1 | 1 | 2 |
| `RikishiCouncilService` | governance | `src/engine/governance/services/RikishiCouncilService.ts` | 2 | 1 | 1 | 0 |
| `ScandalService` | governance | `src/engine/governance/services/ScandalService.ts` | 2 | 1 | 1 | 8 |
| `YokozunaService` | governance | `src/engine/governance/services/YokozunaService.ts` | 1 | 0 | 0 | 0 |
| `InjuryService` | health | `src/engine/health/InjuryService.ts` | 1 | 0 | 0 | 6 |
| `MinorIllnessService` | health | `src/engine/health/MinorIllnessService.ts` | 1 | 0 | 0 | 0 |
| `RecoveryService` | health | `src/engine/health/RecoveryService.ts` | 1 | 0 | 0 | 2 |
| `SeriousIllnessService` | health | `src/engine/health/SeriousIllnessService.ts` | 1 | 0 | 0 | 0 |
| `EraDriftService` | history | `src/engine/history/EraDriftService.ts` | 1 | 0 | 2 | 3 |
| `HistoryService` | history | `src/engine/history/HistoryService.ts` | 1 | 0 | 0 | 0 |
| `BloodlineService` | legacy | `src/engine/legacy/BloodlineService.ts` | 1 | 0 | 0 | 3 |
| `DynastyService` | legacy | `src/engine/legacy/DynastyService.ts` | 2 | 1 | 0 | 10 |
| `LegacyService` | legacy | `src/engine/legacy/LegacyService.ts` | 0 | 0 | 0 | 2 |
| `TrainingPhilosophyService` | legacy | `src/engine/legacy/TrainingPhilosophyService.ts` | 1 | 0 | 0 | 6 |
| `CompetitionService` | lifecycle | `src/engine/lifecycle/CompetitionService.ts` | 0 | 0 | 0 | 2 |
| `RegistryService` | lifecycle | `src/engine/lifecycle/RegistryService.ts` | 0 | 0 | 0 | 1 |
| `MediaBoutService` | media | `src/engine/media/MediaBoutService.ts` | 0 | 0 | 0 | 2 |
| `MediaEventService` | media | `src/engine/media/MediaEventService.ts` | 1 | 1 | 0 | 2 |
| `MediaImpactService` | media | `src/engine/media/MediaImpactService.ts` | 0 | 0 | 0 | 2 |
| `MediaPreBashoService` | media | `src/engine/media/MediaPreBashoService.ts` | 0 | 0 | 0 | 1 |
| `MediaService` | media | `src/engine/media/MediaService.ts` | 4 | 0 | 0 | 10 |
| `MediaStateService` | media | `src/engine/media/MediaStateService.ts` | 0 | 0 | 0 | 4 |
| `CrisisService` | narrative | `src/engine/narrative/CrisisService.ts` | 1 | 0 | 0 | 1 |
| `NarrativeService` | narrative | `src/engine/narrative/NarrativeService.ts` | 0 | 0 | 3 | 10 |
| `PostBashoPressService` | narrative | `src/engine/narrative/PostBashoPressService.ts` | 0 | 0 | 0 | 1 |
| `RivalryHeatService` | narrative | `src/engine/narrative/RivalryHeatService.ts` | 1 | 0 | 0 | 5 |
| `RivalryService` | narrative | `src/engine/narrative/RivalryService.ts` | 0 | 0 | 1 | 6 |
| `GlossaryService` | narrative | `src/engine/narrative/glossary/GlossaryService.ts` | 0 | 0 | 2 | 3 |
| `AdvisorService` | npc | `src/engine/npc/advisor/AdvisorService.ts` | 0 | 1 | 1 | 1 |
| `RikishiAgencyService` | npc | `src/engine/npc/agency/RikishiAgencyService.ts` | 1 | 0 | 0 | 0 |
| `NPCPersonaService` | npc | `src/engine/npc/personas/NPCPersonaService.ts` | 0 | 0 | 0 | 2 |
| `NPCStrategyService` | npc | `src/engine/npc/strategy/NPCStrategyService.ts` | 0 | 0 | 0 | 2 |
| `ObjectivesService` | objectives | `src/engine/objectives/ObjectivesService.ts` | 1 | 1 | 0 | 0 |
| `GyojiService` | officials | `src/engine/officials/GyojiService.ts` | 0 | 0 | 0 | 4 |
| `MigrationService` | persistence | `src/engine/persistence/MigrationService.ts` | 0 | 0 | 0 | 3 |
| `SaveSlotService` | persistence | `src/engine/persistence/SaveSlotService.ts` | 0 | 0 | 0 | 3 |
| `SerializationService` | persistence | `src/engine/persistence/SerializationService.ts` | 0 | 0 | 0 | 3 |
| `FogOfWarService` | recruitment | `src/engine/recruitment/FogOfWarService.ts` | 0 | 0 | 0 | 4 |
| `ScoutingService` | recruitment | `src/engine/recruitment/ScoutingService.ts` | 0 | 0 | 2 | 2 |
| `YouthAcademyService` | recruitment | `src/engine/recruitment/YouthAcademyService.ts` | 2 | 1 | 1 | 1 |
| `AutoSimService` | simulation | `src/engine/simulation/AutoSimService.ts` | 2 | 0 | 0 | 2 |
| `ChronicleService` | simulation | `src/engine/simulation/ChronicleService.ts` | 0 | 0 | 0 | 1 |
| `SimTuningService` | simulation | `src/engine/simulation/SimTuningService.ts` | 0 | 0 | 0 | 1 |
| `DegeikoService` | training | `src/engine/training/DegeikoService.ts` | 1 | 1 | 0 | 2 |
| `MentorshipService` | training | `src/engine/training/MentorshipService.ts` | 2 | 1 | 1 | 7 |
| `SparringService` | training | `src/engine/training/SparringService.ts` | 2 | 1 | 1 | 3 |
| `TrainingService` | training | `src/engine/training/TrainingService.ts` | 2 | 0 | 1 | 4 |
| `TsukebitoService` | training | `src/engine/training/TsukebitoService.ts` | 1 | 1 | 1 | 0 |
| `TutorialService` | tutorial | `src/engine/tutorial/TutorialService.ts` | 0 | 1 | 0 | 0 |
| `WelfareService` | welfare | `src/engine/welfare/WelfareService.ts` | 3 | 0 | 0 | 0 |
| `WorldCircuitService` | worldCircuit | `src/engine/worldCircuit/WorldCircuitService.ts` | 2 | 3 | 3 | 2 |
