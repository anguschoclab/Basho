import { describe, it, expect } from "vitest";
import {
  ensurePersonaForOyakata,
  getManagerPersona,
} from "@/engine/npc/personas/NPCPersonaService";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";

function makeOyakataWithoutPersona(): Oyakata {
  return mockOyakata("o1", {
    heyaId: "h1",
    archetype: "nurturer",
    traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
    // quirks and managerFlags intentionally undefined
  });
}

describe("Bug R: ensurePersonaForOyakata does not mutate input oyakata", () => {
  it("returns persona data without mutating the original oyakata", () => {
    const world = makeMockWorld();
    const oyakata = makeOyakataWithoutPersona();
    const originalQuirks = oyakata.quirks;
    const originalFlags = oyakata.managerFlags;

    const result = ensurePersonaForOyakata(world, oyakata);

    // Original oyakata should NOT be mutated
    expect(oyakata.quirks).toBe(originalQuirks);
    expect(oyakata.managerFlags).toBe(originalFlags);

    // Result should have quirks and managerFlags
    expect(Array.isArray(result.quirks)).toBe(true);
    expect(result.quirks.length).toBeGreaterThan(0);
    expect(typeof result.managerFlags.welfareHawk).toBe("boolean");
    expect(typeof result.managerFlags.disciplineHawk).toBe("boolean");
    expect(typeof result.managerFlags.publicityHawk).toBe("boolean");
    expect(typeof result.managerFlags.nepotist).toBe("boolean");
  });

  it("returns existing quirks without regenerating when already set", () => {
    const world = makeMockWorld();
    const oyakata = makeOyakataWithoutPersona();
    const existingQuirks = ["Old-School Stickler", "Gambler's Instinct"];
    const existingFlags = {
      welfareHawk: true,
      disciplineHawk: false,
      publicityHawk: false,
      nepotist: false,
    };
    oyakata.quirks = existingQuirks;
    oyakata.managerFlags = existingFlags;

    const result = ensurePersonaForOyakata(world, oyakata);

    expect(result.quirks).toBe(existingQuirks);
    expect(result.managerFlags).toBe(existingFlags);
  });
});

describe("getManagerPersona — styleBias is a valid StyleBias value", () => {
  it("returns a styleBias that is one of oshi/yotsu/neutral", () => {
    const heya = makeMockHeya("h1", { oyakataId: "o1", rikishiIds: ["r1", "r2"] });
    const oyakata: Oyakata = mockOyakata("o1", {
      heyaId: "h1",
      archetype: "nurturer",
      traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
    });

    const r1 = mockRikishi("r1", { heyaId: "h1", style: "oshi" });
    const r2 = mockRikishi("r2", { heyaId: "h1", style: "oshi" });

    const world = makeMockWorld({
      heyas: new Map([["h1", heya]]),
      oyakata: new Map([["o1", oyakata]]),
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
    });

    const persona = getManagerPersona(world, "h1");
    expect(["oshi", "yotsu", "neutral"]).toContain(persona.styleBias);
  });
});
