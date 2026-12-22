import { describe, it, expect } from "vitest";
import { foundStable } from "@/engine/generation/WorldFactory";
import { rngForWorld } from "@/engine/core/rng";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { FOUNDING_SEED_FUNDS, HEYA_COUNT_CAP } from "@/constants/engine/economic";

describe("foundStable", () => {
  it("creates a heya with deterministic HY-prefixed id, seed funds, new stature, empty roster", () => {
    const world = createWorldFixture({
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
      oyakata: new Map([["oy-1", createOyakataFixture("oy-1", { name: "TestOyakata", heyaId: "heya-1" })]]),
    });

    const rng = rngForWorld(world, "found", "t");
    const result = foundStable(world, "oy-1", "Newyama", rng);

    expect(result).not.toBeNull();
    const { heya } = result!;
    expect(heya.id).toMatch(/^HY-/);
    expect(heya.funds).toBe(FOUNDING_SEED_FUNDS);
    expect(heya.statureBand).toBe("new");
    expect(heya.prestigeBand).toBe("modest");
    expect(heya.rikishiIds).toEqual([]);
    expect(heya.oyakataId).toBe("oy-1");
    expect(heya.name).toBe("Newyama");
  });

  it("is deterministic across two calls with the same seed", () => {
    const world = createWorldFixture({
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
      oyakata: new Map([["oy-1", createOyakataFixture("oy-1", { name: "TestOyakata", heyaId: "heya-1" })]]),
    });

    const rng1 = rngForWorld(world, "found", "t");
    const rng2 = rngForWorld(world, "found", "t");
    const a = foundStable(world, "oy-1", "Newyama", rng1);
    const b = foundStable(world, "oy-1", "Newyama", rng2);

    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a!.heya.id).toBe(b!.heya.id);
    expect(a!.heya.name).toBe(b!.heya.name);
  });

  it("inherits the parent stable's ichimon and records the branch link", () => {
    const parent = createHeyaFixture("heya-parent", { ichimon: "Takasago" as const });
    const world = createWorldFixture({
      heyas: new Map([["heya-parent", parent]]),
      oyakata: new Map([
        ["oy-1", createOyakataFixture("oy-1", { name: "TestOyakata", heyaId: "heya-parent" })],
      ]),
    });

    const rng = rngForWorld(world, "found", "t");
    const result = foundStable(world, "oy-1", "Branchbeya", rng, {
      parentHeyaId: "heya-parent",
    });

    expect(result).not.toBeNull();
    expect(result!.heya.ichimon).toBe("Takasago");
    expect(result!.heya.branchedFromHeyaId).toBe("heya-parent");
  });

  it("keeps a random ichimon when the parent has none", () => {
    const parent = createHeyaFixture("heya-parent");
    delete (parent as { ichimon?: string }).ichimon;
    const world = createWorldFixture({
      heyas: new Map([["heya-parent", parent]]),
      oyakata: new Map([
        ["oy-1", createOyakataFixture("oy-1", { name: "TestOyakata", heyaId: "heya-parent" })],
      ]),
    });

    const rng = rngForWorld(world, "found", "t");
    const result = foundStable(world, "oy-1", "Branchbeya", rng, {
      parentHeyaId: "heya-parent",
    });

    expect(result).not.toBeNull();
    expect(typeof result!.heya.ichimon).toBe("string");
    expect(result!.heya.branchedFromHeyaId).toBe("heya-parent");
  });

  it("returns null when world.heyas.size >= HEYA_COUNT_CAP", () => {
    const heyas = new Map();
    for (let i = 0; i < HEYA_COUNT_CAP; i++) {
      heyas.set(`filler-${i}`, createHeyaFixture(`filler-${i}`));
    }
    const world = createWorldFixture({
      heyas,
      oyakata: new Map([["oy-1", createOyakataFixture("oy-1", { name: "TestOyakata", heyaId: "filler-0" })]]),
    });

    const rng = rngForWorld(world, "found", "t");
    const result = foundStable(world, "oy-1", "Newyama", rng);

    expect(result).toBeNull();
  });
});
