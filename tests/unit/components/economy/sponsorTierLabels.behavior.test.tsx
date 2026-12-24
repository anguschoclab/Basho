/**
 * sponsorTierLabels.behavior.test.tsx
 *
 * V22-20 — presentation-level tier-label and contract-honesty behavior.
 *
 * The static sweep proves consumption; these tests prove what the player
 * actually sees: canonical labels in benefactor cards and chart tooltips,
 * no static data-independent market-status chrome, and truthful open-ended
 * contract copy instead of a fabricated zero-week figure.
 *
 * Rows here are presentation-only digest rows, not engine entities, so plain
 * typed objects are appropriate — no entity factories needed.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import {
  SponsorCard,
  SponsorAppealCta,
  type SponsorData,
} from "@/components/economy/SponsorshipHubSections";
import { SponsorSatisfactionChart } from "@/components/economy/SponsorSatisfactionChart";
import type { SponsorTier } from "@/engine/types/sponsors";

/**
 * Capture the chart tooltip content renderer through a narrow Recharts mock.
 *
 * Recharts accepts `content` as an element, a component type, or a render
 * function — the seam is typed as exactly that union and narrowed with a
 * type guard, so no assertion is needed anywhere in the capture or
 * invocation path.
 */
interface TooltipPayloadEntry {
  payload: {
    name: string;
    tier: SponsorTier;
    satisfaction: number;
  };
}

interface CapturedTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}

type CapturedTooltipContent =
  | React.ReactElement<CapturedTooltipProps>
  | ((props: CapturedTooltipProps) => React.ReactNode);

function isCapturedTooltipContent(value: unknown): value is CapturedTooltipContent {
  return React.isValidElement(value) || typeof value === "function";
}

interface ChartCaptureStore {
  tooltipContent: CapturedTooltipContent | undefined;
  reset(): void;
}

const chartCapture = vi.hoisted((): ChartCaptureStore => {
  const store: ChartCaptureStore = {
    tooltipContent: undefined,
    reset() {
      store.tooltipContent = undefined;
    },
  };
  return store;
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  ReferenceLine: () => null,
  Tooltip: (props: Record<string, unknown>) => {
    const content = props.content;
    if (content === undefined || isCapturedTooltipContent(content)) {
      chartCapture.tooltipContent = content;
    } else {
      throw new Error("unexpected tooltip content shape");
    }
    return null;
  },
}));

function digestRow(overrides: Partial<SponsorData> = {}): SponsorData {
  return {
    sponsorId: "s1",
    sponsorName: "Test Shōten",
    name: "Test Shōten",
    relId: "rel_s1",
    tier: "T2",
    power: 3,
    monthlyIncome: 750_000,
    weeksRemaining: 12,
    isExpiringSoon: false,
    loyalty: 60,
    since: 4,
    category: "local_business",
    role: "koenkai_member",
    satisfaction: 60,
    ...overrides,
  };
}

describe("SponsorCard — canonical tier labels and truthful contract copy", () => {
  afterEach(() => {
    cleanup();
    chartCapture.reset();
  });

  it("renders canonical Notable for T2, never the raw code or contradictory legacy label", () => {
    render(<SponsorCard sponsor={digestRow({ tier: "T2" })} />);
    expect(screen.getByText("Notable")).toBeTruthy();
    expect(screen.queryByText("Established")).toBeNull();
    // The raw tier code must not appear as the tier badge text.
    expect(screen.queryByText("T2")).toBeNull();
  });

  it("renders canonical Major for T4, never National", () => {
    render(<SponsorCard sponsor={digestRow({ tier: "T4" })} />);
    expect(screen.getByText("Major")).toBeTruthy();
    expect(screen.queryByText("National")).toBeNull();
    expect(screen.queryByText("T4")).toBeNull();
  });

  it("renders the benefactor name from the digest row", () => {
    render(<SponsorCard sponsor={digestRow({ sponsorName: "Kanto Ryōkan Kumiai" })} />);
    expect(screen.getByText("Kanto Ryōkan Kumiai")).toBeTruthy();
  });

  it("open-ended rows render truthful copy rather than a fabricated zero-week figure", () => {
    render(<SponsorCard sponsor={digestRow({ weeksRemaining: null })} />);
    expect(screen.getByText(/open-ended/i)).toBeTruthy();
    // A zero numeral must not be presented as the remaining-weeks figure.
    expect(screen.queryByText(/^0$/)).toBeNull();
  });

  it("finite rows still render their real remaining week count", () => {
    render(<SponsorCard sponsor={digestRow({ weeksRemaining: 12 })} />);
    expect(screen.getByText("12")).toBeTruthy();
  });
});

describe("SponsorAppealCta — no data-independent market chrome", () => {
  afterEach(() => {
    cleanup();
  });

  it("does not render the static PRIME VISIBILITY badge", () => {
    render(<SponsorAppealCta />);
    expect(screen.queryByText("PRIME VISIBILITY")).toBeNull();
  });
});

describe("SponsorSatisfactionChart — canonical tier labels in tooltip", () => {
  afterEach(() => {
    cleanup();
    chartCapture.reset();
  });

  it("tooltip renders canonical tier labels rather than raw codes", () => {
    render(
      <SponsorSatisfactionChart
        sponsors={[
          { id: "s1", name: "Alpha", satisfaction: 80, tier: "T2", active: true },
          { id: "s2", name: "Beta", satisfaction: 40, tier: "T4", active: true },
        ]}
      />
    );
    const content = chartCapture.tooltipContent;
    // Recharts accepts content as an element, a component type, or a render
    // function — invoke whichever shape the component declared. typeof-first
    // narrowing, then truthiness: no assertions needed.
    const tooltipProps: CapturedTooltipProps = {
      active: true,
      payload: [{ payload: { name: "Alpha", tier: "T2", satisfaction: 80 } }],
    };
    if (typeof content === "function") {
      render(<>{content(tooltipProps)}</>);
    } else if (content) {
      render(React.cloneElement(content, tooltipProps));
    } else {
      throw new Error("unexpected tooltip content shape");
    }
    expect(screen.getByText(/Notable/)).toBeTruthy();
    expect(screen.queryByText(/Tier:\s*T2/)).toBeNull();
  });
});
