import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { resolvePlayoffs } from "@/engine/lifecycle/PlayoffResolver";
import { computeBashoPosture } from "@/engine/tick/phases/phase01_basho_npc_tactics";
import { accumulatePromotionTenure } from "@/engine/legacy/tenure";

function standing(wins: number) {
  return { wins, losses: 15 - wins, matches: [], kenshoWon: 0 } as never;
}

describe("v22 P3 regression pins", () => {
  it("V22-29 playoff never advances or crowns a missing rikishi", () => {
    const present = MockFactory.createRikishi("present", { rank: "maegashira", rankNumber: 1 });
    const world = MockFactory.createWorld({ rikishi: new Map([["present", present]]) });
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
    const juryoLeader = MockFactory.createRikishi("juryo-leader", { division: "juryo" });
    const makuuchiLeader = MockFactory.createRikishi("makuuchi-leader", { division: "makuuchi" });
    const makuuchiEntrant = MockFactory.createRikishi("makuuchi-entrant", { division: "makuuchi" });
    const basho = MockFactory.createBasho({
      day: 13,
      standings: new Map([
        ["juryo-leader", standing(14)],
        ["makuuchi-leader", standing(8)],
        ["makuuchi-entrant", standing(7)],
      ]),
    });
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["juryo-leader", juryoLeader],
        ["makuuchi-leader", makuuchiLeader],
        ["makuuchi-entrant", makuuchiEntrant],
      ]),
      currentBasho: basho,
      heyas: new Map([["h1", MockFactory.createHeya("h1")]]),
    });

    expect(computeBashoPosture(world, "h1", ["makuuchi-entrant"])).toBe("aggressive");
  });

  it("V22-42 durable career peak prevents re-promotion double count", () => {
    const rikishi = MockFactory.createRikishi("returning-ozeki", {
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
