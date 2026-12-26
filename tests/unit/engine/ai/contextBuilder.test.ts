import { describe, it, expect } from "vitest";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import type { LeaguePerception } from "@/engine/npc/types";

const HEYA_ID = "h1";
const OYAKATA_ID = "o1";

describe("buildAIContext", () => {
  it("assembles a context with perception and league perception", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture(HEYA_ID);
    world.heyas.set(HEYA_ID, heya);
    const ctx = buildAIContext(world, HEYA_ID);
    expect(ctx.world).toBe(world);
    expect(ctx.heyaId).toBe(HEYA_ID);
    expect(typeof ctx.perception).toBe("object");
    expect(typeof ctx.leaguePerception).toBe("object");
    expect(ctx.oyakata).toBeUndefined();
  });

  it("includes oyakata data when an oyakataId is provided", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture(HEYA_ID, { oyakataId: OYAKATA_ID });
    world.heyas.set(HEYA_ID, heya);
    world.oyakata.set(OYAKATA_ID, createOyakataFixture(OYAKATA_ID, {
    name: "Oya",
    archetype: "traditionalist",
    traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    mood: "content",
  }));
    const ctx = buildAIContext(world, HEYA_ID, world.oyakata.get(OYAKATA_ID));
    expect(ctx.oyakata?.id).toBe(OYAKATA_ID);
    expect(ctx.oyakata?.archetype).toBe("traditionalist");
  });

  it("mirrors oyakata.memory — consolidation happens upstream", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture(HEYA_ID, { oyakataId: OYAKATA_ID });
    world.heyas.set(HEYA_ID, heya);
    world.oyakata.set(OYAKATA_ID, createOyakataFixture(OYAKATA_ID, {
    name: "Oya",
    archetype: "traditionalist",
    traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    memory: { activePlan: undefined },
  }));
    const ctx = buildAIContext(world, HEYA_ID, world.oyakata.get(OYAKATA_ID));
    expect(ctx.memory).toBe(world.oyakata.get(OYAKATA_ID)?.memory);
  });

  it("reuses a precomputed league perception when supplied", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture(HEYA_ID);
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
