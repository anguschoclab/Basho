# Worker Command Surface

> Status: GENERATED
> Generated: 2026-12-28
> Commit: f880fecea
> Methodology: Exact extraction of type literals from engine/worker/types.ts, filtered against worker response types, plus textual dispatch/handler evidence.
> Refresh: `bun scripts/audit/generate-architecture-baseline.ts`
> Supersedes: docs/audit/archive/worker-command-surface-c3.md

| Command | Status | Handler refs | Exact dispatch | Indirect candidates | NPC refs | Validation signals |
| --- | --- | --- | --- | --- | --- | --- |
| `ACCEPT_EXHIBITION` | HAS_EXACT_DISPATCH | 2 | `src/components/dashboard/DashboardStatusSections.tsx`<br>`src/pages/RegionalHubPage.tsx` | `src/components/dashboard/DashboardStatusSections.tsx`<br>`src/pages/RegionalHubPage.tsx` | 0 | playerHeyaId, if (! |
| `ADD_SPARRING_PAIR` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `ADVANCE_TUTORIAL_STEP` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `APPLY_PRESS_CONFERENCE` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `ASSIGN_MENTOR` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `BOOKMARK_ENTITY` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `BUILD_FOREIGN_ACADEMY` | HAS_EXACT_DISPATCH | 1 | `src/pages/RegionalHubPage.tsx` | `src/pages/RegionalHubPage.tsx` | 0 | playerHeyaId |
| `BUILD_INFRASTRUCTURE` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `BUILD_YOUTH_ACADEMY` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | 0 | playerHeyaId |
| `BUY_MYOSEKI` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useMyosekiMarket.ts` | `src/hooks/useMyosekiMarket.ts` | 0 | playerHeyaId |
| `BUY_PHYSIO` | HAS_EXACT_DISPATCH | 2 | `src/components/rikishi/RikishiCarePanelSections.tsx` | `src/components/rikishi/RikishiCarePanelSections.tsx` | 0 | playerHeyaId, if (! |
| `CHANGE_ICHIMON` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/GovernancePoliticsTab.tsx` | `src/components/governance/GovernancePoliticsTab.tsx` | 0 | playerHeyaId |
| `COMMAND_RESULT` | HAS_INDIRECT_DISPATCH_CANDIDATE | 2 | — | `src/state/stores/gameStore.ts` | 0 | if (!, warn(, playerHeyaId |
| `COMPLETE_TUTORIAL` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `CONSULT_URANAI` | HAS_EXACT_DISPATCH | 2 | `src/components/rikishi/RikishiCarePanelSections.tsx` | `src/components/rikishi/RikishiCarePanelSections.tsx` | 0 | playerHeyaId, if (! |
| `DECLINE_EXHIBITION` | HAS_EXACT_DISPATCH | 1 | `src/components/dashboard/DashboardStatusSections.tsx`<br>`src/pages/RegionalHubPage.tsx` | `src/components/dashboard/DashboardStatusSections.tsx`<br>`src/pages/RegionalHubPage.tsx` | 0 | playerHeyaId |
| `FINISH_EXHIBITION` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `FIRE_STAFF` | HAS_EXACT_DISPATCH | 1 | `src/pages/StaffPage.tsx` | `src/pages/StaffPage.tsx` | 0 | playerHeyaId |
| `GO_ON_HOLIDAY` | HAS_EXACT_DISPATCH | 3 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts`<br>`src/state/stores/gameStore.ts` | 0 | playerHeyaId, if (!, warn( |
| `HANDLE_MEDIA_EVENT` | HAS_EXACT_DISPATCH | 1 | `src/components/media/MediaPageSections.tsx` | `src/components/media/MediaPageSections.tsx` | 0 | playerHeyaId |
| `HIRE_ACADEMY_STAFF` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | 0 | playerHeyaId |
| `HIRE_STAFF` | HAS_EXACT_DISPATCH | 1 | `src/pages/StaffPage.tsx` | `src/pages/StaffPage.tsx` | 0 | playerHeyaId |
| `HIRE_STAFF_CANDIDATE` | HAS_EXACT_DISPATCH | 1 | `src/pages/StaffPage.tsx` | `src/pages/StaffPage.tsx` | 0 | playerHeyaId |
| `INVEST_ACADEMY` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | 0 | playerHeyaId |
| `INVEST_IN_FACILITY` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `ISSUE_RULING` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/GovernanceOverviewTab.tsx`<br>`src/state/game/provider/useCommandActions.ts` | `src/components/governance/GovernanceOverviewTab.tsx`<br>`src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `LEASE_MYOSEKI` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useMyosekiMarket.ts` | `src/hooks/useMyosekiMarket.ts` | 0 | playerHeyaId |
| `LIST_FOR_TRANSFER` | HAS_EXACT_DISPATCH | 2 | `src/hooks/useTransferMarket.ts` | `src/hooks/useTransferMarket.ts` | 0 | playerHeyaId, if (! |
| `LIST_MYOSEKI_FOR_SALE` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useMyosekiMarket.ts` | `src/hooks/useMyosekiMarket.ts` | 0 | playerHeyaId |
| `LOAD_WORLD` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useWorkerSync.ts` | `src/state/game/provider/useWorkerSync.ts` | 0 | playerHeyaId |
| `MAKE_TRANSFER_OFFER` | HAS_EXACT_DISPATCH | 2 | `src/hooks/useTransferMarket.ts` | `src/hooks/useTransferMarket.ts` | 0 | playerHeyaId, if (! |
| `MANAGE_ACADEMY` | HAS_EXACT_DISPATCH | 1 | `src/pages/RegionalHubPage.tsx` | `src/pages/RegionalHubPage.tsx` | 0 | playerHeyaId |
| `OFFER_CONTRACT` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | 0 | playerHeyaId |
| `PAUSE_SIM` | HAS_EXACT_DISPATCH | 1 | `src/components/layout/TopNavBarSections.tsx`<br>`src/state/stores/gameStore.ts` | `src/components/layout/TopNavBarSections.tsx`<br>`src/state/stores/gameStore.ts` | 0 | playerHeyaId |
| `PERFORM_RITUAL` | HAS_INDIRECT_DISPATCH_CANDIDATE | 2 | — | `src/components/rikishi/RikishiCarePanelSections.tsx` | 0 | playerHeyaId, if (! |
| `PLAYER_FOUND_STABLE` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx` | `src/components/stable/StablePageTabs.tsx` | 0 | playerHeyaId |
| `POACH_CANDIDATE` | HAS_EXACT_DISPATCH | 1 | `src/pages/CandidatePoolPage.tsx` | `src/pages/CandidatePoolPage.tsx` | 0 | playerHeyaId |
| `PREPAY_LOAN` | HAS_EXACT_DISPATCH | 1 | `src/pages/EconomyPage.tsx` | `src/pages/EconomyPage.tsx` | 0 | playerHeyaId |
| `PROMOTE_INTAKE` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | 0 | playerHeyaId |
| `PROPOSE_COUNCIL_MOTION` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/RikishiCouncilPanel.tsx` | `src/components/governance/RikishiCouncilPanel.tsx` | 0 | playerHeyaId |
| `RECRUIT_SPONSOR` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `REMOVE_MENTOR` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `REMOVE_SPARRING_PAIR` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `REMOVE_TSUKEBITO` | HAS_EXACT_DISPATCH | 2 | `src/components/stable/StablePageTabs.tsx` | `src/components/stable/StablePageTabs.tsx` | 0 | playerHeyaId, if (! |
| `RENEW_SPONSOR` | HAS_EXACT_DISPATCH | 1 | `src/components/economy/SponsorContractsPanel.tsx` | `src/components/economy/SponsorContractsPanel.tsx` | 0 | playerHeyaId |
| `REPAIR_INFRASTRUCTURE` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `REQUEST_BAILOUT` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useEconomyDerived.ts` | `src/hooks/useEconomyDerived.ts` | 0 | playerHeyaId |
| `REQUEST_DEGEIKO` | HAS_EXACT_DISPATCH | 2 | `src/components/training/DegeikoPanel.tsx` | `src/components/training/DegeikoPanel.tsx` | 0 | playerHeyaId, if (! |
| `REQUEST_POLITICAL_FAVOR` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/GovernancePoliticsTab.tsx` | `src/components/governance/GovernancePoliticsTab.tsx` | 0 | playerHeyaId |
| `RESOLVE_CRISIS` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/CrisisModal.tsx` | `src/components/governance/CrisisModal.tsx` | 0 | playerHeyaId |
| `RESOLVE_LOOP_DECISION` | HAS_EXACT_DISPATCH | 1 | `src/components/dashboard/ActionQueueWidget.tsx`<br>`src/components/governance/CrisisModal.tsx`<br>`src/pages/WeeklyDigestPage.tsx` | `src/components/dashboard/ActionQueueWidget.tsx`<br>`src/components/governance/CrisisModal.tsx`<br>`src/pages/WeeklyDigestPage.tsx` | 0 | playerHeyaId |
| `RESUME_SIM` | HAS_EXACT_DISPATCH | 1 | `src/components/layout/TopNavBarSections.tsx`<br>`src/state/stores/gameStore.ts` | `src/components/layout/TopNavBarSections.tsx`<br>`src/state/stores/gameStore.ts` | 0 | playerHeyaId |
| `RETIRE_RIKISHI` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `RETURN_MYOSEKI_LEASE` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useMyosekiMarket.ts` | `src/hooks/useMyosekiMarket.ts` | 0 | playerHeyaId |
| `SCHEDULE_CULTURAL_EVENT` | HAS_EXACT_DISPATCH | 2 | `src/components/stable/StablePageTabs.tsx` | `src/components/rikishi/RikishiCarePanelSections.tsx`<br>`src/components/stable/StablePageTabs.tsx` | 0 | playerHeyaId, if (! |
| `SCOUT_CANDIDATE` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | 0 | playerHeyaId |
| `SCOUT_POOL` | HAS_EXACT_DISPATCH | 1 | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | `src/hooks/useRecruitingState.ts`<br>`src/pages/TalentPoolPage.tsx` | 0 | playerHeyaId |
| `SEND_SCOUT` | HAS_EXACT_DISPATCH | 1 | `src/pages/ScoutingPage.tsx` | `src/pages/ScoutingPage.tsx` | 0 | playerHeyaId |
| `SET_HEYA_DIET` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `SET_KESHO_CONFIG` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId, if (! |
| `SET_RIKISHI_DIET` | HAS_EXACT_DISPATCH | 2 | `src/components/rikishi/RikishiCarePanelSections.tsx` | `src/components/rikishi/RikishiCarePanelSections.tsx` | 0 | playerHeyaId, if (! |
| `SET_RIKISHI_EFFORT` | HAS_EXACT_DISPATCH | 2 | `src/components/rikishi/RikishiCarePanelSections.tsx` | `src/components/rikishi/RikishiCarePanelSections.tsx` | 0 | playerHeyaId, if (! |
| `SET_RITUAL_POLICY` | HAS_EXACT_DISPATCH | 2 | `src/components/stable/StablePageTabs.tsx` | `src/components/stable/StablePageTabs.tsx` | 0 | playerHeyaId, if (! |
| `SET_SCOUTING_INVESTMENT` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `SET_TRAINING_STATE` | HAS_EXACT_DISPATCH | 2 | `src/hooks/useTrainingProfile.ts`<br>`src/hooks/useTrainingState.ts` | `src/hooks/useTrainingProfile.ts`<br>`src/hooks/useTrainingState.ts` | 0 | playerHeyaId, if (! |
| `SET_TSUKEBITO` | HAS_EXACT_DISPATCH | 2 | `src/components/stable/StablePageTabs.tsx` | `src/components/stable/StablePageTabs.tsx` | 0 | playerHeyaId, if (! |
| `SET_TUTORIAL_FLAG` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `SPEND_POLITICAL_CAPITAL` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `START_WORLD` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useFlowActions.ts` | `src/state/game/provider/useFlowActions.ts` | 0 | playerHeyaId |
| `TICK_DAY` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useWorkerSync.ts` | `src/state/game/provider/useWorkerSync.ts`<br>`src/state/stores/gameStore.ts` | 0 | if (!, warn(, playerHeyaId |
| `TICK_MULTIPLE_DAYS` | HAS_EXACT_DISPATCH | 2 | `src/state/game/provider/useFlowActions.ts` | `src/state/game/provider/useFlowActions.ts`<br>`src/state/stores/gameStore.ts` | 0 | if (!, warn(, playerHeyaId |
| `TREAT_INJURY` | HAS_EXACT_DISPATCH | 2 | `src/components/training/InjuryRecoveryPanel.tsx` | `src/components/training/InjuryRecoveryPanel.tsx` | 0 | playerHeyaId, if (! |
| `TRIGGER_SUCCESSION` | HAS_EXACT_DISPATCH | 1 | `src/components/dashboard/DashboardStatusSections.tsx` | `src/components/dashboard/DashboardStatusSections.tsx` | 0 | playerHeyaId |
| `UNBOOKMARK_ENTITY` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `UPDATE_BOOKMARK_NOTE` | HAS_EXACT_DISPATCH | 1 | `src/state/game/provider/useCommandActions.ts` | `src/state/game/provider/useCommandActions.ts` | 0 | playerHeyaId |
| `UPGRADE_YOUTH_ACADEMY` | HAS_EXACT_DISPATCH | 1 | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | `src/components/stable/StablePageTabs.tsx`<br>`src/pages/YouthAcademyPage.tsx` | 0 | playerHeyaId |
| `VOTE_COUNCIL_MOTION` | HAS_EXACT_DISPATCH | 1 | `src/components/governance/RikishiCouncilPanel.tsx` | `src/components/governance/RikishiCouncilPanel.tsx` | 0 | playerHeyaId |
| `WITHDRAW_RIKISHI` | HAS_EXACT_DISPATCH | 2 | `src/components/training/InjuryRecoveryPanel.tsx`<br>`src/hooks/useRosterData.ts` | `src/components/training/InjuryRecoveryPanel.tsx`<br>`src/hooks/useRosterData.ts` | 0 | playerHeyaId, if (! |
| `WITHDRAW_TRANSFER` | HAS_EXACT_DISPATCH | 2 | `src/hooks/useTransferMarket.ts` | `src/hooks/useTransferMarket.ts` | 0 | playerHeyaId, if (! |
| `WORLD_SYNCED` | HAS_INDIRECT_DISPATCH_CANDIDATE | 2 | — | `src/state/stores/gameStore.ts` | 0 | playerHeyaId, if (! |
