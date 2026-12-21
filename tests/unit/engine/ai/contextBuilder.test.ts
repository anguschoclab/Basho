import { describe, it, expect } from "vitest";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import type { LeaguePerception } from "@/engine/npc/types";

const HEYA_ID = "h1";
const OYAKATA_ID = "o1";

describe("buildAIContext", () => {
  it("assembles a context with perception and league perception", () => {
    const world = makeMockWorld();
    const heya = makeMockHeya(HEYA_ID);
    world.heyas.set(HEYA_ID, heya);
    const ctx = buildAIContext(world, HEYA_ID);
    expect(ctx.world).toBe(world);
    expect(ctx.heyaId).toBe(HEYA_ID);
    expect(typeof ctx.perception).toBe("object");
    expect(typeof ctx.leaguePerception).toBe("object");
    expect(ctx.oyakata).toBeUndefined();
  });

  it("includes oyakata data when an oyakataId is provided", () => {
    const world = makeMockWorld();
    const heya = makeMockHeya(HEYA_ID, { oyakataId: OYAKATA_ID });
    world.heyas.set(HEYA_ID, heya);
    world.oyakata.set(OYAKATA_ID, mockOyakata(OYAKATA_ID, {
    name: "Oya",
    archetype: "traditionalist",
    traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
    mood: "content",
  }));
    const ctx = buildAIContext(world, HEYA_ID, world.oyakata.get(OYAKATA_ID));
    expect(ctx.oyakata?.id).toBe(OYAKATA_ID);
    expect(ctx.oyakata?.archetype).toBe("traditionalist");
  });

  it("mirrors oyakata.memory — consolidation happens upstream", () => {
    const world = makeMockWorld();
    const heya = makeMockHeya(HEYA_ID, { oyakataId: OYAKATA_ID });
    world.heyas.set(HEYA_ID, heya);
    world.oyakata.set(OYAKATA_ID, mockOyakata(OYAKATA_ID, {
    name: "Oya",
    archetype: "traditionalist",
    traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
    memory: { activePlan: undefined },
  }));
    const ctx = buildAIContext(world, HEYA_ID, world.oyakata.get(OYAKATA_ID));
    expect(ctx.memory).toBe(world.oyakata.get(OYAKATA_ID)?.memory);
  });

  it("reuses a precomputed league perception when supplied", () => {
    const world = makeMockWorld();
    const heya = makeMockHeya(HEYA_ID);
    world.heyas.set(HEYA_ID, heya);
    const league: LeaguePerception = {
      generatedAtWeek: 1,
      generatedAtYear: 2026,
      divisionPressures: {},
      financiallyFragileHeyas: [],
      rivalryClusters: [],
      yushoRace: { leaders: [], isClinched: false },
      topRecruitAvailable: false,
    };
    const ctx = buildAIContext(world, HEYA_ID, undefined, league);
    expect(ctx.leaguePerception).toBe(league);
  });
});
