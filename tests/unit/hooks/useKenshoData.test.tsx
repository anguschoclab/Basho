import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useKenshoData } from "@/hooks/useKenshoData";
import * as GameContext from "@/state/game/useGame";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, mockBoutResult } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";

vi.mock("@/state/game/useGame");

function makeWorld(rikishiList: Rikishi[], heya?: Heya): WorldState {
  const rikishi = new Map<string, Rikishi>();
  for (const r of rikishiList) rikishi.set(r.id, r);
  return createWorldFixture({
    rikishi,
    activeRikishiIds: new Set(rikishiList.map((r) => r.id)),
    heyas: new Map([["h1", heya ?? createHeyaFixture("h1", { rikishiIds: ["r1", "r2"] })]]),
    playerHeyaId: "h1",
  });
}

function mockUseGame(world: WorldState | null) {
  // React hook seam: useGame returns the full GameContext, but the hook under
  // test only reads state.world — the partial mock is a documented boundary escape.
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      { state: { world } },
      "hook test mocks only the state.world channel of GameContext"
    )
  );
}

describe("useKenshoData", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns null heyaId and heya when world is null", () => {
    mockUseGame(null);
    const { result } = renderHook(() => useKenshoData());
    expect(result.current.heyaId).toBeUndefined();
    expect(result.current.heya).toBeUndefined();
  });

  it("populates playerRikishi from heya.rikishiIds", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { heyaId: "h1" });
    mockUseGame(makeWorld([r1, r2]));
    const { result } = renderHook(() => useKenshoData());
    expect(result.current.playerRikishi).toHaveLength(2);
    expect(result.current.playerRikishi[0].id).toBe("r1");
  });

  it("computes totalKenshoEarnings as sum of careerKenshoWon * 70000", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      economics: { careerKenshoWon: 3 },
    });
    const r2 = createRikishiFixture("r2", {
      heyaId: "h1",
      economics: { careerKenshoWon: 2 },
    });
    mockUseGame(makeWorld([r1, r2]));
    const { result } = renderHook(() => useKenshoData());
    expect(result.current.totalKenshoEarnings).toBe(5 * 70000);
  });

  it("computes projectedKensho by rank tier", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", rank: "yokozuna" });
    const r2 = createRikishiFixture("r2", { heyaId: "h1", rank: "sekiwake" });
    const r3 = createRikishiFixture("r3", { heyaId: "h1", rank: "maegashira" });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1", "r2", "r3"] });
    mockUseGame(makeWorld([r1, r2, r3], heya));
    const { result } = renderHook(() => useKenshoData());
    // yokozuna=15, sekiwake=10, maegashira=5 → 30 * 70000
    expect(result.current.projectedKensho).toBe(30 * 70000);
  });

  it("returns empty recentBoutsWithKensho when no current basho matches", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    mockUseGame(makeWorld([r1]));
    const { result } = renderHook(() => useKenshoData());
    expect(result.current.recentBoutsWithKensho).toEqual([]);
  });

  it("recentBoutsWithKensho includes only roster rikishi with kensho envelopes", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { heyaId: "h1" });
    const r3 = createRikishiFixture("r3", { heyaId: "h-other" });
    const world = makeWorld([r1, r2, r3]);
    world.competition.basho = createBashoFixture({
      matches: [
        {
          boutId: "b1",
          day: 1,
          eastRikishiId: "r1",
          westRikishiId: "r3",
          result: mockBoutResult({ boutId: "b1", winnerRikishiId: "r1", kenshoEnvelopes: 3 }),
        },
        {
          boutId: "b2",
          day: 1,
          eastRikishiId: "r3",
          westRikishiId: "r4",
          result: mockBoutResult({ boutId: "b2", winnerRikishiId: "r3", kenshoEnvelopes: 5 }),
        },
      ],
    });
    mockUseGame(world);
    const { result } = renderHook(() => useKenshoData());
    expect(result.current.recentBoutsWithKensho.map((b) => b.rikishiId)).toEqual(["r1"]);
  });
});
