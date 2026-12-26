import { describe, it, expect } from "vitest";
import {
  ensurePersonaForOyakata,
  getManagerPersona,
} from "@/engine/npc/personas/NPCPersonaService";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";

function makeOyakataWithoutPersona(): Oyakata {
  return createOyakataFixture("o1", {
    heyaId: "h1",
    archetype: "nurturer",
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
}

describe("ensurePersonaForOyakata — canonical derivation semantics (L1)", () => {
  it("returns derived persona data without mutating the original oyakata", () => {
    const world = createWorldFixture();
    const oyakata = makeOyakataWithoutPersona();
    const originalQuirks = oyakata.quirks;

    const result = ensurePersonaForOyakata(world, oyakata);

    // Original oyakata should NOT be mutated
    expect(oyakata.quirks).toBe(originalQuirks);

    // Result reflects the oyakata's immutable quirks and derived flags
    expect(result.quirks).toBe(oyakata.quirks);
    expect(typeof result.managerFlags.welfareHawk).toBe("boolean");
    expect(typeof result.managerFlags.disciplineHawk).toBe("boolean");
    expect(typeof result.managerFlags.publicityHawk).toBe("boolean");
    expect(typeof result.managerFlags.nepotist).toBe("boolean");
  });

  it("derives flags from canonical inputs per the C1 folding rules", () => {
    const world = createWorldFixture();
    const oyakata = makeOyakataWithoutPersona();
    // welfareSensitivity >= 0.70 keys welfare-hawk behavior; media_operator and
    // nepotist quirks key publicity/nepotism; governanceDeference >= 0.60 keys
    // discipline-hawk.
    oyakata.traits = {
      ...oyakata.traits,
      welfareSensitivity: 0.75,
      governanceDeference: 0.65,
    };
    oyakata.quirks = ["media_operator", "nepotist"];

    const result = ensurePersonaForOyakata(world, oyakata);

    expect(result.managerFlags.welfareHawk).toBe(true);
    expect(result.managerFlags.disciplineHawk).toBe(true);
    expect(result.managerFlags.publicityHawk).toBe(true);
    expect(result.managerFlags.nepotist).toBe(true);
  });

  it("neutral canonical inputs derive all flags false", () => {
    const world = createWorldFixture();
    const oyakata = makeOyakataWithoutPersona();
    oyakata.quirks = ["old_school_stickler"];

    const result = ensurePersonaForOyakata(world, oyakata);

    expect(result.managerFlags.welfareHawk).toBe(false);
    expect(result.managerFlags.disciplineHawk).toBe(false);
    expect(result.managerFlags.publicityHawk).toBe(false);
    expect(result.managerFlags.nepotist).toBe(false);
  });
});

describe("getManagerPersona — styleBias is a valid StyleBias value", () => {
  it("returns a styleBias that is one of oshi/yotsu/neutral", () => {
    const heya = createHeyaFixture("h1", { oyakataId: "o1", rikishiIds: ["r1", "r2"] });
    const oyakata: Oyakata = createOyakataFixture("o1", {
      heyaId: "h1",
      archetype: "nurturer",
      traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });

    const r1 = createRikishiFixture("r1", { heyaId: "h1", style: "oshi" });
    const r2 = createRikishiFixture("r2", { heyaId: "h1", style: "oshi" });

    const world = createWorldFixture({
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
