import { describe, it, expect } from "vitest";
import type { MyosekiMarket } from "@/engine/types/myoseki";
import {
  processRetireeOyakataConversion,
  evaluateFoundingEligibility,
} from "@/engine/lifecycle/retireeOyakataConversion";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import {
  MYOSEKI_TOTAL_COUNT,
  HEYA_COUNT_FLOOR,
  HEYA_SOFT_TARGET,
  HEYA_FOUNDING_RAMP,
  FOUNDING_CHANCE,
} from "@/constants/engine/economic";

/**
 * WS-17 — founding decoupling. Verified structural bug: `maybeFoundStable`
 * sits behind the `elderStatus == null` early-return, so at a saturated
 * kabu market (100% in the 25-yr diagnostic) career-eligible veterans who
 * lack a Y/O peak can never be evaluated for branching — `founded=0`
 * forever. The founder's provisional elder license should follow the
 * founding career bar, not kabu availability.
 */

/** 105 held shares — nothing available, nothing mintable. */
function saturatedMarket(): MyosekiMarket {
  const stocks: MyosekiMarket["stocks"] = {};
  for (let i = 0; i < MYOSEKI_TOTAL_COUNT; i++) {
    stocks[`MY-held-${i}`] = {
      id: `MY-held-${i}`,
      name: `Elder${i}`,
      prestigeTier: "modest",
      ownerId: `oyakata-${i}`,
      holderId: `oyakata-${i}`,
      status: "held",
    };
  }
  return { stocks, history: [] };
}

/** N makuuchi basho entries — enough to clear the 60-basho founding bar. */
function makuuchiCareer(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `b${i}`,
    bashoId: `b${i}`,
    year: 2000 + Math.floor(i / 6),
    month: (i % 6) * 2,
    bashoName: "hatsu" as const,
    rank: "maegashira" as const,
    division: "makuuchi" as const,
    rankNumber: 10,
    side: "east" as const,
    wins: 7,
    losses: 8,
    absences: 0,
    isYusho: false,
    isJunYusho: false,
    specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
    weight: 150,
    momentum: 0,
  }));
}

function eligibleVeteran(id: string) {
  return createRikishiFixture(id, {
    heyaId: "h1",
    rank: "maegashira",
    division: "makuuchi",
    birthYear: 1980,
    careerWins: 430,
    nationality: "Japan",
    careerHistory: makuuchiCareer(65),
    economics: { retirementFund: 250_000_000 },
  });
}

function worldFor(retiree: ReturnType<typeof createRikishiFixture>) {
  const heya = createHeyaFixture("h1", { rikishiIds: [retiree.id], funds: 50_000_000 });
  return createWorldFixture({
    year: 2025,
    rikishi: new Map([[retiree.id, retiree]]),
    heyas: new Map([["h1", heya]]),
    economy: { myosekiMarket: saturatedMarket() },
  });
}

describe("founding decoupling — saturated kabu no longer blocks the branch eval", () => {
  it("career-eligible veteran (≥60 makuuchi basho, no Y/O peak, no stock) converts to oyakata with jun_toshiyori provisional license", () => {
    const retiree = eligibleVeteran("vet-1");
    const world = worldFor(retiree);
    const builder = createImpactBuilder("test");

    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);

    const oyakata = Array.from(next.oyakata?.values() ?? []).find((o) => o.heyaId === "h1");
    expect(oyakata?.elderStatus).toBe("jun_toshiyori");
    expect(typeof oyakata?.elderExpiryYear).toBe("number");
  });

  it("the branch roll actually fires — at least one of N eligible veterans founds a stable", () => {
    let founded = 0;
    for (let i = 0; i < 30; i++) {
      const retiree = eligibleVeteran(`vet-${i}`);
      const world = worldFor(retiree);
      const builder = createImpactBuilder("test");
      const heyasBefore = world.heyas.size;

      processRetireeOyakataConversion(world, retiree, builder);
      const next = resolveImpacts(world, [builder.build()]);
      if (next.heyas.size > heyasBefore) founded++;
    }
    // 35% roll over 30 independent streams — deterministically >0 unless
    // the eval is structurally unreachable (the bug being fixed).
    expect(founded).toBeGreaterThan(0);
  });

  it("below-bar veteran (10 makuuchi basho, no peak) still produces nothing at saturation", () => {
    const retiree = createRikishiFixture("short-timer", {
      heyaId: "h1",
      rank: "maegashira",
      division: "makuuchi",
      birthYear: 1980,
      careerWins: 430,
      nationality: "Japan",
      careerHistory: makuuchiCareer(10),
      economics: { retirementFund: 250_000_000 },
    });
    const world = worldFor(retiree);
    const builder = createImpactBuilder("test");
    const before = world.oyakata?.size ?? 0;

    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(next.oyakata?.size ?? 0).toBe(before);
    expect(next.heyas.size).toBe(1);
  });

  it("insolvent parent still blocks founding at/above HEYA_COUNT_FLOOR", () => {
    const retiree = eligibleVeteran("vet-poor");
    const heya = createHeyaFixture("h1", { rikishiIds: [retiree.id], funds: -20_000_000 });
    const heyas = new Map([["h1", heya]]);
    // At/above the league floor the JSA waiver is off — insolvency gates.
    for (let i = 0; i < HEYA_COUNT_FLOOR - 1; i++) {
      heyas.set(`filler-${i}`, createHeyaFixture(`filler-${i}`));
    }
    const world = createWorldFixture({
      year: 2025,
      rikishi: new Map([[retiree.id, retiree]]),
      heyas,
      economy: { myosekiMarket: saturatedMarket() },
    });
    const builder = createImpactBuilder("test");
    const before = world.oyakata?.size ?? 0;

    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(next.heyas.size).toBe(HEYA_COUNT_FLOOR); // unchanged — eval rejected
    expect(next.oyakata?.size ?? 0).toBe(before);
  });

  it("myoseki count never exceeds the 105 cap under the new path", () => {
    const retiree = eligibleVeteran("vet-cap");
    const world = worldFor(retiree);
    const builder = createImpactBuilder("test");

    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(Object.keys(next.economy.myosekiMarket?.stocks ?? {}).length).toBeLessThanOrEqual(
      MYOSEKI_TOTAL_COUNT
    );
  });

  it("with a free share, an eligible veteran still takes toshiyori (stock path wins over provisional)", () => {
    const retiree = eligibleVeteran("vet-stock");
    const world = worldFor(retiree);
    world.economy.myosekiMarket = {
      stocks: {
        "MY-free": {
          id: "MY-free",
          name: "FreeShare",
          prestigeTier: "modest",
          ownerId: "JSA",
          holderId: "JSA",
          status: "available",
        },
      },
      history: [],
    };
    const builder = createImpactBuilder("test");

    processRetireeOyakataConversion(world, retiree, builder);
    const next = resolveImpacts(world, [builder.build()]);

    const oyakata = Array.from(next.oyakata?.values() ?? []).find((o) => o.heyaId === "h1");
    expect(oyakata?.elderStatus).toBe("toshiyori");
    expect(oyakata?.elderExpiryYear).toBeUndefined();
  });
});

describe("founding equilibrium — league-count floor saturation (Commit 8)", () => {
  /**
   * economic.ts documents HEYA_COUNT_FLOOR: "below this line ... founding
   * pressure saturates to full FOUNDING_CHANCE regardless of the headroom
   * ramp". Measured consequence of the missing implementation: the league
   * equilibrates at N≈38 (foundings 0.45×(46−N)/8×flow balance closures)
   * instead of the intended 42-46 — the 10-yr diagnostic slides 45→38.
   */
  function leagueOf(size: number, retiree: ReturnType<typeof createRikishiFixture>) {
    const heya = createHeyaFixture("h1", { rikishiIds: [retiree.id], funds: 50_000_000 });
    const heyas = new Map([["h1", heya]]);
    for (let i = 0; heyas.size < size; i++) {
      heyas.set(`filler-${i}`, createHeyaFixture(`filler-${i}`));
    }
    return createWorldFixture({
      year: 2025,
      rikishi: new Map([[retiree.id, retiree]]),
      heyas,
      economy: { myosekiMarket: saturatedMarket() },
    });
  }

  it("one below the floor, the ramp does not suppress the founding chance", () => {
    const retiree = eligibleVeteran("vet-floor");
    // FLOOR − 1 heyas: headroom to SOFT_TARGET is small, so the unsaturated
    // ramp would crush the chance to ~11%. The documented floor behavior
    // saturates to full FOUNDING_CHANCE.
    const world = leagueOf(HEYA_COUNT_FLOOR - 1, retiree);
    const eligibility = evaluateFoundingEligibility(world, retiree);
    expect(eligibility.canFound).toBe(true);
    expect(eligibility.effectiveChance).toBe(FOUNDING_CHANCE);
  });

  it("well below the floor, saturation also holds (no distance taper)", () => {
    const retiree = eligibleVeteran("vet-deep");
    const world = leagueOf(HEYA_COUNT_FLOOR - 5, retiree);
    const eligibility = evaluateFoundingEligibility(world, retiree);
    expect(eligibility.effectiveChance).toBe(FOUNDING_CHANCE);
  });

  it("at/above the floor the ramp still applies — saturation is floor-scoped", () => {
    const retiree = eligibleVeteran("vet-above");
    // Exactly at the floor: headroom = SOFT_TARGET − FLOOR = 1 < RAMP.
    const world = leagueOf(HEYA_COUNT_FLOOR, retiree);
    const eligibility = evaluateFoundingEligibility(world, retiree);
    const expected =
      FOUNDING_CHANCE * Math.min(1, (HEYA_SOFT_TARGET - HEYA_COUNT_FLOOR) / HEYA_FOUNDING_RAMP);
    expect(eligibility.effectiveChance).toBeCloseTo(expected, 10);
  });

  it("the elite career bar is never relaxed by the floor", () => {
    const shortTimer = createRikishiFixture("short-floor", {
      heyaId: "h1",
      rank: "maegashira",
      division: "makuuchi",
      birthYear: 1980,
      careerWins: 430,
      nationality: "Japan",
      careerHistory: makuuchiCareer(10),
      economics: {
        cash: 0,
        retirementFund: 250_000_000,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 0,
      },
    });
    const world = leagueOf(HEYA_COUNT_FLOOR - 1, shortTimer);
    const eligibility = evaluateFoundingEligibility(world, shortTimer);
    expect(eligibility.canFound).toBe(false);
    expect(eligibility.effectiveChance).toBe(0);
  });
});
