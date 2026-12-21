import { describe, expect, it } from "vitest";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { GlobalCupService } from "@/engine/economy/GlobalCupService";
import type { GlobalCupMatch } from "@/engine/types/globalCup";

function quarterfinal(matchNumber: number, east: string, west: string): GlobalCupMatch {
  return {
    id: `qf-${matchNumber}`,
    round: "quarterfinal",
    matchNumber,
    eastRikishiId: east,
    westRikishiId: west,
    day: 0,
  };
}

describe("GlobalCupService immutable tournament advance", () => {
  it("does not mutate world-owned bracket match objects while resolving them", () => {
    const bracket = [
      quarterfinal(1, "r1", "r2"),
      quarterfinal(2, "r3", "r4"),
      quarterfinal(3, "r5", "r6"),
      quarterfinal(4, "r7", "r8"),
    ];
    const world = makeMockWorld({
      competition: {
        globalCup: {
          year: 2026,
          isActive: true,
          phase: "quarterfinals",
          participants: [],
          bracket,
          startedAtWeek: 1,
        },
      },
    });

    GlobalCupService.advanceTournament(world);

    for (const match of bracket) {
      expect(match.winnerRikishiId).toBeUndefined();
      expect(match.result).toBeUndefined();
    }
  });
});
