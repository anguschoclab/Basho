import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useGame } from "@/state/game/useGame";
import StablePage from "@/pages/StablePage";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";

vi.mock("@/state/game/useGame");

vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ id: "ghost-heya" }),
  useNavigate: () => vi.fn(),
}));

vi.mock("@/hooks/useRequireWorld", () => ({
  useRequireWorld: () => true,
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title: string }) => React.createElement("div", null, title),
}));

const world = makeMockWorld({ playerHeyaId: "h-player" });

describe("StablePage", () => {
  it("renders 'Stable not found' for a stale heya id instead of a blank page", () => {
    vi.mocked(useGame).mockReturnValue(
      mockGameContext({
        state: { world, playerHeyaId: "h-player" },
        buildInfrastructure: vi.fn(),
        repairInfrastructure: vi.fn(),
      })
    );

    const { container } = render(React.createElement(StablePage));
    expect(container.textContent).toContain("Stable not found");
    expect(container.textContent).toContain("isn't part of the current world");
    expect(container.textContent).toContain("Return to Dashboard");
  });
});
