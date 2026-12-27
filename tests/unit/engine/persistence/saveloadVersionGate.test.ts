/**
 * D25 save-version gate ordering pin.
 *
 * A 1.27.0-and-older save may contain legacy out-of-band momentum on the
 * corrupt scale. The zero-backcompat contract is that such saves die at the
 * VERSION gate with the standard unsupported-save error — they must never
 * reach codec deserialization, where the misleading momentum-range error
 * would misdiagnose the failure. This test proves the ordering behaviorally:
 * a structurally valid 1.27.0 envelope whose world payload is deliberately
 * codec-corrupt must return null WITHOUT deserializeWorld ever running.
 *
 * Pre-bump red: while 1.27.0 is still CURRENT_SAVE_VERSION the migration
 * gate passes through and the deserialize spy IS invoked.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { loadGame, importSave } from "@/engine/persistence/saveload";
import { SaveSlotService } from "@/engine/persistence/SaveSlotService";
import { SerializationService } from "@/engine/persistence/SerializationService";
import {
  setStorageProvider,
  resetStorageProvider,
  type IStorageProvider,
} from "@/engine/persistence/storageProvider";

function memoryStorage(): IStorageProvider {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

/** Structurally valid 1.27.0 envelope — codec-corrupt world payload inside. */
function corrupt127Payload(): string {
  return JSON.stringify({
    version: "1.27.0",
    createdAtISO: "2025-01-01T00:00:00Z",
    lastSavedAtISO: "2025-06-01T00:00:00Z",
    world: {
      seed: "d25-ordering",
      year: 2025,
      week: 1,
      // rikishi/heyas plain objects pass the hollow-world guard; the rikishi
      // entry itself is codec-corrupt (no valid decode exists for it).
      rikishi: { r1: { rank: "bogus_rank", momentum: 50 } },
      heyas: {},
    },
  });
}

afterEach(() => {
  resetStorageProvider();
  vi.restoreAllMocks();
});

describe("save version gate fires before codec deserialization (D25)", () => {
  it("loadGame returns null for a 1.27.0 save without invoking deserializeWorld", () => {
    const storage = memoryStorage();
    setStorageProvider(storage);
    storage.setItem(SaveSlotService.toSlotKey("slot_1"), corrupt127Payload());
    const spy = vi.spyOn(SerializationService, "deserializeWorld");
    const result = loadGame("slot_1");
    expect(result).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it("importSave returns null for a 1.27.0 file without invoking deserializeWorld", async () => {
    setStorageProvider(memoryStorage());
    const spy = vi.spyOn(SerializationService, "deserializeWorld");
    const file = new File([corrupt127Payload()], "save.json", { type: "application/json" });
    const result = await importSave(file);
    expect(result).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});
