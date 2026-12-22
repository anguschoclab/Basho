import { describe, it, expect } from "vitest";
import { concludeBashoCompetition } from "@/engine/lifecycle/CompetitionService";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { MediaState } from "@/engine/types/media";
import type { HistoryIndex, RikishiHistoryEntry } from "@/engine/history/historyIndex";

describe("Yokozuna Promotion Logic", () => {
  const mockRikishiId = "ozeki-1";

  const yushoEntry = (
    bashoKey: `${number}-${1 | 2 | 3 | 4 | 5 | 6}`,
    year: number,
    bashoNumber: 1 | 2 | 3 | 4 | 5 | 6,
    yusho = true
  ): RikishiHistoryEntry => ({
    bashoKey,
    year,
    bashoNumber,
    rikishiId: mockRikishiId,
    yusho,
    junYusho: false,
  });

  const createMockWorld = (yushosInPast: number, heat: number): WorldState => {
    const entries = Array.from({ length: yushosInPast }).map((_, i) =>
      yushoEntry(`2025-${i + 1}` as `${number}-${1 | 2 | 3 | 4 | 5 | 6}`, 2025, (i + 1) as 1 | 2 | 3 | 4 | 5 | 6)
    );
    const historyIndex: HistoryIndex = {
      version: "1.0.0",
      bashoKeys: [],
      basho: {},
      banzukeByBasho: {},
      rikishi: { [mockRikishiId]: entries },
      lastSeenBashoForRikishi: {},
    };

    const mediaState: MediaState = {
      version: "1.0.0",
      headlines: [],
      mediaHeat: { [mockRikishiId]: heat },
      heyaPressure: {},
      bashoStreaks: {},
      streakHeadlinesFired: {},
      promoWatchFired: {},
      retirementWatchFired: {},
      titleRaceDayFired: {},
      injuryWithdrawalFired: {},
      mediaHeatHistory: {},
      absenceAnnouncements: [],
    };

    return makeMockWorld({
      year: 2025,
      rikishi: new Map([
        [
          mockRikishiId,
          mockRikishi(mockRikishiId, {
            shikona: "Ozeki Taro",
            rank: "ozeki",
            heyaId: "heya-1",
            isRetired: false,
          }),
        ],
      ]),
      currentBasho: makeMockBasho({
        bashoName: "hatsu",
        bashoNumber: 1,
        standings: new Map([[mockRikishiId, { wins: 15, losses: 0 }]]),
        matches: [],
      }),
      heyas: new Map([
        ["heya-1", makeMockHeya("heya-1", { name: "Test Stable", oyakataId: "oyakata-1" })],
      ]),
      oyakata: new Map([["oyakata-1", mockOyakata("oyakata-1", { age: 50, name: "Test Oyakata" })]]),
      historyIndex,
      economy: { mediaState },
      calendar: { currentWeek: 1, month: 1 },
    });
  };

  it("should trigger favorable deliberation for Ozeki with 2 consecutive Yushos and high heat", () => {
    const world = createMockWorld(1, 80); // 1 past yusho, 80 heat

    // For this test, we'll pre-populate the historyIndex with 2 yushos to simulate the "current + past" state
    world.history.historyIndex!.rikishi[mockRikishiId] = [
      yushoEntry("2024-6", 2024, 6),
      yushoEntry("2025-1", 2025, 1),
    ];

    const impact = concludeBashoCompetition(world);

    const deliberationEvent = impact.events?.find((e) => e.type === "PROMOTION_DELIBERATION");
    expect(deliberationEvent?.data.status).toBe("favorable");
    expect(deliberationEvent?.rikishiId).toBe(mockRikishiId);
  });

  it("should trigger controversial deliberation for Ozeki with 2 consecutive Yushos but low heat", () => {
    const world = createMockWorld(1, 40); // 1 past yusho, 40 heat
    world.history.historyIndex!.rikishi[mockRikishiId] = [
      yushoEntry("2024-6", 2024, 6),
      yushoEntry("2025-1", 2025, 1),
    ];

    const impact = concludeBashoCompetition(world);

    const deliberationEvent = impact.events?.find((e) => e.type === "PROMOTION_DELIBERATION");
    expect(deliberationEvent?.data.status).toBe("controversial");
  });

  it("should NOT trigger deliberation if stats are insufficient", () => {
    const world = createMockWorld(0, 90); // 0 past yushos, high heat
    world.history.historyIndex!.rikishi[mockRikishiId] = [
      yushoEntry("2025-1", 2025, 1, false),
    ];

    const impact = concludeBashoCompetition(world);

    const deliberationEvent = impact.events?.find((e) => e.type === "PROMOTION_DELIBERATION");
    expect(deliberationEvent).toBeUndefined();
  });
});
