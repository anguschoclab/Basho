import { describe, it, expect } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";
import { applyWeeklyTraining, ensureHeyaTrainingState } from "@/engine/training/TrainingService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { getEffectiveCeiling } from "@/engine/training/TrainingMath";
import { createHeyaFixture, createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState, ActiveModifiers } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";

/**
 * D26-H1 veteran ceiling trajectory — the curve as it binds in vivo.
 *
 * PA-80 standard-profile rikishi, current power initialized at 100 so the
 * weekly ceiling clamp (not growth) determines the result. Exact rounded
 * effective ceilings under the H1 convex curve:
 *   30 → 77, 33 → 74, 36 → 66, 41 → 46, 44 → 32 (before division floor)
 * Red-first: current linear curve gives 68 at 33 and 56 at 41.
 *
 * Division-floor characterization pins the chosen boundary explicitly (not a
 * proposal to change floors): makuuchi age-44 stays at 45, juryo at 40, and
 * only unsalaried rikishi fall to the true effective ceiling.
 */

const YEAR = 2100;

function makeActiveModifiers(): ActiveModifiers {
  return {
    facilityGrowthMult: 1.0,
    nutritionMult: 1.0,
    degeikoMult: 1.0,
    styleDriftMults: {
      power: 1.0,
      speed: 1.0,
      technique: 1.0,
      balance: 1.0,
      stamina: 1.0,
      mental: 1.0,
    },
    recoveryMultiplier: 1.0,
    financialPenalty: false,
    moraleBoost: false,
  };
}

function makeVeteran(id: string, age: number, division: Rikishi["division"]): Rikishi {
  return createRikishiFixture(id, {
    heyaId: "heya-player",
    division,
    birthYear: YEAR - age,
    stats: {
      power: 100,
      speed: 100,
      technique: 100,
      weight: 150,
      stamina: 100,
      mental: 100,
      adaptability: 100,
      balance: 100,
      experience: 80,
      aggression: 100,
    },
    potential: {
      stats: {
        power: 80,
        speed: 80,
        technique: 80,
        weight: 150,
        stamina: 80,
        mental: 80,
        adaptability: 80,
        balance: 80,
        aggression: 80,
        experience: 0,
      },
      heightCm: 180,
      weightKg: 150,
      developmentSpeed: 1,
      peakAgeOffset: 0,
      ceilingFraction: 1,
      bustFraction: 1,
      injuryDerailment: 1,
      profile: "standard",
    },
  });
}

function buildWorld(rikishi: Rikishi): WorldState {
  const rikishiMap = new Map<string, Rikishi>();
  rikishiMap.set(rikishi.id, rikishi);
  const heyasMap = new Map();
  heyasMap.set("heya-player", createHeyaFixture("heya-player", {
    name: "test heya",
    oyakataId: "oy-test",
    funds: 1000,
    reputation: 50,
    facilities: { training: 50, recovery: 50, nutrition: 50 },
  }));
  const w = createWorldFixture({
    playerHeyaId: "heya-player",
    rikishi: rikishiMap,
    heyas: heyasMap,
    activeRikishiIds: new Set([rikishi.id]),
    year: YEAR,
    week: 1,
  });
  w.transientContext = { activeModifiers: makeActiveModifiers() };
  ensureHeyaTrainingState(w, "heya-player");
  return w;
}

function powerAfterOneWeek(age: number, division: Rikishi["division"]): number {
  const r = makeVeteran(`vet-${age}-${division}`, age, division);
  const world = buildWorld(r);
  const impact = applyWeeklyTraining(world);
  const updated = resolveImpacts(world, [impact]);
  const post = assertDefined(updated.rikishi.get(r.id), "veteran after training");
  return post.stats.power;
}

describe("veteran ceiling trajectory — H1 exact expectations", () => {
  it.each([
    [30, 77],
    [33, 74],
    [36, 66],
    [41, 46],
    [44, 32],
  ])("age %i: effective ceiling rounds to %i and post-week power matches", (age, expected) => {
    const r = makeVeteran(`cell-${age}`, age, "makushita");
    const world = buildWorld(r);
    expect(getEffectiveCeiling(r, "power", world)).toBe(expected);
    expect(powerAfterOneWeek(age, "makushita")).toBe(expected);
  });
});

describe("division-floor characterization at age 44 (boundary pins, not proposals)", () => {
  it("makuuchi age-44 remains at power 45 — DIVISION_FLOOR_MAKUUCHI still applies", () => {
    expect(powerAfterOneWeek(44, "makuuchi")).toBe(45);
  });

  it("juryo age-44 remains at power 40 — DIVISION_FLOOR_JURYO still applies", () => {
    expect(powerAfterOneWeek(44, "juryo")).toBe(40);
  });

  it("unsalaried age-44 falls to the effective ceiling 32", () => {
    expect(powerAfterOneWeek(44, "makushita")).toBe(32);
  });
});
