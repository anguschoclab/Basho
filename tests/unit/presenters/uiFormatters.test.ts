import { describe, it, expect } from "vitest";
import { formatMetaTrends, formatRadarData } from "@/presenters/format";
import { createRikishiFixture, createWorldFixture, mockBashoResult } from "@tests/helpers/utils/factoryCore";

describe("formatRadarData", () => {
  it("maps zero stats to tier 1, not tier 3", () => {
    const r = createRikishiFixture("zero-stats", {
      stats: { power: 0, speed: 0, technique: 0 },
      momentum: 0,
      condition: 0,
    });

    const radar = formatRadarData(r);

    // Stat rows map genuine 0–100 zeros to tier 1; the spirit row reads the
    // canonical momentum integrator where 0 is NEUTRAL form — tier 3.
    for (const entry of radar) {
      if (entry.subject === "Spirit") expect(entry.A).toBe(3);
      else expect(entry.A).toBe(1);
    }
  });

  it("maps mid-range stats (~50) to tier 3", () => {
    const r = createRikishiFixture("mid-stats", {
      stats: { power: 50, speed: 50, technique: 50 },
      momentum: 0,
      condition: 50,
    });

    const radar = formatRadarData(r);

    for (const entry of radar) {
      expect(entry.A).toBe(3);
    }
  });

  it("maps high stats (90+) to tier 5 with C5 labels", () => {
    const rikishi = createRikishiFixture("r1", {
      stats: {
        power: 90,
        speed: 70,
        technique: 50,
        balance: 60,
        stamina: 80,
        aggression: 85,
        experience: 50,
      },
      momentum: 0,
      condition: 50,
    });

    const result = formatRadarData(rikishi);
    expect(result).toHaveLength(5);
    expect(result[0].subject).toBe("Power");
    expect(result[0].A).toBe(5);
  });
});

describe("formatMetaTrends", () => {
  it("returns empty array if no history", () => {
    expect(formatMetaTrends(createWorldFixture())).toEqual([]);
  });

  it("includes the real era tone from world.meta on each data point", () => {
    const world = createWorldFixture({
      meta: { tone: "explosive", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 }), mockBashoResult({ bashoName: "haru", year: 2024 })],
      globalKimariteStats: {},
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(2);
    expect(result[0].tone).toBe("explosive");
    expect(result[1].tone).toBe("explosive");
  });

  it("reflects push-family dominance when tone is explosive", () => {
    const world = createWorldFixture({
      meta: { tone: "explosive", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: { oshidashi: 60, yorikiri: 40 },
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(1);
    // oshi (push) should dominate when stats have more push moves
    expect(result[0].oshi).toBeGreaterThan(result[0].yotsu);
    expect(result[0].oshi).toBeGreaterThan(result[0].hybrid);
  });

  it("reflects belt-family dominance when tone is classic", () => {
    const world = createWorldFixture({
      meta: { tone: "classic", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: { yorikiri: 50, uwatenage: 30, oshidashi: 20 },
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(1);
    // yotsu (belt) should dominate when tone is classic
    expect(result[0].yotsu).toBeGreaterThan(result[0].oshi);
  });

  it("computes family percentages from globalKimariteStats, not fabricated constants", () => {
    const world = createWorldFixture({
      meta: { tone: "explosive", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: { yorikiri: 100, oshidashi: 100, uwatenage: 0 },
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(1);
    // 100 push + 100 belt = 200 total → oshi=50, yotsu=50
    // NOT the fabricated 50/25/25
    expect(result[0].oshi).toBe(50);
    expect(result[0].yotsu).toBe(50);
    expect(result[0].hybrid).toBe(0);
  });

  it("exposes top drifted kimarite from world.meta.drift", () => {
    const world = createWorldFixture({
      meta: {
        tone: "explosive",
        drift: { yorikiri: 1.5, oshidashi: 1.3, uwatenage: 0.8, tsukidashi: 1.1 },
      },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: {},
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(1);
    expect(result[0].topDrift.length).toBeGreaterThan(0);
    // Highest drift value should be first
    expect(result[0].topDrift[0].id).toBe("yorikiri");
    expect(result[0].topDrift[0].value).toBe(1.5);
  });

  it("formats basho label as first-letter + 2-digit year", () => {
    const world = createWorldFixture({
      meta: { tone: "classic", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: {},
    });

    const result = formatMetaTrends(world);
    expect(result[0].basho).toBe("H24");
  });

  it("caps topDrift at 5 entries sorted descending by value", () => {
    const world = createWorldFixture({
      meta: {
        tone: "classic",
        drift: {
          alpha: 1.0,
          bravo: 1.5,
          charlie: 0.5,
          delta: 2.0,
          echo: 0.1,
          foxtrot: 1.2,
          golf: 0.9,
        },
      },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: {},
    });

    const result = formatMetaTrends(world);
    expect(result[0].topDrift).toHaveLength(5);
    expect(result[0].topDrift.map((d) => d.id)).toEqual([
      "delta",
      "bravo",
      "foxtrot",
      "alpha",
      "golf",
    ]);
    for (let i = 1; i < result[0].topDrift.length; i++) {
      expect(result[0].topDrift[i].value).toBeLessThanOrEqual(result[0].topDrift[i - 1].value);
    }
  });

  it("counts kimarite ids missing from the registry toward the hybrid band", () => {
    const world = createWorldFixture({
      meta: { tone: "classic", drift: {} },
      history: [mockBashoResult({ bashoName: "hatsu", year: 2024 })],
      globalKimariteStats: { unregistered_technique: 100 },
    });

    const result = formatMetaTrends(world);
    expect(result[0].hybrid).toBe(100);
    expect(result[0].oshi).toBe(0);
    expect(result[0].yotsu).toBe(0);
  });

  it("returns at most 6 data points", () => {
    const ledger = Array.from({ length: 10 }, (_, i) =>
      mockBashoResult({ bashoName: "hatsu", year: 2020 + i })
    );
    const world = createWorldFixture({
      meta: { tone: "classic", drift: {} },
      history: ledger,
      globalKimariteStats: {},
    });

    const result = formatMetaTrends(world);
    expect(result).toHaveLength(6);
  });
});

describe("formatRadarData — canonical momentum spirit tiers (D25)", () => {
  function spiritTier(momentumValue: number | undefined): number {
    const r = createRikishiFixture("radar-m", {
      stats: { power: 50, speed: 50, technique: 50 },
      condition: 50,
    });
    if (momentumValue === undefined) delete (r as Partial<typeof r>).momentum;
    else r.momentum = momentumValue;
    const radar = formatRadarData(r);
    const spirit = radar.find((e) => e.subject === "Spirit");
    return spirit?.A ?? -1;
  }

  it("pins the exact boundary matrix", () => {
    expect(spiritTier(3.5)).toBe(5);
    expect(spiritTier(3.49)).toBe(4);
    expect(spiritTier(1.5)).toBe(4);
    expect(spiritTier(1.49)).toBe(3);
    expect(spiritTier(-0.5)).toBe(3);
    expect(spiritTier(-0.51)).toBe(2);
    expect(spiritTier(-2.5)).toBe(2);
    expect(spiritTier(-2.51)).toBe(1);
  });

  it("missing momentum canonicalizes to neutral 0 — tier 3, the legacy-50 visible tier", () => {
    expect(spiritTier(undefined)).toBe(3);
  });

  it("a corrupt legacy input saturates inside the band — 50 → tier 5, never off-scale", () => {
    expect(spiritTier(50)).toBe(5);
  });
});
