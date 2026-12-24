import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { BoutTags, TacticPrepPanel } from "@/components/basho/boutCardComponents";
import { HEAT_CONFIG } from "@/components/basho/boutCardTypes";
import { makeMatchRowData } from "@tests/helpers/utils/makeMatchRowData";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";

// Mock TooltipWrap to just render its children
vi.mock("@/components/ui/tooltip-wrap", () => ({
  TooltipWrap: ({ children }: { children?: React.ReactNode }) => <div data-testid="tooltip-wrap">{children}</div>,
}));

describe("BoutTags", () => {
  it("renders Kinboshi tag when match.result.isKinboshi is true", () => {
    const mockMatch = makeMatchRowData({
      h2h: { wins: 0, losses: 0 },
      result: {
        winner: "east",
        isKinboshi: true,
      },
    });

    render(<BoutTags match={mockMatch} heatConfig={HEAT_CONFIG} />);

    // Should show Kinboshi text
    expect(screen.queryByText("Kinboshi")).not.toBeNull();
  });

  it("does not render Kinboshi tag when match.result.isKinboshi is false", () => {
    const mockMatch = makeMatchRowData({
      h2h: { wins: 0, losses: 0 },
      result: {
        winner: "east",
        isKinboshi: false,
      },
    });

    render(<BoutTags match={mockMatch} heatConfig={HEAT_CONFIG} />);

    expect(screen.queryByText("Kinboshi")).toBeNull();
  });
});

describe("TacticPrepPanel", () => {
  const panelOverrides = () => ({
    east: makeUIRikishi({ id: "r1", shikona: "East Rikishi", style: "oshi" }),
    west: makeUIRikishi({ id: "r2", shikona: "West Rikishi", style: "yotsu" }),
    boutId: "bout-1",
    h2h: { wins: 0, losses: 0 },
  });

  it("renders the confirm control as a native <button> element", () => {
    render(
      <TacticPrepPanel match={makeMatchRowData(panelOverrides())} onConfirm={() => {}} />
    );
    const confirm = screen.getByRole("button", { name: /confirm & sim bout/i });
    // Interactive controls must be real buttons — a Badge with role="button"
    // is a span that only approximates keyboard/focus/activation behavior.
    expect(confirm.tagName).toBe("BUTTON");
  });

  it("clicking the confirm control fires onConfirm", () => {
    const onConfirm = vi.fn();
    render(<TacticPrepPanel match={makeMatchRowData(panelOverrides())} onConfirm={onConfirm} />);
    screen.getByRole("button", { name: /confirm & sim bout/i }).click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
