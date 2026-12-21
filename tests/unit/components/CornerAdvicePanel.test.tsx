import { vi, describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CornerAdvicePanel } from "@/components/basho/CornerAdvicePanel";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("CornerAdvicePanel", () => {
  it("renders nothing when there is no advice", () => {
    const { container } = render(<CornerAdvicePanel advice={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders corner advice for a player bout", () => {
    const advice = {
      playerRikishi: { id: "r1", shikona: "Takakeisho", name: "Takakeisho" },
      opponent: { id: "r2", shikona: "Terunofuji", name: "Terunofuji" },
      advice: [
        {
          id: "a1",
          title: "Suggested tactic: PUSH",
          detail: "Opponent trends yotsu; PUSH counters it.",
          priority: "high" as const,
          relatedEntityId: "r2",
          suggestedAction: "PUSH",
        },
      ],
    };
    const { container } = render(<CornerAdvicePanel advice={advice} />);
    expect(screen.queryByText("Corner Advice")).not.toBeNull();
    expect(screen.queryByText("Takakeisho")).not.toBeNull();
    expect(screen.queryByText("Terunofuji")).not.toBeNull();
    expect(container.querySelectorAll("[data-avatar]").length).toBe(2);
    expect(screen.queryByText("Suggested tactic: PUSH")).not.toBeNull();
    expect(screen.queryByText("high")).not.toBeNull();
  });
});
