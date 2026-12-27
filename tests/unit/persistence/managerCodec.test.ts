/**
 * managerCodec.test.ts — L1 red-test gate for the canonical-manager persistence
 * contract (plan-d4440296c7a233a4 §3 C1c, §4 L1).
 *
 * Binding contracts pinned here:
 *  1. Round-trip serialization preserves all 16 traits, rivalrySensitivity,
 *     and typed quirks exactly.
 *  2. Decode rejects out-of-range trait values (1.5) and untyped quirk ids.
 *  3. The legacy 5-trait shape (ambition/patience/risk/tradition/compassion)
 *     fails decode — strict shape versioning, zero back-compat.
 *  4. Save version "1.27.0" load rejects with the documented rejection
 *     message after the D25 momentum-canonicalization bump to "1.28.0".
 */
import { describe, it, expect } from "vitest";
import { oyakataCodec } from "@/engine/persistence/codec/entities";
import { MigrationService } from "@/engine/persistence/MigrationService";
import { CURRENT_SAVE_VERSION } from "@/engine/types/save";
import type { SaveGame, SaveVersion } from "@/engine/types/save";
import type { Oyakata } from "@/engine/types/oyakata";

function canonicalTraits() {
  return {
    riskTolerance: 0.5,
    patience: 0.5,
    pipelineBias: 0.5,
    starBias: 0.5,
    recoveryBias: 0.5,
    identityRigidity: 0.5,
    financeDiscipline: 0.5,
    facilityAmbition: 0.5,
    scoutingConfidence: 0.5,
    upsideChasing: 0.5,
    varianceAversion: 0.5,
    loyalty: 0.5,
    foreignSlotAggression: 0.5,
    dualCitizenPreference: 0.5,
    governanceDeference: 0.5,
    welfareSensitivity: 0.5,
  };
}

function canonicalOyakata(overrides: Record<string, unknown> = {}): Oyakata {
  return {
    id: "oya-1",
    heyaId: "heya-1",
    name: "Test Oyakata",
    shikona: "Testsho",
    age: 55,
    archetype: "strategist",
    traits: canonicalTraits(),
    rivalrySensitivity: 0.5,
    quirks: ["old_school_stickler"],
    mood: "content",
    yearsInCharge: 5,
    tenure: {
      startedYear: 2020,
      startedWeek: 3,
      bashoServed: 10,
      championships: 1,
      sekitoriProduced: 2,
      sanyakuProduced: 1,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
    ...overrides,
  } as unknown as Oyakata;
}

describe("oyakataCodec — canonical manager schema round-trip", () => {
  it("round-trips all 16 traits, rivalrySensitivity, and quirks exactly", () => {
    const original = canonicalOyakata({
      traits: {
        riskTolerance: 0.913,
        patience: 0.024,
        pipelineBias: 0.456,
        starBias: 0.789,
        recoveryBias: 0.111,
        identityRigidity: 0.222,
        financeDiscipline: 0.333,
        facilityAmbition: 0.444,
        scoutingConfidence: 0.555,
        upsideChasing: 0.666,
        varianceAversion: 0.777,
        loyalty: 0.888,
        foreignSlotAggression: 0.999,
        dualCitizenPreference: 0.123,
        governanceDeference: 0.234,
        welfareSensitivity: 0.345,
      },
      rivalrySensitivity: 0.87,
      quirks: ["gamblers_instinct", "sleeper_scout"],
    });
    const encoded = oyakataCodec.encode(original, "oyakata");
    const decoded = oyakataCodec.decode(encoded, "oyakata") as Oyakata;
    expect(decoded.traits).toEqual(original.traits);
    expect(decoded.rivalrySensitivity).toBe(original.rivalrySensitivity);
    expect(decoded.quirks).toEqual(original.quirks);
    expect(decoded.tenure?.startedWeek).toBe(3);
  });

  it("round-trips cognitionState kernel bookkeeping through the opaque memory channel (C6/C7 persistence)", () => {
    const original = canonicalOyakata();
    (original as { memory?: unknown }).memory = {
      week: 40,
      cognitionState: {
        nextReviewWeek: 43,
        spendingPosture: "consolidation",
        decliningRunwayStreak: 2,
        portfolioLog: [
          {
            week: 40,
            year: 2026,
            heyaId: "heya-1",
            oyakataId: "oya-1",
            selected: [],
            deferred: [{ intentId: "buy_myoseki:heya-1", reason: "cooldown" }],
            vetoed: [],
            reserveFloorYen: 12_000_000,
            rotationSkipped: false,
            correlationId: "heya-1:2026:40",
          },
        ],
        lastPostures: {
          "trainingIntensity:heya": { intentId: "training_intensity:high", weekChanged: 38, reevaluatedScore: 55 },
        },
      },
    };
    const encoded = oyakataCodec.encode(original, "oyakata");
    const decoded = oyakataCodec.decode(encoded, "oyakata") as Oyakata;
    const cs = decoded.memory?.cognitionState;
    if (!cs) throw new Error("cognitionState must survive the codec round-trip");
    expect(cs.nextReviewWeek).toBe(43);
    expect(cs.spendingPosture).toBe("consolidation");
    expect(cs.decliningRunwayStreak).toBe(2);
    expect(cs.portfolioLog).toHaveLength(1);
    expect(cs.portfolioLog[0].reserveFloorYen).toBe(12_000_000);
    expect(cs.portfolioLog[0].correlationId).toBe("heya-1:2026:40");
    expect(cs.lastPostures["trainingIntensity:heya"].weekChanged).toBe(38);
  });

  it("rejects decode of an out-of-range trait (1.5)", () => {
    const encoded = oyakataCodec.encode(canonicalOyakata(), "oyakata") as Record<string, unknown>;
    const traits = { ...(encoded.traits as Record<string, unknown>), riskTolerance: 1.5 };
    expect(() => oyakataCodec.decode({ ...encoded, traits }, "oyakata")).toThrow();
  });

  it("rejects decode of a negative trait (-0.1)", () => {
    const encoded = oyakataCodec.encode(canonicalOyakata(), "oyakata") as Record<string, unknown>;
    const traits = { ...(encoded.traits as Record<string, unknown>), patience: -0.1 };
    expect(() => oyakataCodec.decode({ ...encoded, traits }, "oyakata")).toThrow();
  });

  it("rejects decode of an untyped quirk id", () => {
    const encoded = oyakataCodec.encode(canonicalOyakata(), "oyakata") as Record<string, unknown>;
    expect(() =>
      oyakataCodec.decode({ ...encoded, quirks: ["not_a_real_quirk"] }, "oyakata")
    ).toThrow();
  });

  it("rejects decode of the legacy 5-trait shape (zero back-compat)", () => {
    const legacyShape = {
      id: "oya-legacy",
      heyaId: "heya-1",
      name: "Legacy Oyakata",
      shikona: "Legacysho",
      age: 55,
      archetype: "traditionalist",
      traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      yearsInCharge: 5,
    };
    expect(() => oyakataCodec.decode(legacyShape, "oyakata")).toThrow();
  });

  it("rejects decode when the legacy managerFlags key is present", () => {
    const encoded = oyakataCodec.encode(canonicalOyakata(), "oyakata") as Record<string, unknown>;
    expect(() =>
      oyakataCodec.decode(
        { ...encoded, managerFlags: { welfareHawk: true } },
        "oyakata"
      )
    ).toThrow();
  });
});

describe("save version bump — 1.26.0 rejected with documented message", () => {
  function makeMinimalSave(version: SaveVersion): SaveGame {
    return {
      version,
      createdAtISO: "2025-01-01T00:00:00Z",
      lastSavedAtISO: "2025-06-01T00:00:00Z",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: { seed: "test-seed" },
    } as unknown as SaveGame;
  }

  it("CURRENT_SAVE_VERSION is 1.28.0 after the D25 momentum-canonicalization bump", () => {
    expect(CURRENT_SAVE_VERSION).toBe("1.28.0");
  });

  it("a 1.27.0 save rejects with the documented no-longer-supported message", () => {
    const save = makeMinimalSave("1.27.0" as SaveVersion);
    expect(() => MigrationService.migrateSave(save)).toThrow(
      "Save version 1.27.0 is no longer supported — start a new game (current: 1.28.0)."
    );
  });

  it("a current-version save passes through unchanged", () => {
    const save = makeMinimalSave(CURRENT_SAVE_VERSION);
    expect(MigrationService.migrateSave(save).save).toBe(save);
  });
});
