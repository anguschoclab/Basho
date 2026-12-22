import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho, createOyakataFixture as mockOyakata, createCandidate } from "@tests/helpers/utils/factoryCore";
import { generateRecommendations } from "@/engine/npc/advisor/AdvisorService";
import type { WorldState } from "@/engine/types/world";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * WS6 contract tests — league-aware advisor recommendations:
 * rival title challenges, contested recruits, and opponent-model intel.
 */

function baseWorld(): WorldState {
  const oyakata = mockOyakata("oya-p", { heyaId: "heya-p" });
  const player = mockHeya("heya-p", {
    oyakataId: "oya-p",
    rikishiIds: [],
    funds: 100_000_000,
    runwayBand: "secure",
  });
  const rival = mockHeya("heya-r", { rikishiIds: [], funds: 100_000_000 });
  return makeMockWorld({
    heyas: new Map([
      ["heya-p", player],
      ["heya-r", rival],
    ]),
    oyakata: new Map([["oya-p", oyakata]]),
    playerHeyaId: "heya-p",
  });
}

describe("league-aware advisor recommendations", () => {
  it("warns when a rival leads the yusho race over the player's sekitori", () => {
    const world = baseWorld();
    const mine = mockRikishi("r-p", {
      heyaId: "heya-p",
      division: "makuuchi",
      rank: "maegashira",
    });
    const theirs = mockRikishi("r-r", {
      heyaId: "heya-r",
      division: "makuuchi",
      rank: "ozeki",
    });
    world.rikishi.set("r-p", mine);
    world.rikishi.set("r-r", theirs);
    world.heyas.get("heya-p")!.rikishiIds = ["r-p"];
    world.heyas.get("heya-r")!.rikishiIds = ["r-r"];
    world.cyclePhase = "active_basho";
    world.competition.basho = makeMockBasho({
      day: 10,
      standings: new Map([
        ["r-r", { wins: 10, losses: 0 }],
        ["r-p", { wins: 8, losses: 2 }],
      ]),
      matches: [],
    });

    const recs = generateRecommendations(world, "heya-p");
    const rec = recs.find((r) => r.id === "rival-yusho-leader");
    expect(assertDefined(rec).priority === "high" || assertDefined(rec).priority === "critical").toBe(true);
  });

  it("flags a contested top recruit when rivals have vacancies", () => {
    const world = baseWorld();
    // Rival has a nearly empty roster → vacancies.
    world.heyas.get("heya-r")!.rikishiIds = ["x1"];
    world.rikishi.set("x1", mockRikishi("x1", { heyaId: "heya-r" }));
    // Talent pool with a visible top recruit.
    world.recruitment.talentPool = MockFactory.createTalentPool();
    world.recruitment.talentPool.candidates["cand-1"] = createCandidate("cand-1", {
      availabilityState: "available",
      isEmergentProdigy: true,
      tags: ["amateur_star"],
    });
    world.recruitment.talentPool.pools.high_school.candidatesVisible.push("cand-1");

    const recs = generateRecommendations(world, "heya-p");
    const rec = recs.find((r) => r.id === "contested-recruit");
    expect(typeof rec).toBe("object");
  });

  it("surfaces opponent-model intel for today's opponent", () => {
    const world = baseWorld();
    const mine = mockRikishi("r-p", {
      heyaId: "heya-p",
      division: "makuuchi",
      rank: "maegashira",
    });
    const theirs = mockRikishi("r-r", {
      heyaId: "heya-r",
      division: "makuuchi",
      rank: "maegashira",
    });
    world.rikishi.set("r-p", mine);
    world.rikishi.set("r-r", theirs);
    world.heyas.get("heya-p")!.rikishiIds = ["r-p"];
    world.heyas.get("heya-r")!.rikishiIds = ["r-r"];
    world.cyclePhase = "active_basho";
    world.competition.basho = makeMockBasho({
      day: 5,
      standings: new Map(),
      matches: [
        {
          boutId: "b1",
          day: 5,
          eastRikishiId: "r-p",
          westRikishiId: "r-r",
        },
      ],
    });
    // Player oyakata has a learned model of the opponent.
    const oya = world.oyakata.get("oya-p")!;
    oya.memory = {
      observations: [],
      coreDirectives: [],
      lastConsolidationTick: 0,
      planHistory: [],
      decisionHistory: [],
      opponentModels: {
        "r-r": {
          rikishiId: "r-r",
          sampleSize: 6,
          familyCounts: { push: 4, belt: 1, trick: 1, speed: 0 },
          mostUsedTactic: "OSHI_THRUST",
          lastUpdated: 9,
        },
      },
    };

    const recs = generateRecommendations(world, "heya-p");
    const rec = recs.find((r) => r.id === "opponent-model-b1");
    expect(assertDefined(rec).detail).toContain("push");
    // Counter-tactic suggestion names the counter family (push → belt).
    expect(assertDefined(rec).detail).toContain("belt");
  });
});
