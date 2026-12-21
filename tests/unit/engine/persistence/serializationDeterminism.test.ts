/**
 * Wave 5 persistence pins — deterministic round-trip output.
 *
 * These characterization pins must exist BEFORE the codec/sanitizer
 * refactoring they guard (the plan's test-first mandate):
 *
 * 1. Serializing the same world twice produces byte-identical output —
 *    Map iteration order can never leak into save bytes (autosave rotation
 *    and save-diff tooling depend on stable bytes).
 * 2. A serialize → deserialize → serialize round-trip is a fixed point —
 *    the second serialization is byte-identical to the first. Any field
 *    that mutates across a round-trip is either a serialization bug or an
 *    undocumented derived-field rebuild.
 */
import { describe, expect, it } from "vitest";
import { generateAvatarIdentity } from "@/engine/generation/avatarGenerator";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { parseSave, stringifySave } from "@/engine/persistence/collectionCodec";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { SaveGame } from "@/engine/types/save";
import { CURRENT_SAVE_VERSION } from "@/engine/types/save";

function fixtureSaveJson(): string {
  const world = MockFactory.createWorld();
  const save: SaveGame = {
    version: CURRENT_SAVE_VERSION,
    createdAtISO: "2026-01-01T00:00:00Z",
    lastSavedAtISO: "2026-01-01T00:00:00Z",
    ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
    world: SerializationService.serializeWorld(world),
  };
  return stringifySave(save);
}

describe("serialization determinism", () => {
  it("serializing the same world twice produces byte-identical output", () => {
    const world = MockFactory.createWorld();
    const first = stringifySave({
      version: CURRENT_SAVE_VERSION,
      createdAtISO: "t",
      lastSavedAtISO: "t",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: SerializationService.serializeWorld(world),
    });
    const second = stringifySave({
      version: CURRENT_SAVE_VERSION,
      createdAtISO: "t",
      lastSavedAtISO: "t",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: SerializationService.serializeWorld(world),
    });
    expect(second).toBe(first);
  });

  it("round-trip is a fixed point — re-serializing a loaded world reproduces the original bytes", () => {
    const originalJson = fixtureSaveJson();
    const parsed = parseSave(originalJson) as SaveGame;
    const loaded = SerializationService.deserializeWorld(parsed.world);
    expect(loaded).not.toBeNull();

    const resaved: SaveGame = {
      ...parsed,
      world: SerializationService.serializeWorld(loaded!),
    };
    const resavedJson = stringifySave(resaved);
    expect(resavedJson).toBe(originalJson);
  });

  it("Map-key ordering never depends on insertion order", () => {
    const world = MockFactory.createWorld();
    // Rebuild the rikishi map in reverse insertion order — serialized bytes
    // must be identical either way.
    const reversed = new Map([...world.rikishi.entries()].reverse());
    const shuffled = { ...world, rikishi: reversed };
    const a = stringifySave({ x: SerializationService.serializeWorld(world) });
    const b = stringifySave({ x: SerializationService.serializeWorld(shuffled) });
    expect(b).toBe(a);
  });
});

describe("scenario round-trips — critical resume state", () => {
  function roundTripBytes(world: ReturnType<typeof MockFactory.createWorld>): {
    original: string;
    resaved: string;
  } {
    const save: SaveGame = {
      version: CURRENT_SAVE_VERSION,
      createdAtISO: "t",
      lastSavedAtISO: "t",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: SerializationService.serializeWorld(world),
    };
    const original = stringifySave(save);
    const parsed = parseSave(original) as SaveGame;
    const loaded = SerializationService.deserializeWorld(parsed.world)!;
    const resaved = stringifySave({
      ...parsed,
      world: SerializationService.serializeWorld(loaded),
    });
    return { original, resaved };
  }

  it("mid-basho save — schedule, results, standings, and metrics round-trip to identical bytes", () => {
    const basho = MockFactory.createBasho({
      day: 7,
      schedule: [
        [
          {
            boutId: "bout-e1-w1-d7",
            eastRikishiId: "e1",
            westRikishiId: "w1",
            day: 7,
          },
        ],
      ],
    });
    const world = MockFactory.createWorld({ cyclePhase: "active_basho", currentBasho: basho });
    const { original, resaved } = roundTripBytes(world);
    expect(resaved).toBe(original);
  });

  it("pending decisions, chains, and scout missions round-trip to identical bytes", () => {
    const world = MockFactory.createWorld({
      pendingDecisions: [
        {
          id: "pd-1",
          type: "crisis_response",
          description: "Test decision",
          deadlineWeek: 100,
          options: [],
          required: false,
        },
      ],
      activeChains: {
        "chain-1": { chainId: "chain-1", stageIdx: 2, nextStageDueWeek: 5 },
      },
      recruitment: {
        activeScoutMissions: [
                    {
            id: "sm-1",
            heyaId: "heya-1",
            scoutStaffId: "scout-1",
            tier: "national",
            startedWeek: 1,
            returnsWeek: 4,
            costYen: 500000,
          },
        ],
      },
      economy: {},
    });
    const { original, resaved } = roundTripBytes(world);
    expect(resaved).toBe(original);
  });

  it("nested Map fields (trainingState, sparringPairs) round-trip to identical bytes", () => {
    const world = MockFactory.createWorld({
      trainingState: new Map([
        [
          "heya-1",
          {
            heyaId: "heya-1",
            activeProfile: { intensity: "intensive", focus: "power", styleBias: "neutral", recovery: "normal" },
            focusSlots: [],
          },
        ],
      ]),
      sparringPairs: new Map([
        [
          "heya-1",
          {
            heyaId: "heya-1",
            pairs: {
              "r1|r2": { key: "r1|r2", aId: "r1", bId: "r2", chemistry: "neutral", weeksActive: 1, establishedWeek: 1 },
            },
          },
        ],
      ]),
    });
    const { original, resaved } = roundTripBytes(world);
    expect(resaved).toBe(original);
  });

  it("a save with rikishi carrying full career state round-trips to identical bytes", () => {
    // A valid current-version rikishi always carries identity/seed fields —
    // generation stamps them at creation. Saves missing them are corrupt
    // (Wave 5 validation slice) — this pin covers the valid-save contract.
    const rikishi = mockRikishi("default_id", {
      shikona: "Testyama",
      debutYear: 2024,
      talentSeed: 55,
      consecutiveBashoFought: 1,
      avatarConfig: generateAvatarIdentity({ seed: "rik-test", nationality: "JP", role: "rikishi" }),
      careerHistory: [
        {
          id: "snap-1",
          bashoId: "b-2025-1",
          year: 2025,
          month: 1,
          bashoName: "hatsu",
          rank: "maegashira",
          division: "makuuchi",
          rankNumber: 5,
          side: "east",
          wins: 10,
          losses: 5,
          absences: 0,
          isYusho: false,
          isJunYusho: false,
          specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
          weight: 140,
          momentum: 0,
        },
      ],
    });
    const world = MockFactory.createWorld({
      rikishi: new Map([[rikishi.id, rikishi]]),
    });
    const { original, resaved } = roundTripBytes(world);
    expect(resaved).toBe(original);
  });
});
