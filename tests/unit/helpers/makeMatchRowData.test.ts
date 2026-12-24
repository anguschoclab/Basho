import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { REPO_ROOT } from "@tests/helpers/fsScan";
import { makeMatchRowData } from "@tests/helpers/utils/makeMatchRowData";
import type { MatchRowData } from "@/components/basho/boutCardTypes";

/**
 * Contract tests for the canonical makeMatchRowData fixture.
 *
 * The fixture replaces per-file sparse literals closed out with
 * `as unknown as MatchRowData` double-casts (the type-erasure tail tracked
 * in docs/audit/test-type-erasure-floor.md). These contracts pin what those
 * casts used to hide: required-key presence, east/west identity consistency,
 * override semantics, and enum honesty (heatBand must be a real
 * RivalryHeatBand or null — the migrated literals carried a nonexistent
 * "cold" value that only survived behind the cast).
 */
describe("makeMatchRowData contract", () => {
  it("produces every required MatchRowData key", () => {
    const match = makeMatchRowData();

    for (const key of [
      "eastRikishiId",
      "westRikishiId",
      "east",
      "west",
      "h2h",
      "rivalry",
      "heatBand",
      "isPlayerBout",
      "h2hCommentary",
    ] as const) {
      expect(match, `missing MatchRowData.${key}`).toHaveProperty(key);
    }
  });

  it("types as MatchRowData without any cast in the helper itself", () => {
    // Compile-time half: this assignment only typechecks if the helper's
    // declared return type is genuinely MatchRowData.
    const typed: MatchRowData = makeMatchRowData();
    expect(typed).toBeTruthy();

    // Source half: the whole point of the fixture is eliminating erasure —
    // a terminal `as unknown as` / `as MatchRowData` inside the helper would
    // reintroduce exactly the dishonesty it exists to remove.
    const source = readFileSync(
      join(REPO_ROOT, "tests/helpers/utils/makeMatchRowData.ts"),
      "utf-8"
    );
    // Strip comments before scanning — the helper's doc comment legitimately
    // names the anti-pattern it eliminates ("as unknown as MatchRowData");
    // the scan must only catch actual code occurrences.
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "");
    expect(code).not.toMatch(/as unknown/);
    expect(code).not.toMatch(/as MatchRowData/);
  });

  it("east/west identity is consistent by default", () => {
    const match = makeMatchRowData();

    expect(match.eastRikishiId).toBe(match.east.id);
    expect(match.westRikishiId).toBe(match.west.id);
    expect(match.east.id).not.toBe(match.west.id);
  });

  it("east/west UIRikishi shapes are complete presenter DTOs", () => {
    const match = makeMatchRowData();

    // Spot-pin keys deep in the UIRikishi sub-DTO shape — sparse literals
    // never carried these, and components read through them.
    for (const side of [match.east, match.west] as const) {
      expect(side.shikona).toBeTruthy();
      expect(side.style).toBeTruthy();
      expect(side.division).toBeTruthy();
      expect(side.perceivedStats).toBeTruthy();
      expect(typeof side.currentBashoWins).toBe("number");
    }
  });

  it("heatBand is null or a canonical RivalryHeatBand — never an invented value", () => {
    const match = makeMatchRowData();
    const CANONICAL = ["legendary", "fierce", "heated", "simmering", "dormant"];

    expect(match.heatBand === null || CANONICAL.includes(match.heatBand)).toBe(true);
    // The migrated literals carried "cold" — a value from the deleted
    // parallel scale that silently rendered nothing behind the cast.
    expect(match.heatBand).not.toBe("cold");
  });

  it("shallow overrides apply", () => {
    const match = makeMatchRowData({
      boutId: "bout-custom",
      isPlayerBout: false,
      h2hCommentary: "A storied pairing",
      result: { winner: "east", kimariteName: "yorikiri" },
    });

    expect(match.boutId).toBe("bout-custom");
    expect(match.isPlayerBout).toBe(false);
    expect(match.h2hCommentary).toBe("A storied pairing");
    expect(match.result?.winner).toBe("east");
    // Untouched keys keep defaults.
    expect(match.h2h).toEqual(makeMatchRowData().h2h);
  });

  it("overriding east without eastRikishiId keeps identity consistent", () => {
    const custom = { ...makeMatchRowData().east, id: "custom-east" };
    const match = makeMatchRowData({ east: custom });

    expect(match.east.id).toBe("custom-east");
    expect(match.eastRikishiId).toBe("custom-east");
    // West untouched.
    expect(match.westRikishiId).toBe(match.west.id);
  });

  it("explicit eastRikishiId override wins over auto-sync", () => {
    const custom = { ...makeMatchRowData().east, id: "custom-east" };
    const match = makeMatchRowData({ east: custom, eastRikishiId: "explicit-id" });

    expect(match.eastRikishiId).toBe("explicit-id");
  });
});
