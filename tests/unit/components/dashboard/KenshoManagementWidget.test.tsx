import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { KenshoManagementWidget } from "@/components/dashboard/KenshoManagementWidget";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockHeya } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");
import { MockFactory } from "@tests/helpers/utils/MockFactory";

function makeWorld(rikishiList: Rikishi[] = []): WorldState {
  const rikishi = new Map<string, Rikishi>();
  for (const r of rikishiList) rikishi.set(r.id, r);
  return MockFactory.createWorld({
    rikishi,
    activeRikishiIds: new Set(rikishiList.map((r) => r.id)),
    heyas: new Map([
      ["h1", makeMockHeya("h1", { name: "TestHeya", rikishiIds: rikishiList.map((r) => r.id) })],
    ]),
    playerHeyaId: "h1",
  });
}

function mockUseGame(world: WorldState | null) {
  // React hook seam: the widget only consumes the state channel of GameContext.
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      { state: { world: world } },
      "widget test mocks only the state channel of GameContext"
    )
  );
}

describe("KenshoManagementWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders null when no heyaId", () => {
    mockUseGame(MockFactory.createWorld());
    const { container } = render(<KenshoManagementWidget />);
    expect(container.firstChild).toBeNull();
  });

  it("renders summary stats with rikishi", () => {
    const r = mockRikishi("r1", { shikona: "Wrestler-r1", economics: { careerKenshoWon: 3 } });
    mockUseGame(makeWorld([r]));
    render(<KenshoManagementWidget />);
    expect(screen.getByText("Total Earnings")).toBeTruthy();
    expect(screen.getByText("Projected (Basho)")).toBeTruthy();
  });

  it("shows no kensho awards in empty state", () => {
    const r = mockRikishi("r1", { shikona: "Wrestler-r1", economics: { careerKenshoWon: 0 } });
    mockUseGame(makeWorld([r]));
    render(<KenshoManagementWidget />);
    expect(screen.getByText(/No kensho awards/)).toBeTruthy();
  });

  it("renders rikishi breakdown", () => {
    const r = mockRikishi("r1", { shikona: "Wrestler-r1", economics: { careerKenshoWon: 1 } });
    mockUseGame(makeWorld([r]));
    render(<KenshoManagementWidget />);
    expect(screen.getByText("Rikishi Breakdown")).toBeTruthy();
    expect(screen.getByText("Wrestler-r1")).toBeTruthy();
  });
});
