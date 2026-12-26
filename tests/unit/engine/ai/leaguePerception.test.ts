import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, createCandidate, mockPerceptionSnapshot, mockTalentPoolState } from "@tests/helpers/utils/factoryCore";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import type { RivalriesState, RivalryTone } from "@/constants/engine/rivalry";

describe("buildLeaguePerception", () => {
  it("returns empty pressure data outside active basho", () => {
    const world = createWorldFixture({ cyclePhase: "interim" });
    const result = buildLeaguePerception(world);
    expect(result.generatedAtWeek).toBe(world.week);
    expect(Object.keys(result.divisionPressures)).toHaveLength(6);
    expect(result.yushoRace.leaders).toEqual([]);
    expect(result.financiallyFragileHeyas).toEqual([]);
  });

  it("computes division leaders from basho standings", () => {
    const world = createWorldFixture({ cyclePhase: "active_basho" });
    const basho = createBashoFixture({ day: 5, standings: new Map() });

    const leader = createRikishiFixture("r1", { division: "makuuchi", shikona: "Leader" });
    const chaser = createRikishiFixture("r2", { division: "makuuchi", shikona: "Chaser" });
    const injured = createRikishiFixture("r3", { division: "makuuchi", shikona: "Injured" });

    world.rikishi.set("r1", leader);
    world.rikishi.set("r2", chaser);
    world.rikishi.set("r3", injured);
    basho.standings.set("r1", { wins: 5, losses: 0 });
    basho.standings.set("r2", { wins: 4, losses: 1 });
    basho.standings.set("r3", { wins: 1, losses: 4 });
    world.competition.basho = basho;

    const result = buildLeaguePerception(world);
    const makuuchi = result.divisionPressures["makuuchi"];
    expect(makuuchi.leaders).toHaveLength(3);
    expect(makuuchi.leaders[0].rikishiId).toBe("r1");
    expect(makuuchi.leaders[0].wins).toBe(5);
    expect(makuuchi.relegationLine.at(-1)?.rikishiId).toBe("r3");
    expect(makuuchi.daysRemaining).toBe(10);
  });

  it("detects an active yusho race when leaders are within one win", () => {
    const world = createWorldFixture({ cyclePhase: "active_basho" });
    const basho = createBashoFixture({ day: 10, standings: new Map() });

    const r1 = createRikishiFixture("r1", { division: "makuuchi" });
    const r2 = createRikishiFixture("r2", { division: "makuuchi" });
    world.rikishi.set("r1", r1);
    world.rikishi.set("r2", r2);
    basho.standings.set("r1", { wins: 8, losses: 2 });
    basho.standings.set("r2", { wins: 7, losses: 3 });
    world.competition.basho = basho;

    const result = buildLeaguePerception(world);
    expect(result.yushoRace.leaders).toHaveLength(2);
    expect(result.yushoRace.isClinched).toBe(false);
    expect(result.divisionPressures["makuuchi"].hasActiveYushoRace).toBe(true);
  });

  it("reports yusho clinched on day 15 with a clear leader", () => {
    const world = createWorldFixture({ cyclePhase: "active_basho" });
    const basho = createBashoFixture({ day: 15, standings: new Map() });

    const r1 = createRikishiFixture("r1", { division: "makuuchi" });
    const r2 = createRikishiFixture("r2", { division: "makuuchi" });
    world.rikishi.set("r1", r1);
    world.rikishi.set("r2", r2);
    basho.standings.set("r1", { wins: 14, losses: 1 });
    basho.standings.set("r2", { wins: 12, losses: 3 });
    world.competition.basho = basho;

    const result = buildLeaguePerception(world);
    expect(result.yushoRace.isClinched).toBe(true);
  });

  it("detects financially fragile heyas via perception cache", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { funds: 1_000_000 });
    world.heyas.set("h1", heya);
    world.recruitment.perceptionCache = {
      h1: mockPerceptionSnapshot({ heyaId: "h1", runwayBand: "critical" }),
    };

    const result = buildLeaguePerception(world);
    expect(result.financiallyFragileHeyas).toContain("h1");
  });

  it("flags no heya when the perception cache is missing — fallback deleted (C2 rule 7)", () => {
    // The flat burn-estimate fallback is deleted: exact cross-heya funds never
    // leak through league perception. Only cached desperate/critical bands flag.
    const world = createWorldFixture();
    const rich = createHeyaFixture("h1", { funds: 500_000_000 });
    const poor = createHeyaFixture("h2", { funds: 1_000_000 });
    world.heyas.set("h1", rich);
    world.heyas.set("h2", poor);

    const result = buildLeaguePerception(world);
    expect(result.financiallyFragileHeyas).not.toContain("h2");
    expect(result.financiallyFragileHeyas).not.toContain("h1");

    world.recruitment.perceptionCache = {
      h2: { runwayBand: "critical" },
    } as never;
    const cached = buildLeaguePerception(world);
    expect(cached.financiallyFragileHeyas).toContain("h2");
  });

  it("detects rivalry clusters above heat 40", () => {
    const world = createWorldFixture();
    const pair = (key: string, aId: string, bId: string, heat: number, tone: RivalryTone): RivalriesState["pairs"][string] => ({
      key,
      aId,
      bId,
      heat,
      tone,
      meetings: 5,
      lastMetWeek: 9,
      aWins: 3,
      bWins: 2,
      closeness: 60,
      spite: 40,
      triggers: {},
      sameHeya: false,
    });
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        "r1-r2": pair("r1-r2", "r1", "r2", 65, "bad_blood"),
        "r1-r3": pair("r1-r3", "r1", "r3", 50, "grudge"),
        "r4-r5": pair("r4-r5", "r4", "r5", 20, "respect"),
      },
    };

    const result = buildLeaguePerception(world);
    const cluster = result.rivalryClusters.find((c) => c.keyRikishiId === "r1");
    expect(cluster?.rivalIds).toContain("r2");
    expect(cluster?.rivalIds).toContain("r3");
    expect(cluster?.averageHeat).toBeGreaterThan(0);
  });

  it("reports top recruit available when a prodigy exists", () => {
    const world = createWorldFixture();
    world.recruitment.talentPool = mockTalentPoolState({
      c1: createCandidate("c1", {
          isEmergentProdigy: true,
      }),
    });

    const result = buildLeaguePerception(world);
    expect(result.topRecruitAvailable).toBe(true);
  });

  it("reports no top recruit when candidates lack prodigy or amateur star tags", () => {
    const world = createWorldFixture();
    world.recruitment.talentPool = mockTalentPoolState({
      c1: createCandidate("c1", {
          tags: [],
      }),
    });

    const result = buildLeaguePerception(world);
    expect(result.topRecruitAvailable).toBe(false);
  });
});
