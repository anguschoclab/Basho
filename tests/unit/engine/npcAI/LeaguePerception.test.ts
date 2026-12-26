import { describe, it, expect } from "vitest";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("LeaguePerception", () => {
  it("identifies financially fragile heyas from cached perception bands only (C2 rule 7)", () => {
    // The flat burn-estimate fallback is deleted: exact cross-heya funds never
    // leak through league perception. Without a perception cache, no heya is
    // flagged; with cached desperate/critical bands, those heyas are.
    const world = createWorldFixture();
    const poorHeya = createHeyaFixture("heya_poor");
    world.heyas.set("heya_poor", poorHeya);

    const noCache = buildLeaguePerception(world);
    expect(noCache.financiallyFragileHeyas).not.toContain("heya_poor");

    world.recruitment.perceptionCache = {
      heya_poor: { runwayBand: "desperate" },
      heya_other: { runwayBand: "secure" },
    } as never;
    const cached = buildLeaguePerception(world);
    expect(cached.financiallyFragileHeyas).toContain("heya_poor");
    expect(cached.financiallyFragileHeyas).not.toContain("heya_other");
  });

  it("calculates the yusho race leaders correctly during an active basho", () => {
    const world = createWorldFixture({ cyclePhase: "active_basho" });
    const basho = createBashoFixture();
    basho.day = 13;
    world.competition.basho = basho;

    // Create makuuchi rikishi with different records
    const r1 = createRikishiFixture("r1", { division: "makuuchi" });
    const r2 = createRikishiFixture("r2", { division: "makuuchi" });
    const r3 = createRikishiFixture("r3", { division: "juryo" }); // Shouldn't be in yusho race

    world.rikishi.set(r1.id, r1);
    world.rikishi.set(r2.id, r2);
    world.rikishi.set(r3.id, r3);

    basho.standings.set("r1", { wins: 12, losses: 1 });
    basho.standings.set("r2", { wins: 11, losses: 2 });
    basho.standings.set("r3", { wins: 13, losses: 0 });

    const perception = buildLeaguePerception(world);

    expect(perception.yushoRace.leaders.length).toBe(2);
    expect(perception.yushoRace.leaders[0].rikishiId).toBe("r1");
    expect(perception.yushoRace.leaders[0].wins).toBe(12);
    expect(perception.yushoRace.leaders[1].rikishiId).toBe("r2");
    expect(perception.yushoRace.isClinched).toBe(false);
  });
});
