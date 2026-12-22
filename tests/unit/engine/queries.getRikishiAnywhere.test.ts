import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getRikishiAnywhere,
  getRetiredRikishiSummary,
  loadFullRikishiRecord,
} from "@/engine/core/queries";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { opfsArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { resetMockFileSystem } from "@tests/setup/index";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import { retiredSummary as makeSummary } from "../../helpers/retiredSummary";
import type { Rikishi } from "@/engine/types/rikishi";
import { assertDefined } from "@tests/helpers/assertions";

describe("getRikishiAnywhere with RetiredRikishiSummary", () => {
  it("returns Rikishi for active rikishi", () => {
    const rikishi = createRikishiFixture("r-active");
    const world = createWorldFixture();
    world.rikishi.set("r-active", rikishi);

    const result = getRikishiAnywhere(world, "r-active");
    expect(assertDefined(result).id).toBe("r-active");
  });

  it("returns Rikishi for unconverted retired rikishi", () => {
    const rikishi = createRikishiFixture("r-retired", { isRetired: true });
    const world = createWorldFixture();
    world.historicalRikishi = new Map([["r-retired", rikishi]]);

    const result = getRikishiAnywhere(world, "r-retired");
    expect(assertDefined(result).id).toBe("r-retired");
  });

  it("returns RetiredRikishiSummary for converted retired rikishi", () => {
    const summary = makeSummary("r-converted");
    const world = createWorldFixture();
    world.historicalRikishi = new Map([["r-converted", summary]]);

    const result = getRikishiAnywhere(world, "r-converted");
    expect(assertDefined(result).id).toBe("r-converted");
    // Should be the summary (has isSummary)
    const resultDef = assertDefined(result);
    expect("isSummary" in resultDef && resultDef.isSummary).toBe(true);
  });

  it("returns undefined for unknown id", () => {
    const world = createWorldFixture();
    const result = getRikishiAnywhere(world, "r-unknown");
    expect(result).toBeUndefined();
  });
});

describe("getRetiredRikishiSummary helper", () => {
  it("returns summary or undefined", () => {
    const summary = makeSummary("r-sum");
    const fullRikishi = createRikishiFixture("r-full", { isRetired: true });

    const world = createWorldFixture();
    world.historicalRikishi = new Map<string, Rikishi | RetiredRikishiSummary>([
      ["r-sum", summary],
      ["r-full", fullRikishi],
    ]);

    const found = assertDefined(getRetiredRikishiSummary(world, "r-sum"));
    expect(found.careerWins).toBe(100);
    expect(getRetiredRikishiSummary(world, "r-full")).toBeUndefined();
    expect(getRetiredRikishiSummary(world, "r-unknown")).toBeUndefined();
  });
});

describe("loadFullRikishiRecord helper", () => {
  beforeEach(() => {
    resetMockFileSystem();
    opfsArchiveService.clearCache();
    vi.restoreAllMocks();
  });

  it("loads from cold storage", async () => {
    const rikishi = createRikishiFixture("r-load-test", { careerWins: 333 });
    await opfsArchiveService.archiveFullRikishiRecord("r-load-test", rikishi);

    const loaded = await loadFullRikishiRecord("r-load-test");
    expect(loaded).not.toBeNull();
    expect(loaded!.id).toBe("r-load-test");
    expect(loaded!.careerWins).toBe(333);
  });

  it("returns null for unknown id", async () => {
    const loaded = await loadFullRikishiRecord("r-unknown");
    expect(loaded).toBeNull();
  });
});
