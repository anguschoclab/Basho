import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { saveGame, loadGame, importSave, exportSave } from "@/engine/persistence/saveload";
import { MAX_SAVE_BYTES, parseSave } from "@/engine/persistence/collectionCodec";
import {
  setStorageProvider,
  resetStorageProvider,
  type IStorageProvider,
} from "@/engine/persistence/storageProvider";
import { stubFileForSizeGate } from "@tests/helpers/utils/domStubs";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { MigrationService } from "@/engine/persistence/MigrationService";
import { CURRENT_SAVE_VERSION } from "@/engine/types/save";
import { logger } from "@/engine/utils/Logger";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// Note: runArchivalPruning was removed from the save path.
// Retired-rikishi summarization now happens at year-end in SimulationRunner.
vi.mock("@/engine/history/archival", () => ({
  runRetiredRikishiSummarization: vi.fn(() => ({
    metadata: { source: "runRetiredRikishiSummarization", timestamp: 0 },
  })),
}));

vi.mock("@/engine/persistence/SerializationService", () => ({
  SerializationService: {
    serializeWorld: vi.fn((world) => world),
    deserializeWorld: vi.fn((serialized) => serialized),
  },
}));

// Hoisted mock handle — assertions reference it directly instead of
// extracting MigrationService.migrateSave unbound.
const migrateSaveMock = vi.hoisted(() => vi.fn());
vi.mock("@/engine/persistence/MigrationService", async () => {
  const { CURRENT_SAVE_VERSION } = await import("@/engine/types/save");
  migrateSaveMock.mockImplementation((save) => {
    if (save.version !== CURRENT_SAVE_VERSION) {
      throw new Error(`Save version ${save.version} is no longer supported`);
    }
    return {
      save,
      context: { fromVersion: save.version, toVersion: CURRENT_SAVE_VERSION, logs: [] },
    };
  });
  return {
    MigrationService: {
      migrateSave: migrateSaveMock,
    },
  };
});

// Mock storage helper
function createMockStorage(throwOnSet = false, throwOnGet = false): IStorageProvider {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => {
      if (throwOnGet) throw new Error("Storage read failed");
      return store[key] || null;
    },
    setItem: (key: string, value: string) => {
      if (throwOnSet) throw new Error("Storage write failed");
      store[key] = value;
    },
    removeItem: (key: string) => {
      store = Object.fromEntries(Object.entries(store).filter(([k]) => k !== key));
    },
    key: (index: number) => Object.keys(store)[index] || null,
    get length() {
      return Object.keys(store).length;
    },
  };
}

describe("saveload - saveGame error paths", () => {
  beforeEach(() => {
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
  });

  it("returns false when storage provider is null", () => {
    const world = createWorldFixture();
    const result = saveGame(world, "slot_1");
    expect(result).toBe(false);
  });

  it("returns false and logs error when storage.setItem throws", () => {
    const world = createWorldFixture();
    const mockStorage = createMockStorage(true, false);
    setStorageProvider(mockStorage);

    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = saveGame(world, "slot_1");

    expect(result).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to save game"),
      "SaveLoad",
      undefined
    );

    errorSpy.mockRestore();
  });

  it("returns false and logs error when JSON.stringify throws (circular reference)", () => {
    const world = createWorldFixture();
    // Create circular reference
    (world as { circular?: unknown }).circular = world;

    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = saveGame(world, "slot_1");

    expect(result).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to save game"),
      "SaveLoad",
      undefined
    );

    errorSpy.mockRestore();
  });

  it("returns false and logs error when SerializationService.serializeWorld throws", () => {
    const world = createWorldFixture();
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    (SerializationService.serializeWorld as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error("Serialization failed");
    });

    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = saveGame(world, "slot_1");

    expect(result).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to save game"),
      "SaveLoad",
      undefined
    );

    errorSpy.mockRestore();
  });

  it("returns true on successful save", () => {
    const world = createWorldFixture();
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    // Reset mocks to default behavior
    (SerializationService.serializeWorld as ReturnType<typeof vi.fn>).mockReturnValue(
      malformedInput<ReturnType<typeof SerializationService.serializeWorld>>(
        { seed: world.seed, year: world.year, week: world.week },
        "module mock: saveGame only needs a truthy serialized payload for the storage write"
      )
    );

    const result = saveGame(world, "slot_1");

    expect(result).toBe(true);
    expect(mockStorage.length).toBeGreaterThan(0);
  });
});

describe("saveload - loadGame error paths", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
    vi.restoreAllMocks();
  });

  it("returns null when storage provider is null", () => {
    const result = loadGame("slot_1");
    expect(result).toBe(null);
  });

  it("returns null and logs error when storage.getItem throws", () => {
    const mockStorage = createMockStorage(false, true);
    setStorageProvider(mockStorage);

    const consoleErrorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = loadGame("slot_1");

    expect(result).toBe(null);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    const [message, context, err] = consoleErrorSpy.mock.calls[0];
    expect(message).toBe("Failed to load game");
    expect(context).toBe("SaveLoad");
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Storage read failed");

    consoleErrorSpy.mockRestore();
  });

  it("returns null and logs error when JSON.parse throws (malformed JSON)", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    // Store invalid JSON
    mockStorage.setItem("basho_save_slot_1", "{ invalid json }");

    const consoleErrorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = loadGame("slot_1");

    expect(result).toBe(null);
    // Strict parse rejects malformed saves loudly — silent swallowing is how
    // corrupt saves masqueraded as "no save present".
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    const [message, context, err] = consoleErrorSpy.mock.calls[0];
    expect(message).toBe("Failed to load game");
    expect(context).toBe("SaveLoad");
    expect(err).toBeInstanceOf(SyntaxError);

    consoleErrorSpy.mockRestore();
  });

  it("returns null and logs error when SerializationService.deserializeWorld throws", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    // Store valid save structure
    const validSave = {
      version: CURRENT_SAVE_VERSION,
      world: { seed: "test", year: 2025, week: 1, rikishi: {}, heyas: {} },
    };
    mockStorage.setItem("basho_save_slot_1", JSON.stringify(validSave));

    (SerializationService.deserializeWorld as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error("Deserialization failed");
    });

    const consoleErrorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = loadGame("slot_1");

    expect(result).toBe(null);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    const [message, context, err] = consoleErrorSpy.mock.calls[0];
    expect(message).toBe("Failed to load game");
    expect(context).toBe("SaveLoad");
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Deserialization failed");

    consoleErrorSpy.mockRestore();
  });

  it("returns null for invalid save structure (missing version/world)", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    // Store invalid save structure
    const invalidSave = { foo: "bar" };
    mockStorage.setItem("basho_save_slot_1", JSON.stringify(invalidSave));

    const consoleErrorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = loadGame("slot_1");

    expect(result).toBe(null);
    // No error log expected for invalid structure (graceful handling)
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });

  it("returns null when storage.getItem returns null (save does not exist)", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const result = loadGame("slot_1");

    expect(result).toBe(null);
  });

  it("returns WorldState on successful load", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const mockWorld = createWorldFixture();
    const validSave = {
      version: CURRENT_SAVE_VERSION,
      world: mockWorld,
    };
    mockStorage.setItem("basho_save_slot_1", JSON.stringify(validSave));

    (SerializationService.deserializeWorld as ReturnType<typeof vi.fn>).mockReturnValue(mockWorld);

    const result = loadGame("slot_1");

    expect(result).not.toBeNull();
    expect(result).toBe(mockWorld);
  });
});

describe("saveload - migration persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
    vi.restoreAllMocks();
  });

  it("rejects a prior-version save without rewriting or deserializing it", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const mockWorld = createWorldFixture();
    const legacySave = {
      version: "1.0.0",
      createdAtISO: "2025-01-01T00:00:00Z",
      lastSavedAtISO: "2025-06-01T00:00:00Z",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: mockWorld,
    };
    const originalJson = JSON.stringify(legacySave);
    mockStorage.setItem("basho_save_slot_1", originalJson);

    const result = loadGame("slot_1");

    expect(result).toBeNull();
    expect(mockStorage.getItem("basho_save_slot_1")).toBe(originalJson);
    expect(SerializationService.deserializeWorld).not.toHaveBeenCalled();
  });

  it("does not overwrite storage when loading an already-current save", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const mockWorld = createWorldFixture();
    const currentSave = {
      version: CURRENT_SAVE_VERSION,
      createdAtISO: "2025-01-01T00:00:00Z",
      lastSavedAtISO: "2025-06-01T00:00:00Z",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: mockWorld,
    };
    const key = "basho_save_slot_1";
    const originalJson = JSON.stringify(currentSave);
    mockStorage.setItem(key, originalJson);

    (SerializationService.deserializeWorld as ReturnType<typeof vi.fn>).mockReturnValue(mockWorld);
    migrateSaveMock.mockReturnValue({
      save: currentSave,
      context: { fromVersion: CURRENT_SAVE_VERSION, toVersion: CURRENT_SAVE_VERSION, logs: [] },
    });

    const setItemSpy = vi.spyOn(mockStorage, "setItem");

    loadGame("slot_1");

    // setItem should not have been called to write back the save (no migration needed)
    const writeBackCall = setItemSpy.mock.calls.find(([k]) => k === key);
    expect(writeBackCall).toBeUndefined();
  });

  it("returns null for a save with an unknown version", () => {
    const mockStorage = createMockStorage(false, false);
    setStorageProvider(mockStorage);

    const badSave = {
      version: "0.9.0",
      world: { seed: "test", year: 2025, week: 1, rikishi: {}, heyas: {} },
    };
    mockStorage.setItem("basho_save_slot_1", JSON.stringify(badSave));

    const result = loadGame("slot_1");
    expect(result).toBe(null);
  });
});

// ── V18-B06 — exportSave must produce a .json filename ──────────────────────
// saveload.ts:158-167 uses the `filename` param verbatim; the only production
// caller (useSaveLoadState.ts:120) passes "Manual Save" — the downloaded file
// is literally named `Manual Save` with no extension.
describe("saveload - exportSave filename", () => {
  beforeEach(() => {
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
  });

  it("appends .json to a caller-provided base name", () => {
    const world = createWorldFixture();
    const { filename } = exportSave(world, "Manual Save");
    expect(filename).toMatch(/\.json$/i);
  });

  it("keeps the default filename's .json suffix", () => {
    const world = createWorldFixture();
    const { filename } = exportSave(world);
    expect(filename).toMatch(/\.json$/i);
  });
});

describe("saveload - importSave migration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
    vi.restoreAllMocks();
  });

  it("runs migration on an imported 1.0.0 save and returns a valid WorldState", async () => {
    const mockWorld = createWorldFixture();
    const legacySave = {
      version: "1.0.0",
      createdAtISO: "2025-01-01T00:00:00Z",
      lastSavedAtISO: "2025-06-01T00:00:00Z",
      ruleset: { banzukeAlgorithm: "slot_fill_v1", kimariteRegistryVersion: "82_official_v1" },
      world: mockWorld,
    };

    const file = new File([JSON.stringify(legacySave)], "save.json", { type: "application/json" });

    (SerializationService.deserializeWorld as ReturnType<typeof vi.fn>).mockReturnValue(mockWorld);
    migrateSaveMock.mockReturnValue({
      save: { ...legacySave, version: CURRENT_SAVE_VERSION },
      context: { fromVersion: "1.0.0", toVersion: CURRENT_SAVE_VERSION, logs: ["migrated"] },
    });

    const result = await importSave(file);
    expect(result).not.toBeNull();
    expect(result).toBe(mockWorld);
    expect(migrateSaveMock).toHaveBeenCalledTimes(1);
  });
});

// ── CWE-400 — import/parse boundaries must reject oversized payloads ────────
// file.text() buffers the entire payload and JSON.parse multiplies that
// several-fold, so an unbounded import is a memory-exhaustion vector.
describe("saveload - oversized input rejection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStorageProvider();
  });

  afterEach(() => {
    resetStorageProvider();
    vi.restoreAllMocks();
  });

  it("rejects an oversized save file without reading its contents", async () => {
    // Stub only the File shape importSave touches — no need to allocate a
    // real multi-MB payload in a unit test.
    const textSpy = vi.fn();
    const oversized = stubFileForSizeGate({ size: MAX_SAVE_BYTES + 1, text: textSpy });

    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const result = await importSave(oversized);

    expect(result).toBeNull();
    expect(textSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("rejects a file whose size is not a finite number", async () => {
    const textSpy = vi.fn();
    const bogus = stubFileForSizeGate({ size: Number.NaN, text: textSpy });

    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const result = await importSave(bogus);

    expect(result).toBeNull();
    expect(textSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("parseSave throws on save text exceeding the size limit", () => {
    const oversized = "x".repeat(MAX_SAVE_BYTES + 1);
    expect(() => parseSave(oversized)).toThrow("exceeds maximum supported size");
  });
});
