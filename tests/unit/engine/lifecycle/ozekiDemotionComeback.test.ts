import { describe, it, expect } from "vitest";
import { concludeBashoCompetition } from "@/engine/lifecycle/CompetitionService";
import { makeMockBasho, mockBashoResult } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld, createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import type { WorldState } from "@/engine/types/world";
import type { BashoState } from "@/engine/types/basho";

function createComebackWorld(yushoId: string, wasDemoted: boolean | undefined, wins: number = 14): WorldState {
  const rikishi = mockRikishi(yushoId, {
    rank: "sekiwake",
    division: "makuuchi",
    wasDemotedFromOzeki: wasDemoted,
    currentBashoWins: wins,
    currentBashoLosses: 15 - wins,
    shikona: "Comeback Riki",
    heyaId: "heya-1",
    milestones: [],
  });

  const world = makeMockWorld({
    rikishi: new Map([[yushoId, rikishi]]),
    year: 2025,
    cyclePhase: "post_basho",
    currentBasho: {
      id: "test-basho",
      year: 2025,
      bashoNumber: 1,
      bashoName: "hatsu",
      day: 15,
      matches: [],
      standings: new Map([[yushoId, { wins, losses: 15 - wins, absences: 0 }]]),
      isActive: false,
    } as BashoState,
    history: [
      mockBashoResult({
        yusho: yushoId,
        junYusho: [],
      }),
    ],
    heyas: new Map([
      ["heya-1", makeMockHeya("heya-1", { name: "Test Stable", oyakataId: "oyakata-1" })],
    ]),
    oyakata: new Map([["oyakata-1", mockOyakata("oyakata-1", { age: 50, name: "Test Oyakata" })]]),
  });

  return world;
}

describe("Ozeki Demotion Comeback Tracking", () => {
  it("fires LIFECYCLE_EVENT with incident ozeki_demotion_comeback_yusho when demoted Ozeki wins yusho", () => {
    const world = createComebackWorld("r1", true, 14);
    const impact = concludeBashoCompetition(world);

    const comebackEvent = impact.events?.find(
      (e) =>
        e.type === "LIFECYCLE_EVENT" && e.data.incident === "ozeki_demotion_comeback_yusho"
    );
    expect(assertDefined(comebackEvent).data.status).toBe("historic_achievement");
    expect(assertDefined(comebackEvent).data.shikona).toBe("Comeback Riki");
  });

  it("adds Milestone with type ozeki_demotion_comeback_yusho", () => {
    const world = createComebackWorld("r2", true, 13);
    const impact = concludeBashoCompetition(world);

    const milestoneUpdate = impact.entities?.rikishiUpdates?.get("r2");
    const milestones = milestoneUpdate?.milestones;
    expect(Array.isArray(milestones)).toBe(true);
    const comebackMilestone = milestones?.find((m) => m.type === "ozeki_demotion_comeback_yusho");
    expect(comebackMilestone?.title).toBe("Ozeki Demotion Comeback Yusho");
  });

  it("clears wasDemotedFromOzeki flag after comeback yusho fires", () => {
    const world = createComebackWorld("r3", true, 14);
    const impact = concludeBashoCompetition(world);

    const update = impact.entities?.rikishiUpdates?.get("r3");
    expect(update?.wasDemotedFromOzeki).toBe(false);
  });

  it("does NOT fire comeback event when yusho winner was NOT demoted from Ozeki", () => {
    const world = createComebackWorld("r4", false, 14);
    const impact = concludeBashoCompetition(world);

    const comebackEvent = impact.events?.find(
      (e) =>
        e.type === "LIFECYCLE_EVENT" && e.data.incident === "ozeki_demotion_comeback_yusho"
    );
    expect(comebackEvent).toBeUndefined();
  });

  it("does NOT fire comeback event when wasDemotedFromOzeki is undefined", () => {
    const world = createComebackWorld("r5", undefined, 14);
    const impact = concludeBashoCompetition(world);

    const comebackEvent = impact.events?.find(
      (e) =>
        e.type === "LIFECYCLE_EVENT" && e.data.incident === "ozeki_demotion_comeback_yusho"
    );
    expect(comebackEvent).toBeUndefined();
  });

  it("generates PBP narrative lines for the comeback yusho", () => {
    const world = createComebackWorld("r6", true, 14);
    const impact = concludeBashoCompetition(world);

    const comebackEvent = impact.events?.find(
      (e) =>
        e.type === "LIFECYCLE_EVENT" && e.data.incident === "ozeki_demotion_comeback_yusho"
    );
    expect(typeof comebackEvent).toBe("object");
    const narrative = assertDefined(
      assertDefined(comebackEvent).data.narrative,
      "comeback PBP narrative"
    );
    if (!Array.isArray(narrative)) throw new Error("comeback narrative must be PBP lines");
    expect(narrative.length).toBeGreaterThan(0);
    expect(narrative[0]?.text).toContain("Comeback Riki");
  });

  it("does not clear wasDemotedFromOzeki when no comeback yusho (non-winner)", () => {
    const rikishi = mockRikishi("r7", {
      rank: "sekiwake",
      division: "makuuchi",
      wasDemotedFromOzeki: true,
      currentBashoWins: 10,
      currentBashoLosses: 5,
      shikona: "Loser Riki",
      heyaId: "heya-1",
      milestones: [],
    });

    const winner = mockRikishi("winner", {
      rank: "yokozuna",
      division: "makuuchi",
      wasDemotedFromOzeki: false,
      currentBashoWins: 14,
      currentBashoLosses: 1,
      shikona: "Champion",
      heyaId: "heya-2",
      milestones: [],
    });

    const world = makeMockWorld({
      rikishi: new Map([
        ["r7", rikishi],
        ["winner", winner],
      ]),
      year: 2025,
      cyclePhase: "post_basho",
      currentBasho: {
        id: "test-basho",
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 15,
        matches: [],
        standings: new Map([
          ["winner", { wins: 14, losses: 1, absences: 0 }],
          ["r7", { wins: 10, losses: 5, absences: 0 }],
        ]),
        isActive: false,
      } as BashoState,
      history: [
        mockBashoResult({
          yusho: "winner",
          junYusho: [],
        }),
      ],
      heyas: new Map([
        ["heya-1", makeMockHeya("heya-1", { name: "Stable 1", oyakataId: "oyakata-1" })],
        ["heya-2", makeMockHeya("heya-2", { name: "Stable 2", oyakataId: "oyakata-2" })],
      ]),
      oyakata: new Map([
        ["oyakata-1", mockOyakata("oyakata-1", { age: 50, name: "Oyakata 1" })],
        ["oyakata-2", mockOyakata("oyakata-2", { age: 50, name: "Oyakata 2" })],
      ]),
    });

    const impact = concludeBashoCompetition(world);

    // r7 should still have wasDemotedFromOzeki unchanged (not cleared)
    const r7Update = impact.entities?.rikishiUpdates?.get("r7");
    expect(r7Update?.wasDemotedFromOzeki).toBeUndefined();
  });
});
