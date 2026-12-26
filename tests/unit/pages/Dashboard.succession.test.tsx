/**
 *
 * Focused integration test for the SuccessionModal render block in Dashboard.
 * Mocks all dashboard widgets, AppLayout, and companion modals to isolate the
 * succession dismissal behavior.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import type { GameState } from "@/state/game/gameTypes";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

let Dashboard: React.ComponentType;
beforeAll(async () => {
  const mod = await import("@/pages/Dashboard");
  Dashboard = mod.default;
});

// ── Mocks (hoisted by vitest) ──────────────────────────────

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-layout">{children}</div>
  ),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: () => <div data-testid="page-header" />,
  StatCard: () => <div data-testid="stat-card" />,
  ListCard: () => <div data-testid="list-card" />,
  ProgressRow: () => <div data-testid="progress-row" />,
}));

vi.mock("@/components/dashboard/index", () => ({
  FinancesWidget: () => <div data-testid="finances-widget" />,
  BashoWidget: () => <div data-testid="basho-widget" />,
  TrendsWidget: () => <div data-testid="trends-widget" />,
  CalendarWidget: () => <div data-testid="calendar-widget" />,
  StableWidget: () => <div data-testid="stable-widget" />,
  ScoutingWidget: () => <div data-testid="scouting-widget" />,
  TrainingWidget: () => <div data-testid="training-widget" />,
  RivalsWidget: () => <div data-testid="rivals-widget" />,
  RosterWidget: () => <div data-testid="roster-widget" />,
  BanzukeWidget: () => <div data-testid="banzuke-widget" />,
  GlobalCupWidget: () => <div data-testid="global-cup-widget" />,
  EventFeed: () => <div data-testid="event-feed" />,
  PromotionPipelineWidget: () => <div data-testid="promotion-widget" />,
  StableHealthWidget: () => <div data-testid="stable-health-widget" />,
  KenshoManagementWidget: () => <div data-testid="kensho-widget" />,
  SponsorRecruitmentWidget: () => <div data-testid="sponsor-widget" />,
  YushoRaceWidget: () => <div data-testid="yusho-widget" />,
  PreBashoAssessment: () => <div data-testid="pre-basho-widget" />,
  ActionQueueWidget: () => <div data-testid="action-queue-widget" />,
  AcademyWidget: () => <div data-testid="academy-widget" />,
  AdvisorPanel: () => <div data-testid="advisor-panel" />,
  ObjectivesWidget: () => <div data-testid="objectives-widget" />,
  AchievementsWidget: () => <div data-testid="achievements-widget" />,
  NewsWidget: () => <div data-testid="news-widget" />,
}));

vi.mock("@/components/training/ProgressionTracker", () => ({
  ProgressionTracker: () => <div data-testid="progression-tracker" />,
}));

vi.mock("@/components/onboarding/OnboardingTourDialog", () => ({
  OnboardingTourDialog: () => null,
}));

vi.mock("@/components/governance/CrisisModal", () => ({
  CrisisModal: () => null,
}));

vi.mock("@/components/ui/SkeletonCard", () => ({
  SkeletonCard: () => <div data-testid="skeleton" />,
}));

vi.mock("@/presenters/projections/promotionProjections", () => ({
  getOzekiRunCandidates: () => [],
  getYokozunaCandidates: () => [],
  getKadobanDrama: () => [],
}));

vi.mock("@/presenters/uiDigest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/presenters/uiDigest")>()),
  projectDashboardUIDigest: () => ({ stats: { sekitoriCount: 0 } }),
}));

vi.mock("@/presenters/projections/financeProjections", () => ({
  projectFinanceSummary: () => ({
    weeklyRevenue: 0,
    weeklyExpenses: 0,
    runwayMonths: 0,
    runwayBand: "secure",
  }),
}));

vi.mock("@/presenters/projections/trainingProjections", () => ({
  projectTrainingSummary: () => ({
    intensity: "medium",
    focus: "balanced",
    injuryRiskHighCount: 0,
    recovery: "rest",
    avgFatigue: 0,
    avgFatigueBand: "fresh",
    injuredCount: 0,
    rosterStatuses: [],
  }),
}));

vi.mock("@/presenters/projections/actionQueue", () => ({
  buildActionQueue: () => [],
}));

// SuccessionModal mock — captures props via a shared array we can assert against
type SuccessionModalProps = React.ComponentProps<typeof import("@/components/stable/SuccessionModal").SuccessionModal>;
const successionProps: SuccessionModalProps[] = [];
vi.mock("@/components/stable/SuccessionModal", () => ({
  SuccessionModal: (props: SuccessionModalProps) => {
    successionProps.push(props);
    return <div data-testid="succession-modal" />;
  },
}));

// sendCommand spy — set per-test
let sendCommandSpy: ReturnType<typeof vi.fn>;

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: <T,>(selector: (state: { sendCommand: typeof sendCommandSpy }) => T) => selector({ sendCommand: sendCommandSpy }),
}));

// ── Helpers ────────────────────────────────────────────────

function makeWorld(
  opts: {
    week?: number;
    readiness?: "stable" | "transitioning" | "mandatory";
  } = {}
): WorldState {
  const heyaId = "h1";
  const oyakataId = "o1";
  return createWorldFixture({
    year: 2024,
    week: opts.week ?? 10,
    cyclePhase: "interim",
    playerHeyaId: heyaId,
    heyas: new Map([[heyaId, createHeyaFixture(heyaId, { oyakataId, name: "Test Stable", rikishiIds: [] })]]),
    oyakata: new Map([
      [
        oyakataId,
        createOyakataFixture(oyakataId, {
          heyaId,
          name: "Old Oyakata",
          shikona: "Ex-Old",
          age: 65,
          archetype: "traditionalist",
          traits: { riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, starBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
          yearsInCharge: 10,
          successionReadiness: opts.readiness ?? "mandatory",
        }),
      ],
    ]),
    rikishi: new Map(),
    activeRikishiIds: new Set(),
  });
}

function mockUseGame(world: WorldState | null) {
  const gameState: Partial<GameState> = {
    world: world ?? null,
    phase: "interim",
    playerHeyaId: "h1",
    playerOyakataId: "o1",
    currentBoutIndex: 0,
    lastBoutResult: null,
    isAutoPlaying: false,
    boutTactics: {},
    digest: null,
  };
  vi.spyOn(GameContext, "useGame").mockReturnValue(
    mockGameContext({
      state: gameState,
      hasAutosave: () => false,
      loadFromAutosave: vi.fn(),
    })
  );
}

function getLastProps(): SuccessionModalProps {
  return successionProps[successionProps.length - 1];
}

// ── Tests ──────────────────────────────────────────────────

describe("Dashboard — succession modal render block", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    successionProps.length = 0;
    sendCommandSpy = vi.fn();
  });

  it("does not render SuccessionModal when readiness is 'stable'", () => {
    mockUseGame(makeWorld({ readiness: "stable" }));
    render(<Dashboard />);
    expect(successionProps).toHaveLength(0);
  });

  it("does not render SuccessionModal when readiness is 'transitioning'", () => {
    mockUseGame(makeWorld({ readiness: "transitioning" }));
    render(<Dashboard />);
    expect(successionProps).toHaveLength(0);
  });

  it("renders SuccessionModal when readiness is 'mandatory'", () => {
    mockUseGame(makeWorld({ readiness: "mandatory" }));
    render(<Dashboard />);
    expect(successionProps).toHaveLength(1);
    expect(getLastProps().isOpen).toBe(true);
  });

  it("clicking close sets dismissed for current week", () => {
    mockUseGame(makeWorld({ week: 10, readiness: "mandatory" }));
    const { rerender } = render(<Dashboard />);
    expect(successionProps).toHaveLength(1);

    // Call onClose — simulates dismissing the modal
    getLastProps().onClose();

    // Re-render — the modal should not appear because we're still on week 10
    rerender(<Dashboard />);
    expect(successionProps).toHaveLength(1);
  });

  it("modal reappears after week advances", () => {
    mockUseGame(makeWorld({ week: 10, readiness: "mandatory" }));
    const { rerender } = render(<Dashboard />);
    expect(successionProps).toHaveLength(1);

    // Dismiss
    getLastProps().onClose();

    // Advance week — new world with week 11
    mockUseGame(makeWorld({ week: 11, readiness: "mandatory" }));
    rerender(<Dashboard />);
    expect(successionProps).toHaveLength(2);
  });

  it("onSelect dispatches TRIGGER_SUCCESSION", () => {
    mockUseGame(makeWorld({ readiness: "mandatory" }));
    render(<Dashboard />);
    expect(successionProps).toHaveLength(1);

    getLastProps().onSelect("r1");
    expect(sendCommandSpy).toHaveBeenCalledWith({
      type: "TRIGGER_SUCCESSION",
      heyaId: "h1",
      successorId: "r1",
    });
  });
});
