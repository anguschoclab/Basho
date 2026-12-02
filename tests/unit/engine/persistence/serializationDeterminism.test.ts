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
import { SerializationService } from "@/engine/persistence/SerializationService";
import { parseSave, stringifySave } from "@/engine/persistence/collectionCodec";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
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
