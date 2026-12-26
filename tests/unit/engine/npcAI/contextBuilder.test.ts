import { describe, it, expect } from "vitest";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { AIContext } from "@/engine/npc/types";

describe("buildAIContext — return shape (Step 2 regression)", () => {
  it("returns an AIContext with all required fields populated", () => {
    const heya = createHeyaFixture("heya-1");
    const oyakata = createOyakataFixture("oy-1", { heyaId: "heya-1" });
    const rikishi = createRikishiFixture("r-1", { heyaId: "heya-1" });
    const world = createWorldFixture({
      heyas: new Map([["heya-1", heya]]),
      oyakata: new Map([["oy-1", oyakata]]),
      rikishi: new Map([["r-1", rikishi]]),
      playerHeyaId: "heya-1",
    });

    const ctx = buildAIContext(world, "heya-1", oyakata);

    expect(ctx.world).toBe(world);
    expect(ctx.heyaId).toBe("heya-1");
    expect(ctx.oyakata?.id).toBe("oy-1");
    expect(ctx.oyakata?.archetype).toBe("traditionalist");
    expect(ctx.oyakata?.traits).toEqual({ riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 });
    expect(typeof ctx.perception).toBe("object");
    expect(typeof ctx.leaguePerception).toBe("object");
    expect(ctx.memory).toBe(oyakata.memory);
  });

  it("returns AIContext without oyakata/memory when oyakata is omitted", () => {
    const heya = createHeyaFixture("heya-1");
    const world = createWorldFixture({
      heyas: new Map([["heya-1", heya]]),
      playerHeyaId: "heya-1",
    });

    const ctx = buildAIContext(world, "heya-1");

    expect(ctx.oyakata).toBeUndefined();
    expect(ctx.memory).toBeUndefined();
    expect(typeof ctx.perception).toBe("object");
    expect(typeof ctx.leaguePerception).toBe("object");
  });

  it("satisfies the AIContext interface at compile time", () => {
    const world = createWorldFixture();
    const ctx: AIContext = buildAIContext(world, "nonexistent");
    expect(ctx.heyaId).toBe("nonexistent");
  });
});
