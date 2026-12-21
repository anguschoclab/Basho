import { describe, it, expect } from "vitest";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { AIContext } from "@/engine/npc/types";

describe("buildAIContext — return shape (Step 2 regression)", () => {
  it("returns an AIContext with all required fields populated", () => {
    const heya = mockHeya("heya-1");
    const oyakata = MockFactory.createOyakata("oy-1", { heyaId: "heya-1" });
    const rikishi = mockRikishi("r-1", { heyaId: "heya-1" });
    const world = makeMockWorld({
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
    expect(ctx.oyakata?.traits).toEqual({
      ambition: 50,
      patience: 50,
      risk: 50,
      tradition: 50,
      compassion: 50,
    });
    expect(typeof ctx.perception).toBe("object");
    expect(typeof ctx.leaguePerception).toBe("object");
    expect(ctx.memory).toBe(oyakata.memory);
  });

  it("returns AIContext without oyakata/memory when oyakata is omitted", () => {
    const heya = mockHeya("heya-1");
    const world = makeMockWorld({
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
    const world = makeMockWorld();
    const ctx: AIContext = buildAIContext(world, "nonexistent");
    expect(ctx.heyaId).toBe("nonexistent");
  });
});
