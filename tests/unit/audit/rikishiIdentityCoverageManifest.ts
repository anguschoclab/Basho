export type RikishiIdentityClassification =
  | "target"
  | "verify-only-exact-row"
  | "exempt-prospect"
  | "exempt-non-rikishi"
  | "exempt-prose"
  | "exempt-select-control"
  | "exempt-page-shell";

export type RikishiIdentityCoverage =
  | "dom"
  | "shared+static-wiring"
  | "wiring-only"
  | "exact-row";

export interface RikishiIdentityManifestEntry {
  classification: RikishiIdentityClassification;
  coverage: RikishiIdentityCoverage;
  /** Set false when SumoAvatar in the file is non-rikishi chrome and only names/conditional owners are linked. */
  requiresAvatarLink?: boolean;
  note?: string;
}

const target = (
  coverage: RikishiIdentityCoverage = "shared+static-wiring",
  extra: Partial<RikishiIdentityManifestEntry> = {}
): RikishiIdentityManifestEntry => ({ classification: "target", coverage, ...extra });

const exempt = (
  classification: Exclude<RikishiIdentityClassification, "target" | "verify-only-exact-row">,
  note: string
): RikishiIdentityManifestEntry => ({ classification, coverage: "exact-row", note });

const exactRow = (note: string): RikishiIdentityManifestEntry => ({
  classification: "verify-only-exact-row",
  coverage: "exact-row",
  note,
});

export const RIKISHI_IDENTITY_COVERAGE_MANIFEST: Record<string, RikishiIdentityManifestEntry> = {
  // Shared mechanism
  "src/components/shared/ClickableName.tsx": target("dom", { requiresAvatarLink: false }),
  "src/components/shared/RikishiEntityLink.tsx": target("dom", { requiresAvatarLink: false }),

  // Dashboard
  "src/components/layout/page-shell/ProgressRow.tsx": target("dom", { requiresAvatarLink: false }),
  "src/components/dashboard/DashboardColumns.tsx": target("dom"),
  "src/components/dashboard/BashoWidget.tsx": target(),
  "src/components/dashboard/BanzukeWidget.tsx": target(),
  "src/components/dashboard/RosterWidget.tsx": target("dom"),
  "src/components/dashboard/KenshoManagementWidget.tsx": target(),
  "src/components/dashboard/PreBashoAssessment.tsx": target(),
  "src/components/dashboard/PromotionPipelineSections.tsx": target(),
  "src/components/dashboard/GlobalCupWidget.tsx": target(),
  "src/components/dashboard/YushoRaceWidget.tsx": exactRow("whole tile already navigates to the exact rikishi profile"),
  "src/components/dashboard/AcademyWidget.tsx": exempt("exempt-prospect", "academy prospects are not rikishi records"),

  // Banzuke, basho, replay, onboarding
  "src/components/banzuke/RikishiCell.tsx": target(),
  "src/components/banzuke/BanzukeRevealSections.tsx": target(),
  "src/components/banzuke/YokozunaTrajectory.tsx": target(),
  "src/pages/BanzukePage.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/basho/BashoPageSections.tsx": target(),
  "src/components/basho/BashoStandingsEvolution.tsx": target(),
  "src/components/basho/BoutCard.tsx": target("dom"),
  "src/components/basho/boutCardComponents.tsx": target("dom"),
  "src/components/basho/BoutPreMatchOverlay.tsx": target(),
  "src/components/basho/BoutResultDisplaySections.tsx": target(),
  "src/components/basho/BoutNarrativeModalSections.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/basho/CornerAdvicePanel.tsx": target(),
  "src/components/basho/NakabiHighlightCard.tsx": target(),
  "src/components/basho/PlayoffBracket.tsx": target(),
  "src/components/basho/ScheduleSections.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/basho/UpcomingTorikumiCard.tsx": target(),
  "src/components/basho/boutReplay/ReplayChrome.tsx": target("dom"),
  "src/components/onboarding/ExhibitionBoutSections.tsx": target(),

  // Stable, training, scouting, comparison, rivalry
  "src/components/stable/StableStatsTable.tsx": target(),
  "src/components/stable/WelfarePanelSections.tsx": target(),
  "src/components/stable/KeshoMawashiGallery.tsx": target(),
  "src/components/stable/GlobalStrategicHubSections.tsx": target(),
  "src/components/stable/SuccessionModal.tsx": target("dom"),
  "src/components/training/InjuryRiskHeatmap.tsx": target(),
  "src/components/training/InjuryRecoveryPanelSections.tsx": target(),
  "src/components/training/IndividualFocusSlots.tsx": target(),
  "src/components/training/WeeklyDrillPlannerSections.tsx": target(),
  "src/components/training/ProgressionTracker.tsx": target(),
  "src/components/training/WeightJourneyCard.tsx": target("dom"),
  "src/components/training/WeightJourneysSection.tsx": target("wiring-only", { requiresAvatarLink: false }),
  "src/components/training/TsukebitoPanel.tsx": target("dom"),
  "src/components/training/SparringPanel.tsx": target("dom"),
  "src/components/training/MentorAssignmentPanel.tsx": target("dom"),
  "src/components/training/DegeikoPanel.tsx": exempt("exempt-select-control", "participant picker chips are toggle controls — the shikona is the control label and entire hit target; nested links swallow the toggle and navigate away mid-selection (workstream e2e regression)"),
  "src/components/scouting/perceptionComponents.tsx": target(),
  "src/components/scouting/CompareModePanelSections.tsx": target("dom"),
  "src/pages/RikishiComparePage.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/rivalries/RivalryCard.tsx": target(),

  // History, ceremony, recap, media, governance, economy
  "src/pages/HistoryDashboard.tsx": target("dom"),
  "src/components/almanac/AlmanacTabs.tsx": target("dom"),
  "src/components/history/BashoHistoryCard.tsx": target(),
  "src/components/history/LineageTree.tsx": target(),
  "src/components/hof/InducteeCards.tsx": target("dom"),
  "src/components/ceremony/HoFTimeline.tsx": target(),
  "src/components/ceremony/HoFInductionCeremony.tsx": target(),
  "src/components/ceremony/IntaiCeremony.tsx": target(),
  "src/components/ceremony/YokozunaDeliberation.tsx": target(),
  "src/components/hof/HofPageSections.tsx": exempt("exempt-non-rikishi", "synthetic dynasty ancestor portraits are not resolvable rikishi records"),
  "src/components/recap/RecapSections.tsx": target(),
  "src/components/recap/TournamentCeremonySections.tsx": target(),
  "src/components/media/MediaPageSections.tsx": target(),
  "src/components/governance/GovernanceOverviewTab.tsx": target(),
  "src/components/governance/RikishiCouncilPanel.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/pages/TrendsPage.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/economy/GlobalCupParticipant.tsx": target(),
  "src/components/economy/GlobalCupSections.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/economy/GlobalCupBracket.tsx": target(),
  "src/components/economy/SponsorDrawCard.tsx": target("dom"),
  "src/components/myoseki/MyosekiMarketSections.tsx": target("dom", { requiresAvatarLink: false }),
  "src/components/transfers/TransferMarketSections.tsx": target("dom", { requiresAvatarLink: false }),

  // Rikishi/profile/reusable cards and pre-game dossiers
  "src/components/rikishi/RikishiLineage.tsx": target(),
  "src/components/rikishi/RikishiProfileHeader.tsx": target(),
  "src/components/rikishi/RikishiProfileHeaderSections.tsx": target(),
  "src/components/rikishi/RetiredRikishiProfile.tsx": target(),
  "src/components/rikishi/RikishiCardSections.tsx": target("dom"),
  "src/components/kesho/KeshoEditorSections.tsx": target(),
  "src/components/rikishi/RikishiProfileTab.tsx": target("shared+static-wiring", { requiresAvatarLink: false }),
  "src/components/menu/HeyaPreviewSections.tsx": target("dom"),
  "src/components/menu/RikishiDetailDialogSections.tsx": target("dom"),

  // Verify-only exact-row surfaces
  "src/components/layout/GlobalEntitySearchSections.tsx": exactRow("the rikishi option itself navigates to the exact profile"),
  "src/components/rikishi/RosterListSections.tsx": exactRow("the whole roster card navigates to the exact profile"),
  "src/components/stable/StablePageTabs.tsx": exactRow("the whole stable roster card navigates to the exact profile"),
  "src/components/scouting/MyStableTab.tsx": exactRow("the whole scouting card navigates to the exact profile"),
  "src/components/scouting/OpponentScoutingSections.tsx": exactRow("the whole opponent card navigates to the exact profile"),
  "src/pages/OyakataProfilePage.tsx": exactRow("mentor/mentee names already use RikishiName; oyakata portrait is excluded"),

  // Explicit exclusions
  "src/components/recruitment/RecruitSigningDialog.tsx": exempt("exempt-prospect", "candidate/prospect identity"),
  "src/components/recruitment/YouthAcademyPanelSections.tsx": exempt("exempt-prospect", "academy/prospect identity"),
  "src/components/academy/AcademyIntakeCard.tsx": exempt("exempt-prospect", "academy/prospect identity"),
  "src/components/scouting/RecruitingTabSections.tsx": exempt("exempt-prospect", "candidate/prospect identity"),
  "src/components/scouting/OpponentScoutingTab.tsx": exempt("exempt-page-shell", "wrapper/page shell only"),
  "src/components/wizard/StableStepSections.tsx": exempt("exempt-non-rikishi", "oyakata/stable-selection imagery"),
  "src/components/media/PressConference.tsx": exempt("exempt-non-rikishi", "synthetic reporter/staff avatars"),
  "src/components/rikishi/RikishiCarePanelSections.tsx": exempt("exempt-prose", "copy/prose rather than structured identity rows"),
  "src/pages/HallOfFamePage.tsx": exempt("exempt-page-shell", "page shell delegates identity rendering"),
  "src/pages/RikishiPage.tsx": exempt("exempt-page-shell", "route shell delegates identity rendering"),
  "src/pages/GlobalCupPage.tsx": exempt("exempt-page-shell", "page shell delegates identity rendering"),
  "src/pages/BookmarksPage.tsx": exempt("exempt-page-shell", "page shell delegates bookmark cards"),
};
