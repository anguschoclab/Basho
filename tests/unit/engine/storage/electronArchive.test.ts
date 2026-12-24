/**
 * electronArchive.test.ts
 *
 * Tests for ElectronArchiveService.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ElectronArchiveService } from "@/engine/persistence/storage/electronArchive";
import { mockElectronAPI, clearElectronMock } from "@tests/helpers/utils/electronMocks";
import { logger } from "@/engine/utils/Logger";
import type { BoutResult, BashoResult } from "@/engine/types/basho";
import type { AlmanacSnapshot } from "@/engine/almanac/types";

describe("ElectronArchiveService", () => {
  let service: ElectronArchiveService;
  let mocks: ReturnType<typeof mockElectronAPI>;

  const mockBoutResult: BoutResult = {
    boutId: "bout-1",
    winner: "east",
    winnerRikishiId: "r1",
    loserRikishiId: "r2",
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "migi-yotsu",
    tachiaiWinner: "east",
    duration: 12.5,
    upset: false,
    kenshoEnvelopes: 0,
    log: [],
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
  };

  const mockAwards: BashoResult[] = [
    {
      id: "award-1",
      year: 2024,
      bashoNumber: 1,
      bashoName: "hatsu",
      yusho: "r1",
      junYusho: ["r2"],
      prizes: {
        yushoAmount: 1000000,

        specialPrizes: 200000,
      },
    },
  ];

  const mockSnapshot: AlmanacSnapshot = {
    year: 2024,
    bashoNumber: 1,
    bashoName: "hatsu",
    makuuchiSummary: {
      totalBouts: 120,
      avgWins: 7.5,
      injuryCount: 2,
    },
    promotions: [],
    demotions: [],
    retirements: [],
  };

  beforeEach(() => {
    mocks = mockElectronAPI();
    service = new ElectronArchiveService();
  });

  afterEach(() => {
    clearElectronMock();
    vi.restoreAllMocks();
  });

  describe("constructor / initBaseDir", () => {
    it("should call appPath.getPath and fs.mkdir in Electron", async () => {
      // Flush microtasks so initBaseDir completes
      await Promise.resolve();

      expect(mocks.appPath.getPath).toHaveBeenCalledTimes(1);
      expect(mocks.appPath.getPath).toHaveBeenCalledWith("userData");
      expect(mocks.fs.mkdir).toHaveBeenCalledWith("/fake/userData/archives", true);
    });

    it("should not call fs or appPath in web build", () => {
      clearElectronMock();
      // No window.__ELECTRON__ set
      const freshMocks = mockElectronAPI();
      // Override __ELECTRON__ to false — set the flag on the existing window
      // rather than replacing the global (window is a non-configurable
      // getter under vitest's vmThreads pool).
      const win = globalThis;
      Reflect.set(win, "__ELECTRON__", false);
      Reflect.set(win, "electronCustom", freshMocks.electronCustom);

      service = new ElectronArchiveService();

      // Positive control from the beforeEach: the same constructor in
      // electron mode DID hit these APIs — the negatives below are web-mode
      // gating, not a constructor that never touches the archive path at all.
      expect(mocks.appPath.getPath).toHaveBeenCalled();
      expect(freshMocks.appPath.getPath).not.toHaveBeenCalled();
      expect(freshMocks.fs.mkdir).not.toHaveBeenCalled();
    });
  });

  describe("isSupported", () => {
    it("returns true in Electron", () => {
      expect(service.isSupported()).toBe(true);
    });

    it("returns false in web build", () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      expect(service.isSupported()).toBe(false);
    });
  });

  describe("archiveBoutLog", () => {
    it("creates directory and writes JSON in Electron", async () => {
      await service.archiveBoutLog(2024, "bout-1", mockBoutResult);

      expect(mocks.fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/bouts"),
        true
      );
      expect(mocks.fs.writeFile).toHaveBeenCalledTimes(1);
      const [filePath, content] = mocks.fs.writeFile.mock.calls[0];
      expect(filePath).toContain("season_2024/bouts/bout-1.json");
      expect(content).toBe(JSON.stringify(mockBoutResult, null, 2));
    });

    it("logs warning and returns early in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "bout-1", mockBoutResult);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      expect(mocks.fs.writeFile).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("logs error when ensureDir fails", async () => {
      const testError1 = new Error("EACCES: permission denied");
      mocks.fs.mkdir.mockRejectedValue(testError1);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "bout-1", mockBoutResult);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive bout log for season 2024, bout bout-1",
        "ElectronArchive",
        testError1
      );
      expect(mocks.fs.writeFile).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("logs error when writeFile fails", async () => {
      const testError2 = new Error("ENOSPC: no space left");
      mocks.fs.writeFile.mockRejectedValue(testError2);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveBoutLog(2024, "bout-1", mockBoutResult);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive bout log for season 2024, bout bout-1",
        "ElectronArchive",
        testError2
      );
      errorSpy.mockRestore();
    });
  });

  describe("retrieveBoutLog", () => {
    it("reads and parses BoutResult in Electron", async () => {
      mocks.fs.readFile.mockResolvedValue(JSON.stringify(mockBoutResult));

      const result = await service.retrieveBoutLog(2024, "bout-1");

      expect(mocks.fs.readFile).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/bouts/bout-1.json")
      );
      expect(result).toEqual(mockBoutResult);
    });

    it("returns null when file not found", async () => {
      mocks.fs.readFile.mockResolvedValue(null);

      const result = await service.retrieveBoutLog(2024, "bout-1");

      expect(result).toBeNull();
    });

    it("logs warning and returns null in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const result = service.retrieveBoutLog(2024, "bout-1");

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      await expect(result).resolves.toBeNull();
      warnSpy.mockRestore();
    });
  });

  describe("archiveGazette", () => {
    it("creates directory and writes markdown in Electron", async () => {
      const markdown = "# Gazette Week 1\n\nTest content.";
      await service.archiveGazette(2024, 1, markdown);

      expect(mocks.fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/gazettes"),
        true
      );
      expect(mocks.fs.writeFile).toHaveBeenCalledTimes(1);
      const [filePath, content] = mocks.fs.writeFile.mock.calls[0];
      expect(filePath).toContain("season_2024/gazettes/1.md");
      expect(content).toBe(markdown);
    });

    it("logs warning and returns early in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      await service.archiveGazette(2024, 1, "# Test");

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      warnSpy.mockRestore();
    });

    it("logs error when ensureDir fails", async () => {
      const testError3 = new Error("EACCES: permission denied");
      mocks.fs.mkdir.mockRejectedValue(testError3);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveGazette(2024, 1, "# Test");

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive gazette for season 2024, week 1",
        "ElectronArchive",
        testError3
      );
      expect(mocks.fs.writeFile).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("logs error when writeFile fails", async () => {
      const testError4 = new Error("ENOSPC: no space left");
      mocks.fs.writeFile.mockRejectedValue(testError4);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveGazette(2024, 1, "# Test");

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive gazette for season 2024, week 1",
        "ElectronArchive",
        testError4
      );
      errorSpy.mockRestore();
    });
  });

  describe("retrieveGazette", () => {
    it("reads and returns markdown in Electron", async () => {
      const markdown = "# Gazette\n\nContent";
      mocks.fs.readFile.mockResolvedValue(markdown);

      const result = await service.retrieveGazette(2024, 1);

      expect(mocks.fs.readFile).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/gazettes/1.md")
      );
      expect(result).toBe(markdown);
    });

    it("logs warning and returns null in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const result = service.retrieveGazette(2024, 1);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      await expect(result).resolves.toBeNull();
      warnSpy.mockRestore();
    });
  });

  describe("getArchivedBoutIdsForSeason", () => {
    it("returns bout IDs with .json stripped in Electron", async () => {
      mocks.fs.readDir.mockResolvedValue(["bout-1.json", "bout-2.json"]);

      const result = await service.getArchivedBoutIdsForSeason(2024);

      expect(mocks.fs.readDir).toHaveBeenCalledWith(expect.stringContaining("season_2024/bouts"));
      expect(result).toEqual(["bout-1", "bout-2"]);
    });

    it("returns empty array when readDir fails", async () => {
      const testError5 = new Error("ENOENT");
      mocks.fs.readDir.mockRejectedValue(testError5);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      const result = await service.getArchivedBoutIdsForSeason(2024);

      expect(result).toEqual([]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to get archived bout IDs for season 2024",
        "ElectronArchive",
        testError5
      );
      errorSpy.mockRestore();
    });

    it("logs warning and returns empty array in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const result = service.getArchivedBoutIdsForSeason(2024);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      await expect(result).resolves.toEqual([]);
      warnSpy.mockRestore();
    });
  });

  describe("archiveAwards", () => {
    it("creates directory and writes awards JSON in Electron", async () => {
      await service.archiveAwards(2024, mockAwards);

      expect(mocks.fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/awards"),
        true
      );
      expect(mocks.fs.writeFile).toHaveBeenCalledTimes(1);
      const [filePath, content] = mocks.fs.writeFile.mock.calls[0];
      expect(filePath).toContain("season_2024/awards/awards.json");
      expect(content).toBe(JSON.stringify(mockAwards, null, 2));
    });

    it("logs warning and returns early in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      await service.archiveAwards(2024, mockAwards);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      warnSpy.mockRestore();
    });

    it("logs error when ensureDir fails", async () => {
      const testError6 = new Error("EACCES: permission denied");
      mocks.fs.mkdir.mockRejectedValue(testError6);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveAwards(2024, mockAwards);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive awards for season 2024",
        "ElectronArchive",
        testError6
      );
      expect(mocks.fs.writeFile).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("logs error when writeFile fails", async () => {
      const testError7 = new Error("ENOSPC: no space left");
      mocks.fs.writeFile.mockRejectedValue(testError7);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveAwards(2024, mockAwards);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive awards for season 2024",
        "ElectronArchive",
        testError7
      );
      errorSpy.mockRestore();
    });
  });

  describe("retrieveAwards", () => {
    it("reads and parses awards in Electron", async () => {
      mocks.fs.readFile.mockResolvedValue(JSON.stringify(mockAwards));

      const result = await service.retrieveAwards(2024);

      expect(mocks.fs.readFile).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/awards/awards.json")
      );
      expect(result).toEqual(mockAwards);
    });

    it("returns empty array when file not found", async () => {
      mocks.fs.readFile.mockResolvedValue(null);

      const result = await service.retrieveAwards(2024);

      expect(result).toEqual([]);
    });

    it("logs warning and returns empty array in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const result = service.retrieveAwards(2024);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      await expect(result).resolves.toEqual([]);
      warnSpy.mockRestore();
    });
  });

  describe("archiveBanzuke", () => {
    it("creates directory and writes snapshot JSON in Electron", async () => {
      await service.archiveBanzuke(2024, 1, mockSnapshot);

      expect(mocks.fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/banzuke"),
        true
      );
      expect(mocks.fs.writeFile).toHaveBeenCalledTimes(1);
      const [filePath, content] = mocks.fs.writeFile.mock.calls[0];
      expect(filePath).toContain("season_2024/banzuke/1.json");
      expect(content).toBe(JSON.stringify(mockSnapshot, null, 2));
    });

    it("logs warning and returns early in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      await service.archiveBanzuke(2024, 1, mockSnapshot);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      warnSpy.mockRestore();
    });

    it("logs error when ensureDir fails", async () => {
      const testError8 = new Error("EACCES: permission denied");
      mocks.fs.mkdir.mockRejectedValue(testError8);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveBanzuke(2024, 1, mockSnapshot);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive banzuke for season 2024, basho 1",
        "ElectronArchive",
        testError8
      );
      expect(mocks.fs.writeFile).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("logs error when writeFile fails", async () => {
      const testError9 = new Error("ENOSPC: no space left");
      mocks.fs.writeFile.mockRejectedValue(testError9);
      const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      await service.archiveBanzuke(2024, 1, mockSnapshot);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to archive banzuke for season 2024, basho 1",
        "ElectronArchive",
        testError9
      );
      errorSpy.mockRestore();
    });
  });

  describe("retrieveBanzuke", () => {
    it("reads and parses AlmanacSnapshot in Electron", async () => {
      mocks.fs.readFile.mockResolvedValue(JSON.stringify(mockSnapshot));

      const result = await service.retrieveBanzuke(2024, 1);

      expect(mocks.fs.readFile).toHaveBeenCalledWith(
        expect.stringContaining("season_2024/banzuke/1.json")
      );
      expect(result).toEqual(mockSnapshot);
    });

    it("returns null when file not found", async () => {
      mocks.fs.readFile.mockResolvedValue(null);

      const result = await service.retrieveBanzuke(2024, 1);

      expect(result).toBeNull();
    });

    it("logs warning and returns null in web build", async () => {
      clearElectronMock();
      service = new ElectronArchiveService();
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const result = service.retrieveBanzuke(2024, 1);

      expect(warnSpy).toHaveBeenCalledWith(
        "ElectronArchiveService not available in web build",
        "ElectronArchive",
        undefined
      );
      await expect(result).resolves.toBeNull();
      warnSpy.mockRestore();
    });
  });
});
