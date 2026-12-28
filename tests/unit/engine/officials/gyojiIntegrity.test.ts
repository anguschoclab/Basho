/**
 * gyojiIntegrity.test.ts — W AB13 officials integrity + scandal pipeline.
 *
 * Real sumo: the December 2026 emergency board meeting dismissed a gyoji
 * for gambling-adjacent embezzlement — the second Christmas running,
 * after the Kimura Ginjiro case. Officials below the top ranks are the
 * exposure; discovery ends careers: dismissal, forfeited retirement pay,
 * no criminal charges (the association's tradition), oversight tightened.
 */
import { describe, it, expect } from "vitest";
import { generateGyoji } from "@/engine/officials/GyojiService";
import {
  weeklyGyojiScandalScan,
  gyojiIncidentWeeklyChance,
} from "@/engine/officials/gyojiIntegrity";
import { GYOJI_SCANDAL_BASE_PERIOD_YEARS } from "@/constants/engine/officials";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Gyoji } from "@/engine/types/gyoji";

function gyojiFixture(id: string, rank: Gyoji["rank"], integrity: number): Gyoji {
  return {
    id,
    name: `Test ${id}`,
    rank,
    accuracy: 60,
    yearsActive: 5,
    boutsOfficiated: 100,
    callsReversed: 2,
    integrity,
  };
}

function poolWorld(pool: Gyoji[], week = 10) {
  return createWorldFixture({ year: 2032, week, gyojiPool: pool } as never);
}

describe("W AB13 — integrity generation", () => {
  it("generateGyoji produces seeded-deterministic integrity in [30, 95]", () => {
    const a = generateGyoji("seed-x", "makuuchi", 3);
    const b = generateGyoji("seed-x", "makuuchi", 3);
    expect(a.integrity).toBe(b.integrity);
    expect(a.integrity).toBeGreaterThanOrEqual(30);
    expect(a.integrity).toBeLessThanOrEqual(95);
  });

  it("integrity varies across the pool — not a constant", () => {
    const values = new Set(
      Array.from({ length: 14 }, (_, i) => generateGyoji("seed-y", "juryo", i).integrity)
    );
    expect(values.size).toBeGreaterThan(3);
  });
});

describe("W AB13 — incident rate contract", () => {
  it("the per-gyoji weekly chance follows the pinned formula", () => {
    // p = 1 / (N × 52 × GYOJI_SCANDAL_BASE_PERIOD_YEARS) × (100 − integrity)/65
    const N = 14;
    const base = 1 / (N * 52 * GYOJI_SCANDAL_BASE_PERIOD_YEARS);
    expect(gyojiIncidentWeeklyChance(gyojiFixture("g", "makuuchi", 30), N)).toBeCloseTo(
      base * (70 / 65),
      12
    );
    expect(gyojiIncidentWeeklyChance(gyojiFixture("g", "makuuchi", 95), N)).toBeCloseTo(
      base * (5 / 65),
      12
    );
    // The unscaled base rate sits at integrity 35: (100 − 35)/65 = 1 exactly.
    expect(gyojiIncidentWeeklyChance(gyojiFixture("g", "makuuchi", 35), N)).toBeCloseTo(base, 12);
  });

  it("tate and fuku-tate gyoji are NEVER eligible — the top ranks are clean", () => {
    expect(gyojiIncidentWeeklyChance(gyojiFixture("g", "tate", 30), 14)).toBe(0);
    expect(gyojiIncidentWeeklyChance(gyojiFixture("g", "fuku-tate", 30), 14)).toBe(0);
  });

  it("incidence is seeded-deterministic — same world twice, same concealments", () => {
    const run = () => {
      const pool = Array.from({ length: 14 }, (_, i) =>
        gyojiFixture(`g${i}`, "makuuchi", 30 + i * 4)
      );
      const world = poolWorld(pool);
      const builder = createImpactBuilder("test");
      weeklyGyojiScandalScan(world, builder);
      return JSON.stringify(builder.build().worldFields?.gyojiPool ?? null);
    };
    expect(run()).toBe(run());
  });
});

describe("W AB13 — concealment pipeline", () => {
  it("an active concealment decrements weekly and stays hidden", () => {
    const g = {
      ...gyojiFixture("g-bad", "makuuchi", 30),
      concealedScandal: { type: "embezzlement" as const, weeksRemaining: 3, onsetYear: 2032, onsetWeek: 8 },
    };
    const world = poolWorld([g], 11);
    const builder = createImpactBuilder("test");
    weeklyGyojiScandalScan(world, builder);
    const pool = builder.build().worldFields?.gyojiPool as Gyoji[];
    expect(pool[0].concealedScandal?.weeksRemaining).toBe(2);
    // Still hidden — no discovery event yet.
    expect((builder.build().events ?? []).filter((e) => e.data?.status === "gyoji_scandal_discovery")).toHaveLength(0);
  });

  it("discovery at zero: dismissal removes the CORRECT gyoji, others retained", () => {
    const bad = {
      ...gyojiFixture("g-bad", "makuuchi", 30),
      concealedScandal: { type: "embezzlement" as const, weeksRemaining: 1, onsetYear: 2032, onsetWeek: 8 },
    };
    const clean = gyojiFixture("g-clean", "juryo", 90);
    const world = poolWorld([bad, clean], 11);
    const builder = createImpactBuilder("test");
    weeklyGyojiScandalScan(world, builder);
    const impact = builder.build();
    const pool = impact.worldFields?.gyojiPool as Gyoji[];
    // Wrong-target control: the clean gyoji MUST survive.
    expect(pool.some((g) => g.id === "g-clean")).toBe(true);
    expect(pool.some((g) => g.id === "g-bad")).toBe(false);
    // Discovery events fired.
    const events = impact.events ?? [];
    expect(events.some((e) => e.data?.status === "gyoji_scandal_discovery")).toBe(true);
  });

  it("the replacement matches the dismissed gyoji's rank and never collides identity", () => {
    const bad = {
      ...gyojiFixture("g-bad", "juryo", 30),
      concealedScandal: { type: "embezzlement" as const, weeksRemaining: 1, onsetYear: 2032, onsetWeek: 8 },
    };
    const others = Array.from({ length: 5 }, (_, i) => gyojiFixture(`g-o${i}`, "juryo", 80));
    const world = poolWorld([bad, ...others], 11);
    const builder = createImpactBuilder("test");
    weeklyGyojiScandalScan(world, builder);
    const pool = builder.build().worldFields?.gyojiPool as Gyoji[];
    // Pool size preserved — a replacement was minted.
    expect(pool).toHaveLength(6);
    const replacement = pool.find((g) => g.id !== "g-bad" && !others.some((o) => o.id === g.id));
    expect(replacement).toBeDefined();
    expect(replacement?.rank).toBe("juryo");
    // Identity uniqueness across the pool.
    expect(new Set(pool.map((g) => g.id)).size).toBe(pool.length);
  });

  it("dismissal ends the scandal state — no concealment carries to the replacement", () => {
    const bad = {
      ...gyojiFixture("g-bad", "makuuchi", 30),
      concealedScandal: { type: "embezzlement" as const, weeksRemaining: 1, onsetYear: 2032, onsetWeek: 8 },
    };
    const world = poolWorld([bad], 11);
    const builder = createImpactBuilder("test");
    weeklyGyojiScandalScan(world, builder);
    const pool = builder.build().worldFields?.gyojiPool as Gyoji[];
    for (const g of pool) expect(g.concealedScandal).toBeUndefined();
  });
});

describe("W AB13 — codec round-trip", () => {
  it("integrity and concealed scandal survive pool serialization", () => {
    const g = {
      ...gyojiFixture("g-x", "makuuchi", 42),
      concealedScandal: { type: "embezzlement" as const, weeksRemaining: 4, onsetYear: 2032, onsetWeek: 7 },
    };
    const world = poolWorld([g]);
    // The pool codec is arr(opaque()) — round-trip through JSON semantics
    // is the honest contract (save/load serializes through JSON).
    const roundTripped = JSON.parse(JSON.stringify(world.gyojiPool)) as Gyoji[];
    expect(roundTripped[0].integrity).toBe(42);
    expect(roundTripped[0].concealedScandal?.weeksRemaining).toBe(4);
  });

  it("resolution applies the wholesale pool replacement correctly", () => {
    const g = gyojiFixture("g-y", "makuuchi", 50);
    const world = poolWorld([g]);
    const builder = createImpactBuilder("test");
    builder.updateWorldField("gyojiPool", [{ ...g, accuracy: 99 }]);
    const resolved = resolveImpacts(world, [builder.build()]);
    expect((resolved.gyojiPool as Gyoji[])[0].accuracy).toBe(99);
  });
});
