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
});
