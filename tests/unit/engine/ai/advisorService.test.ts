import { describe, it, expect } from "vitest";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { generateRecommendations } from "@/engine/npc/advisor/AdvisorService";

const PLAYER_HEYA_ID = "player-heya";

describe("generateRecommendations", () => {
  it("returns empty list when no player heya exists", () => {
    const world = makeMockWorld({ playerHeyaId: undefined });
    expect(generateRecommendations(world)).toEqual([]);
  });

  it("warns about critical runway", () => {
    const world = makeMockWorld({ playerHeyaId: PLAYER_HEYA_ID });
    const heya = makeMockHeya(PLAYER_HEYA_ID, { runwayBand: "critical" as const });
    world.heyas.set(PLAYER_HEYA_ID, heya);
    const recs = generateRecommendations(world);
    const financeRec = recs.find((r) => r.category === "finance" && r.priority === "critical");
    expect(typeof financeRec).toBe("object");
  });

  it("warns about an undermanned roster", () => {
    const world = makeMockWorld({ playerHeyaId: PLAYER_HEYA_ID });
    const heya = makeMockHeya(PLAYER_HEYA_ID, { rikishiIds: ["r1", "r2", "r3"] });
    world.heyas.set(PLAYER_HEYA_ID, heya);
    const recs = generateRecommendations(world);
    const rosterRec = recs.find((r) => r.id === "roster-undermanned");
    expect(rosterRec?.priority).toBe("high");
  });

  it("flags active heated rivalries", () => {
    const world = makeMockWorld({ playerHeyaId: PLAYER_HEYA_ID });
    const heya = makeMockHeya(PLAYER_HEYA_ID);
    world.heyas.set(PLAYER_HEYA_ID, heya);
    const r1 = mockRikishi("r1", { heyaId: PLAYER_HEYA_ID });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        "r1|x": {
          key: "r1|x",
          aId: "r1",
          bId: "x",
          heat: 70,
          meetings: 5,
          lastMetWeek: 3,
          aWins: 3,
          bWins: 2,
          closeness: 60,
          spite: 40,
          tone: "bad_blood",
          triggers: {},
          sameHeya: false,
        },
      },
    };
    const recs = generateRecommendations(world);
    expect(recs.some((r) => r.id === "rivalry-heated")).toBe(true);
  });

  it("generates bout advice when player has a match today", () => {
    const world = makeMockWorld({
      cyclePhase: "active_basho",
      playerHeyaId: PLAYER_HEYA_ID,
    });
    const heya = makeMockHeya(PLAYER_HEYA_ID);
    const playerRikishi = mockRikishi("p1", { heyaId: PLAYER_HEYA_ID, style: "oshi" });
    const opponent = mockRikishi("o1", { heyaId: "h2", style: "yotsu" });
    world.heyas.set(PLAYER_HEYA_ID, heya);
    world.rikishi.set("p1", playerRikishi);
    world.rikishi.set("o1", opponent);
    heya.rikishiIds = ["p1"];

    const basho = makeMockBasho({ day: 1 });
    basho.matches = [
      {
        day: 1,
        eastRikishiId: "p1",
        westRikishiId: "o1",
        boutId: "b1",
      },
    ];
    world.competition.basho = basho;

    const recs = generateRecommendations(world);
    const boutRecs = recs.filter((r) => r.category === "bout");
    expect(boutRecs.length).toBeGreaterThan(0);
    expect(boutRecs[0].relatedEntityId).toBe("o1");
  });
});
