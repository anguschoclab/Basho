import { describe, it, expect } from "vitest";
import { ChronicleService } from "@/engine/simulation/ChronicleService";
import { createRikishiFixture, createWorldFixture, mockEngineEvent } from "@tests/helpers/utils/factoryCore";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import { resolveEventText } from "@/presenters/eventText";

describe("ChronicleService.finalizeReport", () => {
  it("populates biggestScandals as structured references from discipline scandal events", () => {
    // D4 phase 1 structured contract: scandal entries carry the source event's
    // type + data payload — never resolved text. Resolution (where a diagnostic
    // print site wants prose) happens through resolveEventText outside the
    // engine bundle.
    const world = createWorldFixture({ year: 2025 });
    world.narrative.events.log = [
      mockEngineEvent({
        year: 2025,
        type: "GOVERNANCE_RULING",
        category: "discipline",
        title: "Heiya scandal erupts",
        data: { incident: "scandal_reported", status: "major", heyaName: "Heiya" },
      }),
      mockEngineEvent({
        year: 2025,
        type: "GOVERNANCE_RULING",
        category: "discipline",
        title: "Minor warning",
        data: { incident: "scandal_reported", status: "minor" },
      }),
      mockEngineEvent({
        year: 2025,
        type: "MEDIA_RESPONSE",
        category: "media",
        title: "Press coverage",
        data: {},
      }),
    ];

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map(),
      2020
    );

    // Only the major/critical discipline scandal is captured — as structured
    // reference, not text.
    expect(report.biggestScandals).toHaveLength(1);
    expect(report.biggestScandals[0].type).toBe("GOVERNANCE_RULING");
    expect(report.biggestScandals[0].data).toMatchObject({
      incident: "scandal_reported",
      status: "major",
    });
  });

  it("structured scandal references resolve to display text through resolveEventText", () => {
    const world = createWorldFixture({ year: 2025 });
    world.narrative.events.log = [
      mockEngineEvent({
        year: 2025,
        type: "GOVERNANCE_RULING",
        category: "discipline",
        data: { incident: "scandal_reported", status: "critical" },
      }),
    ];

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map(),
      2020
    );

    const ref = report.biggestScandals[0];
    const resolved = resolveEventText({
      type: ref.type,
      data: ref.data,
    } as Parameters<typeof resolveEventText>[0]);
    expect(resolved.title.length).toBeGreaterThan(0);
  });

  it("populates greatestRivalries from h2h records, deduping pairs", () => {
    const a = createRikishiFixture("r-a", { shikona: "Alpha" });
    const b = createRikishiFixture("r-b", { shikona: "Beta" });
    const c = createRikishiFixture("r-c", { shikona: "Gamma" });
    a.h2h = { "r-b": { wins: 10, losses: 8, lastMatch: null, streak: 0 } };
    b.h2h = { "r-a": { wins: 8, losses: 10, lastMatch: null, streak: 0 } };
    c.h2h = { "r-a": { wins: 2, losses: 1, lastMatch: null, streak: 0 } };

    const world = createWorldFixture({
      year: 2025,
      rikishi: new Map([
        ["r-a", a],
        ["r-b", b],
        ["r-c", c],
      ]),
    });

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map(),
      2020
    );

    expect(report.greatestRivalries).toHaveLength(2);
    // Alpha–Beta (18 meetings) outranks Gamma–Alpha (3 meetings)
    expect(report.greatestRivalries[0]).toMatchObject({
      meetingCount: 18,
    });
    expect(typeof report.greatestRivalries[0].eastName).toBe("string");
    expect(report.greatestRivalries[1].meetingCount).toBe(3);
  });

  it("includes full retired rikishi h2h records from historicalRikishi", () => {
    const a = createRikishiFixture("r-a", { shikona: "Alpha" });
    const b = createRikishiFixture("r-b", { shikona: "Beta" });
    a.h2h = { "r-b": { wins: 5, losses: 5, lastMatch: null, streak: 0 } };
    b.h2h = { "r-a": { wins: 5, losses: 5, lastMatch: null, streak: 0 } };

    const world = createWorldFixture({ year: 2025 });
    world.historicalRikishi.set("r-a", a);
    world.historicalRikishi.set("r-b", b);

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map(),
      2020
    );

    expect(report.greatestRivalries).toHaveLength(1);
    expect(report.greatestRivalries[0].meetingCount).toBe(10);
  });

  it("resolves topChampions names for active and summarized retired champions", () => {
    const active = createRikishiFixture("r-active", { shikona: "Alpha" });
    active.rank = "ozeki";

    const world = createWorldFixture({
      year: 2025,
      rikishi: new Map([["r-active", active]]),
    });
    const retiredSummary: RetiredRikishiSummary = {
      isSummary: true,
      id: "r-retired",
      shikona: "Beta",
      birthYear: 1975,
      heyaId: "heya-1",
      careerWins: 700,
      careerLosses: 400,
      yushoCount: 7,
      junYushoCount: 3,
      sanshoCount: 5,
      kinboshiCount: 2,
      totalEarnings: 500_000_000,
      peakRank: "yokozuna",
      peakRankYear: 2005,
      peakDivision: "makuuchi",
      retirementYear: 2010,
      retirementReason: "age",
      isRetired: true,
      yearlyAggregates: [],
    };
    world.historicalRikishi.set("r-retired", retiredSummary);

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map([
        ["r-active", { yusho: 3, shikona: "Alpha", bestRank: "ozeki" }],
        ["r-retired", { yusho: 7, shikona: "Beta", bestRank: "yokozuna" }],
      ]),
      2020
    );

    expect(report.topChampions[0]).toMatchObject({
      rikishiId: "r-retired",
      shikona: "Beta",
      bestRank: "yokozuna",
      yushoCount: 7,
    });
    expect(report.topChampions[1]).toMatchObject({
      rikishiId: "r-active",
      shikona: "Alpha",
      bestRank: "ozeki",
      yushoCount: 3,
    });
    expect(report.eraLabels[0]).toContain("Beta");
  });

  it("falls back to the captured identity when a champion's record is gone", () => {
    // Regression: a champion whose record leaves both maps must not print
    // as "Unknown" — the identity captured at crown time carries through.
    const world = createWorldFixture({ year: 2025 });

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map([["r-gone", { yusho: 5, shikona: "Phantom", bestRank: "ozeki" }]]),
      2020
    );

    expect(report.topChampions[0]).toMatchObject({
      rikishiId: "r-gone",
      shikona: "Phantom",
      bestRank: "ozeki",
      yushoCount: 5,
    });
  });

  it("leaves greatestRivalries empty when no h2h records exist", () => {
    const world = createWorldFixture({ year: 2025 });

    const report = ChronicleService.finalizeReport(
      world,
      ChronicleService.createEmptyReport(),
      new Map(),
      2020
    );

    expect(report.greatestRivalries).toEqual([]);
  });
});
