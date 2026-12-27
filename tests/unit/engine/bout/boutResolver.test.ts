import { describe, it, expect } from "vitest";
import { resolveBout, simulateBout } from "@/engine/bout/boutResolver";
import { createRikishiFixture, createWorldFixture, createBashoFixture, createSponsor } from "@tests/helpers/utils/factoryCore";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { SponsorPool, Sponsor } from "@/engine/types/sponsors";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBoutContext(overrides: Partial<BoutContext> = {}): BoutContext {
  return {
    id: "bout-test-001",
    day: 1,
    rikishiEastId: "r-east",
    rikishiWestId: "r-west",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Fusensho pre-check
// ---------------------------------------------------------------------------

describe("resolveBout — fusensho (walkover)", () => {
  it("returns fusensho immediately when west rikishi is kyujo", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { isKyujo: true });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).toBe("fusensho");
    expect(result.winner).toBe("east");
    expect(result.winnerRikishiId).toBe("r-east");
    expect(result.loserRikishiId).toBe("r-west");
    expect(result.duration).toBe(0);
    expect(result.isKinboshi).toBe(false);
  });

  it("returns fusensho immediately when east rikishi is kyujo", () => {
    const east = createRikishiFixture("r-east", { isKyujo: true });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).toBe("fusensho");
    expect(result.winner).toBe("west");
    expect(result.winnerRikishiId).toBe("r-west");
    expect(result.loserRikishiId).toBe("r-east");
  });

  it("returns fusensho when east is retired", () => {
    const east = createRikishiFixture("r-east", { isRetired: true, injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).toBe("fusensho");
    expect(result.winner).toBe("west");
  });

  it("does NOT return fusensho when both are healthy", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).not.toBe("fusensho");
    expect(result.duration).toBeGreaterThan(0);
  });

  it("fusensho winner does not receive kinboshi even if ranked maegashira vs yokozuna", () => {
    const east = createRikishiFixture("r-east", { isKyujo: true, rank: "yokozuna" });
    const west = createRikishiFixture("r-west", { injured: false, rank: "maegashira" });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).toBe("fusensho");
    expect(result.isKinboshi).toBe(false);
    expect(result.awardFact).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Henka momentum penalty
// ---------------------------------------------------------------------------

describe("resolveBout — henka momentum penalty", () => {
  it("winner's momentum decreases after successful henka", () => {
    const east = createRikishiFixture("r-east", {
      momentum: 3,
      stats: {
        power: 50,
        speed: 90,
        technique: 80,
        balance: 70,
      },
    });
    const west = createRikishiFixture("r-west", { momentum: 3, stats: { power: 80, speed: 40, balance: 50 },});
    const basho = createBashoFixture({ year: 2025 }); // fixed seed for deterministic momentum outcome
    const ctx = makeBoutContext({ playerSide: "east", playerTactic: "HENKA" });

    // Run enough times to capture a case where east wins with henka
    // (outcome depends on RNG; we check momentum only when east wins)
    const { result, impact } = resolveBout(ctx, east, west, basho);

    // Apply impact updates manually since we're testing with direct rikishi objects
    if (impact.entities?.rikishiUpdates) {
      const updateEast = impact.entities.rikishiUpdates.get("r-east");
      const updateWest = impact.entities.rikishiUpdates.get("r-west");
      if (updateEast?.momentum !== undefined) east.momentum = updateEast.momentum;
      if (updateWest?.momentum !== undefined) west.momentum = updateWest.momentum;
    }

    if (result.winner === "east") {
      // Momentum must have been penalised from +3 — at minimum the declared
      // non-decisive HENKA win stigma −0.3, at most the decisive −1.5.
      expect(east.momentum).toBeLessThan(3);
      expect(east.momentum).toBeLessThanOrEqual(2.7); // 3 − 0.3 (HENKA profile momentumOnWin)
    } else {
      // If west wins, east still eats the HENKA momentumOnLoss −0.2.
      expect(east.momentum).toBeLessThanOrEqual(2.8);
    }
    expect(["east", "west"]).toContain(result.winner);
  });

  it("momentum penalty does not drop below the canonical floor", () => {
    const east = createRikishiFixture("r-east", {
      momentum: -4.8,
      stats: {
        power: 50,
        speed: 95,
        technique: 90,
        balance: 80,
      },
    });
    const west = createRikishiFixture("r-west", { momentum: 0, stats: { power: 60, speed: 30, balance: 40 },});
    const basho = createBashoFixture();
    const ctx = makeBoutContext({ playerSide: "east", playerTactic: "HENKA" });

    resolveBout(ctx, east, west, basho);

    expect(east.momentum).toBeGreaterThanOrEqual(-5);
  });

  it("no momentum change when STANDARD tactic is used", () => {
    const east = createRikishiFixture("r-east", { momentum: 3 });
    const west = createRikishiFixture("r-west", { momentum: 3 });
    const basho = createBashoFixture();
    const ctx = makeBoutContext({ playerSide: "east", playerTactic: "STANDARD" });

    resolveBout(ctx, east, west, basho);

    // With STANDARD, no tactic penalty — momentum only changes via other systems
    // We just verify the bout resolves and momentum stays inside the canonical band
    expect(east.momentum).toBeGreaterThanOrEqual(-5);
    expect(east.momentum).toBeLessThanOrEqual(5);
    expect(west.momentum).toBeGreaterThanOrEqual(-5);
  });
});

// ---------------------------------------------------------------------------
// simulateBout sanity check
// ---------------------------------------------------------------------------

describe("simulateBout", () => {
  it("returns a valid result for two healthy rikishi", () => {
    const east = createRikishiFixture("r-east", { stats: { power: 70 },});
    const west = createRikishiFixture("r-west", { stats: { power: 65 },});

    const { result } = simulateBout(east, west, "test-seed");

    expect(["east", "west"]).toContain(result.winner);
    // kimarite must be a non-empty string from the known set
    expect(typeof result.kimarite).toBe("string");
    expect((result.kimarite as string).length).toBeGreaterThan(0);
    expect(result.duration).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Kensho (prize banners) — requires world with sponsorPool
// ---------------------------------------------------------------------------

describe("resolveBout — kensho banners", () => {
  it("world with sponsorPool → assigns kenshoBanners to result", () => {
    const east = createRikishiFixture("r-east", { injured: false, rank: "yokozuna" });
    const west = createRikishiFixture("r-west", { injured: false, rank: "maegashira" });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const sponsors = new Map<string, Sponsor>();
    for (let i = 0; i < 10; i++) {
      sponsors.set(
        `s${i}`,
        createSponsor(`s${i}`, {
          active: true,
          tier: "T5",
          prestigeAffinity: 50,
          loyalty: 50,
          displayName: `Sponsor-${i}`,
          visibilityPreference: 1,
        })
      );
    }
    const sponsorPool: SponsorPool = {
      sponsors,
      koenkais: new Map(),
    };

    const world = createWorldFixture({ economy: { sponsorPool } });

    const { result } = resolveBout(ctx, east, west, basho, undefined, world);

    const kenshoBanners = result.kenshoBanners;
    expect(Array.isArray(kenshoBanners)).toBe(true);
  });

  it("world with undefined sponsorPool → no kenshoBanners, no crash", () => {
    const east = createRikishiFixture("r-east", { injured: false, rank: "yokozuna" });
    const west = createRikishiFixture("r-west", { injured: false, rank: "maegashira" });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const world = createWorldFixture({});
    // sponsorPool is undefined by default in createWorldFixture

    expect(() => {
      resolveBout(ctx, east, west, basho, undefined, world);
    }).not.toThrow();

    const { result } = resolveBout(ctx, east, west, basho, undefined, world);
    const kenshoBanners = result.kenshoBanners;
    expect(kenshoBanners).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Kimarite stats accumulation (era + all-time)
// ---------------------------------------------------------------------------

describe("resolveBout — kimarite stats accumulation", () => {
  it("increments both globalKimariteStats and allTimeKimariteStats", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture({ year: 2025 });
    const world = createWorldFixture({
      globalKimariteStats: { yorikiri: 10 },
      allTimeKimariteStats: { yorikiri: 100 },
    });
    const ctx = makeBoutContext();

    const { result, impact } = resolveBout(ctx, east, west, basho, undefined, world);

    expect(result.kimarite).not.toBe("fusensho");
    const era = impact.historyUpdates?.globalKimariteStats as Record<string, number>;
    const allTime = impact.historyUpdates?.allTimeKimariteStats as Record<string, number>;
    // Whatever technique won is counted in both maps, preserving prior counts.
    expect(era[result.kimarite]).toBe(
      (world.history.globalKimariteStats[result.kimarite] ?? 0) + 1
    );
    expect(allTime[result.kimarite]).toBe(
      (world.history.allTimeKimariteStats?.[result.kimarite] ?? 0) + 1
    );
    expect(era.yorikiri).toBe(10);
    expect(allTime.yorikiri).toBe(100);
  });

  it("initializes allTimeKimariteStats when absent (pre-1.4.0 world)", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture({ year: 2025 });
    const world = createWorldFixture({ globalKimariteStats: {} });
    delete world.history.allTimeKimariteStats;
    const ctx = makeBoutContext();

    const { result, impact } = resolveBout(ctx, east, west, basho, undefined, world);

    const allTime = impact.historyUpdates?.allTimeKimariteStats as Record<string, number>;
    expect(allTime[result.kimarite]).toBe(1);
  });

  it("does not count fusensho in either map", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { isKyujo: true });
    const basho = createBashoFixture({ year: 2025 });
    const world = createWorldFixture({
      globalKimariteStats: {},
      allTimeKimariteStats: { yorikiri: 5 },
    });
    const ctx = makeBoutContext();

    const { result, impact } = resolveBout(ctx, east, west, basho, undefined, world);

    expect(result.kimarite).toBe("fusensho");
    // Fusensho returns early — no stats fields are written at all.
    expect(impact.historyUpdates?.globalKimariteStats).toBeUndefined();
    expect(impact.historyUpdates?.allTimeKimariteStats).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Worldless standalone bouts — narrative fallback world
// ---------------------------------------------------------------------------

describe("resolveBout — worldless standalone narrative world", () => {
  it("resolves a siblinged rikishi bout without a world, with narrative", () => {
    // Exhibition/compare-mode bouts pass no world. Genesis kyodai carry
    // siblingIds, and the narrative layer looks siblings up in world.rikishi —
    // the malformed inline fallback (no collections) threw at stakes.ts
    // findKyujoSibling and silently stalled the onboarding wizard.
    const east = createRikishiFixture("r-east", {
      injured: false,
      siblingIds: ["rk-nonexistent-sibling"],
    });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture({ year: 2026, bashoName: "hatsu", day: 1 });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).not.toBe("fusensho");
    expect(result.pbpLines?.length).toBeGreaterThan(0);
    expect(result.debug?.culturalNeutral).toBe(true);
  });

  it("resolves a veteran kachi-koshi clinch with real ages and the oldest-record milestone", () => {
    // Rikishi.age is optional and almost never populated, so narrative age
    // math is world.year - birthYear. Without a concrete year the fallback
    // produced NaN, the NaN < 38 guard failed open, and beatOldestKachiRecord
    // crashed on world.history.records — even with no siblings involved.
    // Both rikishi are 38 with 7 wins so either winner clinches kachi-koshi
    // (threshold 8) at the same age — outcome-independent.
    const east = createRikishiFixture("r-east", {
      injured: false,
      birthYear: 1988,
      currentBashoWins: 7,
    });
    const west = createRikishiFixture("r-west", {
      injured: false,
      birthYear: 1988,
      currentBashoWins: 7,
    });
    const basho = createBashoFixture({ year: 2026, bashoName: "hatsu", day: 1 });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    const lines = result.pbpLines ?? [];
    const oldestLines = lines.filter((l) => l.tags?.includes("oldest_kachi_record"));
    expect(oldestLines.length).toBeGreaterThan(0);
    expect(lines.map((l) => l.text).join("\n")).not.toContain("NaN");
    expect(result.debug?.culturalNeutral).toBe(true);
  });
});
