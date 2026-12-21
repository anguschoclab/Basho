import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { logger } from "@/engine/utils/Logger";
import { safeCall } from "@/engine/utils/safe";
import { applyOyakataCreationConfig } from "@/engine/generation/applyOyakataConfig";
import { generateGovernanceHeadline } from "@/engine/media/MediaEventService";
import { advanceDays } from "@/engine/tick/tickDaily";
import { interpolate } from "@/engine/bard/BardEngine";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

describe("logging migration to Logger", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logger.clearHistory();
    logger.setLevel("debug");
    warnSpy = vi.spyOn(logger, "warn");
    errorSpy = vi.spyOn(logger, "error");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("safe.ts", () => {
    it("routes recovery warning through logger.warn with context 'safeCall'", () => {
      safeCall(() => {
        throw new Error("boom");
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const [message, context, err] = warnSpy.mock.calls[0];
      expect(message).toBe("Recovered from error in secondary system");
      expect(context).toBe("safeCall");
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toBe("boom");
    });

    it("does not call console.warn directly", () => {
      const consoleWarnSpy = vi.spyOn(console, "warn");
      safeCall(() => {
        throw new Error("boom");
      });
      // Logger internally calls console.warn, but with formatted prefix
      // The key check: console.warn is called by Logger, not by safe.ts directly
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      // The call should include the [safeCall] prefix, not raw "Recovered"
      const callArg = consoleWarnSpy.mock.calls[0][0];
      expect(callArg).toContain("[safeCall]");
      expect(callArg).not.toBe("Recovered from error in secondary system:");
    });
  });

  describe("applyOyakataConfig.ts", () => {
    it("routes 'Heya not found' through logger.warn with context 'applyOyakataCreationConfig'", () => {
      const world = makeMockWorld();
      applyOyakataCreationConfig(world, "nonexistent-heya", {
        backstoryId: "former_ozeki",
        name: "Test",
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Heya not found"),
        "applyOyakataCreationConfig",
        undefined
      );
    });

    it("routes 'Unknown backstoryId' through logger.warn", () => {
      const world = makeMockWorld();
      const heya = makeMockHeya("h-player", { oyakataId: "oy-player" });
      world.heyas.set("h-player", heya);
      world.oyakata.set("oy-player", mockOyakata("oy-player", { heyaId: "h-player" }));
      applyOyakataCreationConfig(world, "h-player", {
        backstoryId: "nonexistent",
        name: "Test",
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Unknown backstoryId"),
        "applyOyakataCreationConfig",
        undefined
      );
    });
  });

  describe("MediaEventService.ts", () => {
    it("does not call console.log directly for governance headline", () => {
      const consoleLogSpy = vi.spyOn(console, "log");
      const world = makeMockWorld({
        mediaState: {
          version: "1.0.0",
          headlines: [],
          mediaHeat: {},
          heyaPressure: {},
          bashoStreaks: {},
          streakHeadlinesFired: {},
          promoWatchFired: {},
          retirementWatchFired: {},
          titleRaceDayFired: {},
          injuryWithdrawalFired: {},
          mediaHeatHistory: {},
          absenceAnnouncements: [],
        },
      } as Partial<WorldState>);
      world.heyas.set("h1", makeMockHeya("h1"));

      generateGovernanceHeadline({
        world,
        heyaId: "h1",
        templatePath: "institutional.welfare.watch_headline",
      });

      // The debug console.log should have been removed
      const mediaLogCall = consoleLogSpy.mock.calls.find(
        (call) =>
          typeof call[0] === "string" &&
          call[0].includes("MediaService: Generated Governance Headline")
      );
      expect(mediaLogCall).toBeUndefined();
    });
  });

  describe("tickDaily.ts", () => {
    it("routes advanceDays cap warning through logger.warn with context 'advanceDays'", () => {
      const world = makeMockWorld({ dayIndexGlobal: 0 });
      advanceDays(world, 9999);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("exceeds MAX_DAYS_ADVANCE"),
        "advanceDays",
        undefined
      );
    });
  });

  describe("BardEngine.ts", () => {
    it("routes missing token warning through logger.warn with context 'BardEngine'", () => {
      interpolate("Hello %MISSING_TOKEN%", {});
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Missing token"),
        "BardEngine",
        undefined
      );
    });
  });
});
