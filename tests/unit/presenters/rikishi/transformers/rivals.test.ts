import { describe, expect, it } from "vitest";
import { calculateTopRivals } from "@/presenters/rikishi/transformers/rivals";
import type { WorldState, Rikishi } from "@/engine/types/index";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";

describe("calculateTopRivals", () => {
  it("should return the correct top rivals with streak mapped", () => {
    const opp1 = { id: "opp1", shikona: "Opp 1" } as Rikishi;
    const opp2 = { id: "opp2", shikona: "Opp 2" } as Rikishi;

    const r1 = mockRikishi("r1", {
      shikona: "R1",
      h2h: {
        opp1: { wins: 5, losses: 1, streak: 3 },
        opp2: { wins: 1, losses: 5, streak: -4 },
      },
    });

    const typedWorld = makeMockWorld({
      rikishi: new Map([
        ["opp1", opp1],
        ["opp2", opp2],
      ]),
      rivalriesState: {
        version: "1.0.0",
        pairs: {
          "opp1|r1": {
            key: "opp1|r1",
            aId: "opp1",
            bId: "r1",
            heat: 50,
            meetings: 6,
            lastMetWeek: 1,
            aWins: 1,
            bWins: 5,
            closeness: 0,
            spite: 0,
            tone: "respect",
            triggers: {},
            sameHeya: false,
          },
          "opp2|r1": {
            key: "opp2|r1",
            aId: "opp2",
            bId: "r1",
            heat: 80,
            meetings: 6,
            lastMetWeek: 1,
            aWins: 5,
            bWins: 1,
            closeness: 0,
            spite: 0,
            tone: "grudge",
            triggers: {},
            sameHeya: false,
          },
        },
      },
    });

    const rivals = calculateTopRivals(r1, typedWorld);

    expect(rivals.length).toBe(2);
    expect(rivals.find((r) => r.opponentId === "opp1")?.heat).toBe(50);
    expect(rivals.find((r) => r.opponentId === "opp1")?.streak).toBe(3);
    expect(rivals.find((r) => r.opponentId === "opp2")?.streak).toBe(-4);
  });
});
