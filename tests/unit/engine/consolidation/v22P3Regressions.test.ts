import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { resolvePlayoffs } from "@/engine/lifecycle/PlayoffResolver";
import { computeBashoPosture } from "@/engine/tick/phases/phase01_basho_npc_tactics";
import { accumulatePromotionTenure } from "@/engine/legacy/tenure";

function standing(wins: number) {
  return { wins, losses: 15 - wins };
}

describe("v22 P3 regression pins", () => {
  it("V22-29 playoff never advances or crowns a missing rikishi", () => {
    const present = mockRikishi("present", { rank: "maegashira", rankNumber: 1 });
    const world = makeMockWorld({ rikishi: new Map([["present", present]]) });
    const basho = MockFactory.createBasho();

    for (const candidates of [
      ["missing", "present"],
      ["present", "missing"],
    ]) {
      const outcome = resolvePlayoffs(world, basho, candidates);
      expect(outcome.winner).toBe("present");
    }
  });

  it("V22-31 contender posture is scoped to the entrant division", () => {
    const juryoLeader = mockRikishi("juryo-leader", { division: "juryo" });
    const makuuchiLeader = mockRikishi("makuuchi-leader", { division: "makuuchi" });
    const makuuchiEntrant = mockRikishi("makuuchi-entrant", { division: "makuuchi" });
    const basho = MockFactory.createBasho({
      day: 13,
      standings: new Map([
        ["juryo-leader", standing(14)],
        ["makuuchi-leader", standing(8)],
        ["makuuchi-entrant", standing(7)],
      ]),
    });
    const world = makeMockWorld({
      rikishi: new Map([
        ["juryo-leader", juryoLeader],
        ["makuuchi-leader", makuuchiLeader],
        ["makuuchi-entrant", makuuchiEntrant],
      ]),
      currentBasho: basho,
      heyas: new Map([["h1", mockHeya("h1")]]),
    });

    expect(computeBashoPosture(world, "h1", ["makuuchi-entrant"])).toBe("aggressive");
  });

  it("V22-42 durable career peak prevents re-promotion double count", () => {
    const rikishi = mockRikishi("returning-ozeki", {
      rank: "sekiwake",
      division: "makuuchi",
      careerHistory: [],
      careerPeakRank: "ozeki",
    });
    const deltas = new Map();
    accumulatePromotionTenure(deltas, rikishi, "makuuchi", "ozeki", true);
    expect(deltas.get(rikishi.heyaId)?.ozekiProduced ?? 0).toBe(0);
  });
});
