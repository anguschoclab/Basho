import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { FinancesWidget } from "@/components/dashboard/FinancesWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

/**
 * Narrow Recharts prop-capture mock. The object of test is the widget's
 * declarative chart configuration — series data, dash/opacity treatment,
 * recorded-Now marker coordinates, tooltip copy — not Recharts' own SVG
 * layout engine, so capturing props beats fixed-dimension real rendering here.
 */
const rechartsCapture = vi.hoisted(() => {
  interface CapturedAreaProps {
    dataKey?: string;
    strokeDasharray?: string | number;
    fillOpacity?: number;
  }
  interface CapturedReferenceDotProps {
    x?: string;
    y?: number;
  }
  interface CaptureStore {
    areaChartData: unknown;
    areaProps: CapturedAreaProps[];
    referenceDots: CapturedReferenceDotProps[];
    tooltipContent: unknown;
    reset(): void;
  }
  const store: CaptureStore = {
    areaChartData: undefined,
    areaProps: [],
    referenceDots: [],
    tooltipContent: undefined,
    reset() {
      store.areaChartData = undefined;
      store.areaProps = [];
      store.referenceDots = [];
      store.tooltipContent = undefined;
    },
  };
  return store;
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children, data }: { children?: React.ReactNode; data?: unknown }) => {
    rechartsCapture.areaChartData = data;
    return <div data-testid="area-chart">{children}</div>;
  },
  Area: (props: { dataKey?: string; strokeDasharray?: string | number; fillOpacity?: number }) => {
    rechartsCapture.areaProps.push(props);
    return null;
  },
  ReferenceDot: (props: { x?: string; y?: number }) => {
    rechartsCapture.referenceDots.push(props);
    return null;
  },
  ReferenceLine: () => null,
  Tooltip: (props: { content?: unknown }) => {
    rechartsCapture.tooltipContent = props.content;
    return null;
  },
  XAxis: () => null,
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/hooks/usePlayerHeya", () => ({
  usePlayerHeya: vi.fn(),
}));

import { usePlayerHeya } from "@/hooks/usePlayerHeya";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { assertDefined } from "@tests/helpers/assertions";
import { makeMockWorld as baseMakeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

function makeWorld(): WorldState {
  return baseMakeMockWorld({ year: 2026, week: 5 });
}

function mockUseGame(world: WorldState | null) {
  // React hook seam: the widget only consumes state.world from GameContext.
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      { state: { world } },
      "widget test mocks only the state.world channel of GameContext"
    )
  );
}

function mockPlayerHeya(heya: Heya | null) {
  // React hook seam: the widget only consumes the heya channel.
  vi.mocked(usePlayerHeya).mockReturnValue(
    malformedInput<ReturnType<typeof usePlayerHeya>>(
      { heya },
      "widget test mocks only the heya channel of usePlayerHeya"
    )
  );
}

describe("FinancesWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    rechartsCapture.reset();
  });

  function renderWidget() {
    return render(
      <TooltipProvider>
        <FinancesWidget />
      </TooltipProvider>
    );
  }

  it("renders null when no heya", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(null);
    const { container } = renderWidget();
    expect(container.firstChild).toBeNull();
  });

  it("renders status and balance when heya exists", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(makeMockHeya("h1", { name: "TestHeya", funds: 500000, runwayBand: "comfortable" }));

    renderWidget();
    expect(screen.getByText("Comfortable")).toBeTruthy();
    expect(screen.getByText("¥500,000")).toBeTruthy();
  });

  it("shows risk indicator when financial risk present", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(makeMockHeya("h1", { name: "TestHeya", funds: 1000, runwayBand: "desperate", riskIndicators: { financial: true, governance: false, rivalry: false } }));

    renderWidget();
    expect(screen.getByText(/INSOLVENCY RISK/)).toBeTruthy();
  });
});

/**
 * V22-17 — visual separation of recorded balance vs forward projection.
 *
 * The chart renders one real balance point plus two model-projection points.
 * The honest contract: negative projections survive unclamped, the forward
 * series is dashed/desaturated, a marker anchors the recorded Now value, a
 * visible legend distinguishes the two meanings, and the tooltip says what
 * the projection actually is rather than the abbreviation "(proj.)".
 */
describe("FinancesWidget — V22-17 visual separation contract", () => {
  function renderNegativeProjectionWidget() {
    const heya = makeMockHeya("h1", {
      name: "TestHeya",
      funds: 100000,
      runwayBand: "critical",
      rikishiIds: [],
      staffIds: [],
      koenkaiBand: "none",
      facilities: { training: 100, recovery: 100, nutrition: 100 },
    });
    const world = baseMakeMockWorld({
      year: 2026,
      week: 5,
      playerHeyaId: "h1",
      heyas: new Map([["h1", heya]]),
    });
    mockUseGame(world);
    mockPlayerHeya(heya);
    render(
      <TooltipProvider>
        <FinancesWidget />
      </TooltipProvider>
    );
    return heya;
  }

  it("chart data preserves negative forward projections instead of zero-clamping them", () => {
    renderNegativeProjectionWidget();
    const data = rechartsCapture.areaChartData as Array<{ name: string; value: number }>;
    expect(Array.isArray(data)).toBe(true);
    expect(data.map((p) => p.name)).toEqual(["Now", "W+1", "W+2"]);
    expect(data[0].value).toBe(100000);
    // Controlled constants: net -168_750/wk → W+1 -68_750, W+2 -237_500.
    expect(data[1].value).toBe(-68750);
    expect(data[2].value).toBe(-237500);
  });

  it("forward series is dashed and desaturated relative to the actual treatment", () => {
    renderNegativeProjectionWidget();
    expect(rechartsCapture.areaProps.length).toBeGreaterThan(0);
    const forward = assertDefined(
      rechartsCapture.areaProps.find((p) => p.dataKey === "value"),
      "forward Area props"
    );
    const dash = String(forward.strokeDasharray ?? "0");
    expect(dash).not.toBe("0");
    expect(dash).not.toBe("");
    expect(forward.fillOpacity ?? 1).toBeLessThan(1);
  });

  it("anchors the recorded current balance with a ReferenceDot at Now", () => {
    const heya = renderNegativeProjectionWidget();
    const dot = assertDefined(
      rechartsCapture.referenceDots.find((d) => d.x === "Now"),
      "ReferenceDot at Now"
    );
    expect(dot.y).toBe(heya.funds);
  });

  it("visible legend distinguishes the recorded balance from the weekly-model projection", () => {
    renderNegativeProjectionWidget();
    expect(screen.getByText(/recorded now/i)).toBeTruthy();
    expect(screen.getByText(/projected weekly model/i)).toBeTruthy();
  });

  it("tooltip uses explicit projection language, not only the abbreviation", () => {
    renderNegativeProjectionWidget();
    const content = rechartsCapture.tooltipContent;
    expect(React.isValidElement(content)).toBe(true);
    const node = React.cloneElement(
      content as React.ReactElement<{
        active?: boolean;
        payload?: Array<{ value: number; payload: Record<string, unknown> }>;
        label?: string;
      }>,
      {
        active: true,
        payload: [{ value: -68750, payload: { projected: true, name: "W+1", value: -68750 } }],
        label: "W+1",
      },
    );
    const { container } = render(<>{node}</>);
    expect(container.textContent ?? "").toMatch(/\b(projected|projection)\b/i);
    expect(container.textContent ?? "").not.toBe("(proj.)");
  });
});
