import { describe, it, expect, vi, beforeEach } from "vitest";
import { ArchiveConflictError, OPFSArchiveService } from "@/engine/persistence/storage/opfsArchive";

/**
 * SEAM DOCUMENTED: OPFS directory handles are browser-native objects that cannot
 * be constructed in Node. Each test supplies only the surface the archive
 * service actually consumes (getFileHandle/values/…); this factory centralizes
 * the single boundary conversion instead of scattering `as unknown as` casts.
 */
function asFileSystemDirectoryHandle(surface: unknown): FileSystemDirectoryHandle {
  return surface as FileSystemDirectoryHandle;
}

describe("OPFSArchiveService core functionality", () => {
  let service: OPFSArchiveService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    service = new OPFSArchiveService();
    Object.defineProperty(globalThis, "navigator", {
      value: { storage: { getDirectory: vi.fn() } },
      writable: true,
      configurable: true,
    });
  });

  describe("archiveBoutLog", () => {
    it("writes JSON to season_{N}/bouts/{boutId}.json", async () => {
      const writable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              const err = new Error("NotFoundError") as Error & { name: string };
              err.name = "NotFoundError";
              throw err;
            }
            return { createWritable: vi.fn().mockResolvedValue(writable) };
          }),
      };
      const getDirSpy = vi
        .spyOn(service, "getDirectoryPath")
        .mockResolvedValue(asFileSystemDirectoryHandle(mockDir));

      const boutData = {
        boutId: "b1",
        winner: "east",
        winnerRikishiId: "r1",
        loserRikishiId: "r2",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "migi",
        tachiaiWinner: "east",
        duration: 10,
        upset: false,
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        log: [],
      };
      await service.archiveBoutLog(2024, "b1", boutData);

      expect(getDirSpy).toHaveBeenCalledWith(["season_2024", "bouts"], { throwOnError: true });
      expect(mockDir.getFileHandle).toHaveBeenCalledWith("b1.json", { create: false });
      expect(mockDir.getFileHandle).toHaveBeenCalledWith("b1.json", { create: true });
      expect(writable.write).toHaveBeenCalledWith(JSON.stringify(boutData));
      expect(writable.close).toHaveBeenCalledTimes(1);
      // close must follow the write — closing first would drop the content.
      expect(writable.write.mock.invocationCallOrder[0]).toBeLessThan(
        writable.close.mock.invocationCallOrder[0]
      );
    });

    it("throws ArchiveConflictError if file already exists", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue({ name: "existing" }),
      };
      const getDirSpy1 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      await expect(service.archiveBoutLog(2024, "b1", {})).rejects.toBeInstanceOf(
        ArchiveConflictError
      );
    });

    it("bubbles up unexpected errors from file existence check", async () => {
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              const err = new Error("UnknownError") as Error & { name: string };
              err.name = "UnknownError";
              throw err;
            }
            return {
              createWritable: vi.fn().mockResolvedValue({ write: vi.fn(), close: vi.fn() }),
            };
          }),
      };
      const getDirSpy2 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      await expect(service.archiveBoutLog(2024, "b1", {})).rejects.toThrow("UnknownError");
    });

    it("bubbles up DOMException errors from file existence check", async () => {
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              throw new DOMException("Security error", "SecurityError");
            }
            return {
              createWritable: vi.fn().mockResolvedValue({ write: vi.fn(), close: vi.fn() }),
            };
          }),
      };
      const getDirSpy3 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      await expect(service.archiveBoutLog(2024, "b1", {})).rejects.toThrow(DOMException);
    });

    it("ignores non-Error/non-DOMException throws from file existence check (fallback behavior)", async () => {
      const writable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              throw "Some arbitrary primitive error string";
            }
            return { createWritable: vi.fn().mockResolvedValue(writable) };
          }),
      };
      const getDirSpy4 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      // Should fall through the catch block and write the file
      await service.archiveBoutLog(2024, "b1", {});
      expect(writable.write).toHaveBeenCalledWith(JSON.stringify({}));
    });

    it("handles quota errors gracefully via handleQuotaError", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              const err = new Error("NotFoundError") as Error & { name: string };
              err.name = "NotFoundError";
              throw err;
            }
            return { createWritable: vi.fn().mockRejectedValue(quotaError) };
          }),
      };
      const getDirSpy5 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "b1", {});
      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("returns early when getDirectoryPath returns null", async () => {
      const getDirSpy6 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      await service.archiveBoutLog(2024, "b1", {});

      // Should complete without error and not attempt any file operations
      expect(getDirSpy6).toHaveBeenCalledWith(["season_2024", "bouts"], {
        throwOnError: true,
      });
    });
  });

  describe("retrieveBoutLog", () => {
    it("returns parsed BoutResult for valid data", async () => {
      const validBout = {
        boutId: "b1",
        winner: "east",
        winnerRikishiId: "r1",
        loserRikishiId: "r2",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "migi",
        tachiaiWinner: "east",
        duration: 10,
        upset: false,
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        log: [],
      };
      const mockFileHandle = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue(JSON.stringify(validBout)),
        }),
      };
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue(mockFileHandle),
      };
      const getDirSpy7 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveBoutLog(2024, "b1");
      expect(result).toEqual(validBout);
    });

    it("returns null for missing files", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockImplementation(async () => {
          const err = new Error("NotFoundError") as Error & { name: string };
          err.name = "NotFoundError";
          throw err;
        }),
      };
      const getDirSpy8 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveBoutLog(2024, "missing");
      expect(result).toBeNull();
    });

    it("returns null and logs error on unexpected read failures", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockRejectedValue(new Error("Disk read error")),
      };
      const getDirSpy9 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await service.retrieveBoutLog(2024, "b1");
      expect(result).toBeNull();
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[OPFS] Error reading bout log b1: Disk read error",
        ""
      );
      consoleErrorSpy.mockRestore();
    });

    it("returns null when validation fails (malformed bout data)", async () => {
      const mockFileHandle = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('{"invalid":"data"}'),
        }),
      };
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue(mockFileHandle),
      };
      const getDirSpy10 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveBoutLog(2024, "b1");
      expect(result).toBeNull();
    });

    it("returns null when getDirectoryPath returns null", async () => {
      const getDirSpy11 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      const result = await service.retrieveBoutLog(2024, "b1");
      expect(result).toBeNull();
      expect(getDirSpy11).toHaveBeenCalledWith(["season_2024", "bouts"]);
    });
  });

  describe("getArchivedBoutIdsForSeason", () => {
    it("returns all .json filenames stripped of extension", async () => {
      async function* values() {
        yield { kind: "file", name: "b1.json" } as FileSystemHandle;
        yield { kind: "file", name: "b2.json" } as FileSystemHandle;
        yield { kind: "directory", name: "subfolder" } as FileSystemHandle;
        yield { kind: "file", name: "not-json.txt" } as FileSystemHandle;
      }
      const mockDir = {
        values: vi.fn().mockReturnValue(values()),
      };
      const getDirSpy12 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.getArchivedBoutIdsForSeason(2024);
      expect(result).toEqual(["b1", "b2"]);
    });

    it("returns empty array when directory is missing", async () => {
      const getDirSpy13 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      const result = await service.getArchivedBoutIdsForSeason(2024);
      expect(result).toEqual([]);
    });

    it("handles async iterator errors gracefully", async () => {
      async function values() {
        throw new Error("Iterator broken");
      }
      const mockDir = {
        values: vi.fn().mockReturnValue(values()),
      };
      const getDirSpy14 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await service.getArchivedBoutIdsForSeason(2024);
      expect(result).toEqual([]);
      consoleErrorSpy.mockRestore();
    });
  });

  describe("archiveGazette", () => {
    it("writes markdown to season_{N}/gazettes/week_{W}.md", async () => {
      const writable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writable) }),
      };
      const getDirSpy = vi
        .spyOn(service, "getDirectoryPath")
        .mockResolvedValue(asFileSystemDirectoryHandle(mockDir));

      await service.archiveGazette(2024, 3, "# Week 3 Gazette");

      expect(getDirSpy).toHaveBeenCalledWith(["season_2024", "gazettes"], { throwOnError: true });
      expect(mockDir.getFileHandle).toHaveBeenCalledWith("week_3.md", { create: true });
      expect(writable.write).toHaveBeenCalledWith("# Week 3 Gazette");
      expect(writable.close).toHaveBeenCalledTimes(1);
      expect(writable.write.mock.invocationCallOrder[0]).toBeLessThan(
        writable.close.mock.invocationCallOrder[0]
      );
    });

    it("handles quota errors gracefully", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockRejectedValue(quotaError) }),
      };
      const getDirSpy15 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveGazette(2024, 1, "test");
      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("returns early when getDirectoryPath returns null", async () => {
      const getDirSpy16 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      await service.archiveGazette(2024, 1, "# Test");

      expect(getDirSpy16).toHaveBeenCalledWith(["season_2024", "gazettes"], {
        throwOnError: true,
      });
    });
  });

  describe("retrieveGazette", () => {
    it("returns markdown string for existing file", async () => {
      const mockFileHandle = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue("# Gazette Content"),
        }),
      };
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue(mockFileHandle),
      };
      const getDirSpy17 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveGazette(2024, 3);
      expect(result).toBe("# Gazette Content");
    });

    it("returns null for missing files", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockImplementation(async () => {
          const err = new Error("NotFoundError") as Error & { name: string };
          err.name = "NotFoundError";
          throw err;
        }),
      };
      const getDirSpy18 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveGazette(2024, 99);
      expect(result).toBeNull();
    });

    it("returns null and logs error on unexpected read failures", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockRejectedValue(new Error("Disk read error")),
      };
      const getDirSpy19 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await service.retrieveGazette(2024, 1);
      expect(result).toBeNull();
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[OPFS] Error reading gazette S2024W1: Disk read error",
        ""
      );
      consoleErrorSpy.mockRestore();
    });

    it("returns null when getDirectoryPath returns null", async () => {
      const getDirSpy20 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      const result = await service.retrieveGazette(2024, 1);
      expect(result).toBeNull();
      expect(getDirSpy20).toHaveBeenCalledWith(["season_2024", "gazettes"]);
    });
  });

  describe("archiveAwards", () => {
    it("writes JSON to season_{N}/awards.json", async () => {
      const writable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writable) }),
      };
      const getDirSpy = vi
        .spyOn(service, "getDirectoryPath")
        .mockResolvedValue(asFileSystemDirectoryHandle(mockDir));

      const awards = [
        {
          id: "a1",
          year: 2024,
          bashoNumber: 1 as const,
          bashoName: "hatsu" as const,
          yusho: "r1",
          junYusho: [],
          prizes: { yushoAmount: 100, specialPrizes: 20 },
        },
      ];
      await service.archiveAwards(2024, awards);

      expect(getDirSpy).toHaveBeenCalledWith(["season_2024"], { throwOnError: true });
      expect(mockDir.getFileHandle).toHaveBeenCalledWith("awards.json", { create: true });
      expect(writable.write).toHaveBeenCalledWith(JSON.stringify(awards));
      expect(writable.close).toHaveBeenCalledTimes(1);
      expect(writable.write.mock.invocationCallOrder[0]).toBeLessThan(
        writable.close.mock.invocationCallOrder[0]
      );
    });

    it("handles quota errors gracefully", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockRejectedValue(quotaError) }),
      };
      const getDirSpy21 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveAwards(2024, []);
      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("returns early when getDirectoryPath returns null", async () => {
      const getDirSpy22 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      await service.archiveAwards(2024, []);

      expect(getDirSpy22).toHaveBeenCalledWith(["season_2024"], {
        throwOnError: true,
      });
    });
  });

  describe("retrieveAwards", () => {
    it("returns parsed BashoResult[] for valid data", async () => {
      const awards = [
        {
          id: "a1",
          year: 2024,
          bashoNumber: 1 as const,
          bashoName: "hatsu" as const,
          yusho: "r1",
          junYusho: [],
          prizes: { yushoAmount: 100, specialPrizes: 20 },
        },
      ];
      const mockFileHandle = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue(JSON.stringify(awards)),
        }),
      };
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue(mockFileHandle),
      };
      const getDirSpy23 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveAwards(2024);
      expect(result).toEqual(awards);
    });

    it("returns empty array for missing files", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockImplementation(async () => {
          const err = new Error("NotFoundError") as Error & { name: string };
          err.name = "NotFoundError";
          throw err;
        }),
      };
      const getDirSpy24 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveAwards(2024);
      expect(result).toEqual([]);
    });

    it("returns empty array when getDirectoryPath returns null", async () => {
      const getDirSpy25 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      const result = await service.retrieveAwards(2024);
      expect(result).toEqual([]);
      expect(getDirSpy25).toHaveBeenCalledWith(["season_2024"]);
    });
  });

  describe("archiveBanzuke", () => {
    it("writes JSON to season_{N}/banzuke/basho_{N}.json", async () => {
      const writable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writable) }),
      };
      const getDirSpy = vi
        .spyOn(service, "getDirectoryPath")
        .mockResolvedValue(asFileSystemDirectoryHandle(mockDir));

      const snapshot = {
        year: 2024,
        bashoNumber: 1 as const,
        bashoName: "hatsu" as const,
        makuuchiSummary: { totalBouts: 100, avgWins: 8, injuryCount: 2 },
        promotions: [],
        demotions: [],
        retirements: [],
      };
      await service.archiveBanzuke(2024, 1, snapshot);

      expect(getDirSpy).toHaveBeenCalledWith(["season_2024", "banzuke"], { throwOnError: true });
      expect(mockDir.getFileHandle).toHaveBeenCalledWith("basho_1.json", { create: true });
      expect(writable.write).toHaveBeenCalledWith(JSON.stringify(snapshot));
      expect(writable.close).toHaveBeenCalledTimes(1);
      expect(writable.write.mock.invocationCallOrder[0]).toBeLessThan(
        writable.close.mock.invocationCallOrder[0]
      );
    });

    it("handles quota errors gracefully", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockResolvedValue({ createWritable: vi.fn().mockRejectedValue(quotaError) }),
      };
      const getDirSpy26 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveBanzuke(2024, 1, {
        year: 2024,
        bashoNumber: 1,
        bashoName: "hatsu",
        makuuchiSummary: { totalBouts: 0, avgWins: 0, injuryCount: 0 },
        promotions: [],
        demotions: [],
        retirements: [],
      });
      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("returns early when getDirectoryPath returns null", async () => {
      const getDirSpy27 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      await service.archiveBanzuke(2024, 1, {
        year: 2024,
        bashoNumber: 1,
        bashoName: "hatsu",
        makuuchiSummary: { totalBouts: 0, avgWins: 0, injuryCount: 0 },
        promotions: [],
        demotions: [],
        retirements: [],
      });

      expect(getDirSpy27).toHaveBeenCalledWith(["season_2024", "banzuke"], {
        throwOnError: true,
      });
    });
  });

  describe("retrieveBanzuke", () => {
    it("returns parsed AlmanacSnapshot for valid data", async () => {
      const snapshot = {
        year: 2024,
        bashoNumber: 1 as const,
        bashoName: "hatsu" as const,
        makuuchiSummary: { totalBouts: 100, avgWins: 8, injuryCount: 2 },
        promotions: [],
        demotions: [],
        retirements: [],
      };
      const mockFileHandle = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue(JSON.stringify(snapshot)),
        }),
      };
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue(mockFileHandle),
      };
      const getDirSpy28 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveBanzuke(2024, 1);
      expect(result).toEqual(snapshot);
    });

    it("returns null for missing files", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockImplementation(async () => {
          const err = new Error("NotFoundError") as Error & { name: string };
          err.name = "NotFoundError";
          throw err;
        }),
      };
      const getDirSpy29 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const result = await service.retrieveBanzuke(2024, 99);
      expect(result).toBeNull();
    });

    it("returns null when getDirectoryPath returns null", async () => {
      const getDirSpy30 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(null);

      const result = await service.retrieveBanzuke(2024, 1);
      expect(result).toBeNull();
      expect(getDirSpy30).toHaveBeenCalledWith(["season_2024", "banzuke"]);
    });
  });

  describe("write queue / concurrency", () => {
    it("serializes concurrent archiveBoutLog calls for the same bout", async () => {
      const writes: string[] = [];
      let fileExists = false;
      const writable = {
        write: vi.fn().mockImplementation(async (data: string) => {
          writes.push(data);
          fileExists = true;
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockDir = {
        getFileHandle: vi
          .fn()
          .mockImplementation(async (_name: string, opts?: { create?: boolean }) => {
            if (opts?.create === false) {
              if (fileExists) {
                return { createWritable: vi.fn().mockResolvedValue(writable) };
              }
              const err = new Error("NotFoundError") as Error & { name: string };
              err.name = "NotFoundError";
              throw err;
            }
            return { createWritable: vi.fn().mockResolvedValue(writable) };
          }),
      };
      const getDirSpy31 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      const data1 = {
        boutId: "b1",
        seq: 1,
        winner: "east",
        winnerRikishiId: "r1",
        loserRikishiId: "r2",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "migi",
        tachiaiWinner: "east",
        duration: 10,
        upset: false,
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        log: [],
      };
      const data2 = {
        boutId: "b1",
        seq: 2,
        winner: "east",
        winnerRikishiId: "r1",
        loserRikishiId: "r2",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "migi",
        tachiaiWinner: "east",
        duration: 10,
        upset: false,
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        log: [],
      };

      let firstError: unknown = null;
      let secondError: unknown = null;

      await Promise.all([
        service.archiveBoutLog(2024, "b1", data1).catch((e) => {
          firstError = e;
        }),
        service.archiveBoutLog(2024, "b1", data2).catch((e) => {
          secondError = e;
        }),
      ]);

      // One should succeed (write the file), the other should hit a conflict.
      expect(writes.length).toBe(1);
      const oneSucceeded = firstError === null || secondError === null;
      const oneConflicted =
        firstError instanceof ArchiveConflictError || secondError instanceof ArchiveConflictError;
      expect(oneSucceeded).toBe(true);
      expect(oneConflicted).toBe(true);
    });
  });

  describe("isSupported", () => {
    it("delegates to OPFSFileSystem.isSupported", () => {
      Object.defineProperty(globalThis, "navigator", {
        value: undefined,
        writable: true,
        configurable: true,
      });
      expect(service.isSupported()).toBe(false);
    });
  });

  describe("directory creation failures", () => {
    it("archiveBoutLog: getDirectoryPath rejects with QuotaExceededError → resolves and calls handleQuotaError", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const getDirSpy32 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(quotaError);
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "b1", {});

      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("archiveBoutLog: getDirectoryPath rejects with generic Error → resolves and calls handleQuotaError", async () => {
      const genericError = new Error("Disk failure");
      const getDirSpy33 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(genericError);
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "b1", {});

      expect(handleQuotaSpy).toHaveBeenCalledWith(genericError);
    });

    it("archiveBoutLog: overwrite conflict still throws ArchiveConflictError when directory exists", async () => {
      const mockDir = {
        getFileHandle: vi.fn().mockResolvedValue({ name: "existing" }),
      };
      const getDirSpy34 = vi.spyOn(service, "getDirectoryPath").mockResolvedValue(
        asFileSystemDirectoryHandle(mockDir)
      );

      await expect(service.archiveBoutLog(2024, "b1", {})).rejects.toBeInstanceOf(
        ArchiveConflictError
      );
    });

    it("archiveGazette: getDirectoryPath rejects with QuotaExceededError → resolves and calls handleQuotaError", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const getDirSpy35 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(quotaError);
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveGazette(2024, 1, "# Test");

      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("archiveAwards: getDirectoryPath rejects with QuotaExceededError → resolves and calls handleQuotaError", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const getDirSpy36 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(quotaError);
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveAwards(2024, []);

      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("archiveBanzuke: getDirectoryPath rejects with QuotaExceededError → resolves and calls handleQuotaError", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const getDirSpy37 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(quotaError);
      const handleQuotaSpy = vi.spyOn(service, "handleQuotaError").mockImplementation(() => {});

      await service.archiveBanzuke(2024, 1, {
        year: 2024,
        bashoNumber: 1,
        bashoName: "hatsu",
        makuuchiSummary: { totalBouts: 0, avgWins: 0, injuryCount: 0 },
        promotions: [],
        demotions: [],
        retirements: [],
      });

      expect(handleQuotaSpy).toHaveBeenCalledWith(quotaError);
    });

    it("archiveBoutLog: dispatches engine:storage:quota-exceeded event when directory creation fails with quota", async () => {
      const quotaError = new DOMException("Quota exceeded", "QuotaExceededError");
      const getDirSpy38 = vi.spyOn(service, "getDirectoryPath").mockRejectedValue(quotaError);

      // Spy the existing window's dispatchEvent — the window global is a
      // non-configurable getter under vitest's vmThreads pool, so it can't
      // be replaced outright. vi.restoreAllMocks in the global setup
      // restores the spy after the test.
      const dispatchSpy = vi.spyOn(window, "dispatchEvent").mockImplementation(() => true);

      await service.archiveBoutLog(2024, "b1", {});

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const event = dispatchSpy.mock.calls[0][0] as CustomEvent;
      expect(event.type).toBe("engine:storage:quota-exceeded");
    });
  });
});
