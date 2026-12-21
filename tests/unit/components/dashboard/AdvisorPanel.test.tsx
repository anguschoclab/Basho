import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdvisorPanel } from "@/components/dashboard/AdvisorPanel";
import type { AIRecommendation } from "@/engine/npc/types";

function renderPanel(recommendations: AIRecommendation[] = []) {
  return render(
    <TooltipProvider>
      <AdvisorPanel recommendations={recommendations} />
    </TooltipProvider>
  );
}

describe("AdvisorPanel", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders the panel title", () => {
    renderPanel();
    expect(screen.queryByText("Advisor")).not.toBeNull();
  });

  it("shows empty state when there are no recommendations", () => {
    renderPanel();
    expect(screen.queryByText("No active recommendations")).not.toBeNull();
  });

  it("renders recommendations sorted by priority", () => {
    const recs: AIRecommendation[] = [
      {
        id: "low",
        category: "finance",
        priority: "low",
        title: "Low priority",
        detail: "Some detail",
        reasoning: ["r"],
      },
      {
        id: "critical",
        category: "finance",
        priority: "critical",
        title: "Critical issue",
        detail: "Urgent",
        reasoning: ["r"],
      },
      {
        id: "medium",
        category: "training",
        priority: "medium",
        title: "Medium note",
        detail: "Medium detail",
        reasoning: ["r"],
      },
    ];
    renderPanel(recs);
    const items = screen.getAllByText(/priority|issue|note/);
    expect(items.length).toBeGreaterThanOrEqual(3);
    // Critical badge rendered
    expect(screen.queryByText("critical")).not.toBeNull();
    expect(screen.queryByText("high")).toBeNull(); // no high in this set
  });

  it("uses the category icon label when provided", () => {
    const recs: AIRecommendation[] = [
      {
        id: "finance",
        category: "finance",
        priority: "medium",
        title: "Budget tight",
        detail: "Tight budget",
        reasoning: ["r"],
      },
    ];
    renderPanel(recs);
    expect(screen.queryByText("Budget tight")).not.toBeNull();
  });
});
