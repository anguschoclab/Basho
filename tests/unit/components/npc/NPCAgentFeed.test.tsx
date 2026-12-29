import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { NPCAgentFeed } from "@/components/npc/NPCAgentFeed";
import type { NPCAgentProjection } from "@/presenters/projections/npcAgentProjections";

function makeProjection(decisions: NPCAgentProjection["decisions"] = []): NPCAgentProjection {
  return {
    decisions,
    hasRecentActivity: decisions.length > 0,
    decisionsByHeya: {},
  };
}

describe("NPCAgentFeed", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders empty state when no activity", () => {
    const { container } = render(<NPCAgentFeed projection={makeProjection()} />);
    expect(container.textContent).toContain("No recent rival activity.");
    expect(screen.queryByTestId("npc-agent-feed")).toBeNull();
  });

  it("renders feed when decisions exist", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Dewanoumi",
        category: "recruitment",
        decision: "Scout Mongolian prospect",
        reasoning: "High potential",
        week: 5,
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    const feed = screen.getByTestId("npc-agent-feed");
    expect(feed.textContent).toContain("Dewanoumi");
    expect(feed.textContent).toContain("Scout Mongolian prospect");
  });

  it("shows category badge", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Test",
        category: "training",
        decision: "Increase intensity",
        reasoning: "",
        week: 3,
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    expect(screen.getByTestId("npc-agent-feed").textContent).toContain("Training");
  });

  it("shows reasoning when available", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Test",
        category: "strategy",
        decision: "Poach rival",
        reasoning: "Rival stable has weak retention",
        week: 7,
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    expect(screen.getByTestId("npc-agent-feed").textContent).toContain("Rival stable has weak retention");
  });

  it("shows week number", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Test",
        category: "general",
        decision: "Do something",
        reasoning: "",
        week: 12,
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    expect(screen.getByTestId("npc-agent-feed").textContent).toContain("Wk 12");
  });

  it("renders the four-question explanation when the row carries one", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Dewanoumi",
        category: "sponsorship",
        decision: "Recruited sponsor Kesho-Mawashi Corp",
        reasoning: "",
        week: 5,
        explanation: {
          perceived: "finances critical and declining",
          attempted: "Recruited sponsor Kesho-Mawashi Corp",
          constraint: "the reserve floor held discretionary spending back",
          outcomeSince: "too early to tell what it has changed",
          visibilityTier: 1 as const,
        },
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    const feed = screen.getByTestId("npc-agent-feed");
    expect(feed.textContent).toContain("finances critical and declining");
    expect(feed.textContent).toContain("the reserve floor held discretionary spending back");
    expect(feed.textContent).toContain("too early to tell");
  });

  it("renders insider rationale only when the explanation carries it", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Dewanoumi",
        category: "sponsorship",
        decision: "Recruited sponsor",
        reasoning: "",
        week: 5,
        explanation: {
          perceived: "finances tight",
          attempted: "Recruited sponsor",
          outcomeSince: "too early to tell what it has changed",
          visibilityTier: 2 as const,
          rationale: "they say the pressure is eating at him",
        },
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    const feed = screen.getByTestId("npc-agent-feed");
    expect(feed.textContent).toContain("Insider word");
    expect(feed.textContent).toContain("they say the pressure is eating at him");
  });

  it("aggregate marker rows render without an explanation block", () => {
    const decisions = [
      {
        heyaId: "h1",
        heyaName: "Dewanoumi",
        category: "routine_aggregate",
        decision: "Further routine adjustments ticked over (2)",
        reasoning: "",
        week: 5,
        aggregated: true,
        aggregatedCount: 2,
      },
    ];
    render(<NPCAgentFeed projection={makeProjection(decisions)} />);
    const feed = screen.getByTestId("npc-agent-feed");
    expect(feed.textContent).toContain("Further routine adjustments ticked over (2)");
    expect(feed.textContent).toContain("Routine");
    expect(feed.textContent).not.toContain("Read of the house");
  });

});
