/**
 * WS5 — Succession triggers beyond the age cliff (canon §16.1).
 *
 * tickSuccessionCheck currently only fires at age 65. The canon adds:
 *   - repeated insolvency events (board no-confidence)
 *   - accumulated major scandals
 *   - chronic underperformance (consecutiveUnderperformanceBasho)
 * Non-age triggers apply to every heya, including the player's — the
 * board can force the player's manager to step down; the dynasty continues
 * under the successor.
 */

import { describe, it, expect } from "vitest";
import { DynastyService } from "@/engine/legacy/DynastyService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";

const TRAITS = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function worldWithHeya(opts: {
  heyaId: string;
  isPlayer?: boolean;
  tenure?: Partial<NonNullable<Oyakata["tenure"]>>;
  underperformanceBasho?: number;
  funds?: number;
}): { world: WorldState; oya: Oyakata } {
  const world = createWorldFixture({ week: 10, year: 5 });
  const oya = createOyakataFixture("oyakata", {
    id: `o-${opts.heyaId}`,
    heyaId: opts.heyaId,
    archetype: "traditionalist",
    traits: { ...TRAITS },
    age: 45,
    yearsInCharge: 6,
    shikona: "Oya",
    name: "Oya",
    tenure: {
      startedYear: 2,
      bashoServed: 12,
      championships: 0,
      sekitoriProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
      ...opts.tenure,
    },
  });
  world.oyakata.set(oya.id, oya);
  const heya = createHeyaFixture(opts.heyaId, { oyakataId: oya.id });
  heya.consecutiveUnderperformanceBasho = opts.underperformanceBasho ?? 0;
  if (opts.funds !== undefined) heya.funds = opts.funds;
  world.heyas.set(opts.heyaId, heya);
  if (opts.isPlayer) world.playerHeyaId = opts.heyaId;
  return { world, oya };
}

function succeeded(world: WorldState, heyaId: string, oldOyaId: string): boolean {
  const impact = DynastyService.tickSuccessionCheck(world);
  const next = resolveImpacts(world, [impact]);
  const oyaId = next.heyas.get(heyaId)!.oyakataId;
  return oyaId !== oldOyaId || [...next.oyakata.keys()].some((id) => id !== oldOyaId);
}

describe("non-age succession triggers", () => {
  it("forces NPC succession after repeated insolvency events while still insolvent", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      tenure: { insolvencyEvents: 3 },
      funds: -6_000_000, // below LOAN_ISSUANCE_THRESHOLD — still drowning
    });
    expect(succeeded(world, "h-npc", oya.id)).toBe(true);
  });

  it("does NOT force succession on historical bailouts once the stable recovered", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      tenure: { insolvencyEvents: 3 },
      funds: 8_000_000, // back above water — historical events stay historical
    });
    expect(succeeded(world, "h-npc", oya.id)).toBe(false);
  });

  it("settles terminal debt on insolvency-driven transfer so the new master isn't instantly re-drowning", () => {
    const { world } = worldWithHeya({
      heyaId: "h-npc",
      tenure: { insolvencyEvents: 3 },
      funds: -20_000_000, // below MERGER_THRESHOLD — terminal debt
    });
    const impact = DynastyService.tickSuccessionCheck(world);
    const next = resolveImpacts(world, [impact]);
    // The incoming regime's backers absorb the write-down: funds lift to the
    // loan band so the same trigger can't re-fire on the new master while the
    // stable rebuilds. Still negative (debt remains) but no longer drowning.
    expect(next.heyas.get("h-npc")!.funds).toBe(LOAN_ISSUANCE_THRESHOLD);
  });

  it("forces NPC succession after accumulated major scandals", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      tenure: { majorScandals: 2 },
    });
    expect(succeeded(world, "h-npc", oya.id)).toBe(true);
  });

  it("forces NPC succession only on truly chronic underperformance (~4 yrs)", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      underperformanceBasho: 24,
    });
    expect(succeeded(world, "h-npc", oya.id)).toBe(true);
  });

  it("does NOT force succession on a moderate underperformance streak", () => {
    // 12 basho (~2 yrs) of sekitori failure is pressure, not "chronic" — the
    // old 8-basho leash fired inside 16 months and chained trustee-churn.
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      underperformanceBasho: 12,
    });
    expect(succeeded(world, "h-npc", oya.id)).toBe(false);
  });

  it("DOES force-succeed the player's oyakata on non-age triggers (player-stakes fix)", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-player",
      isPlayer: true,
      tenure: { insolvencyEvents: 5, majorScandals: 4 },
      underperformanceBasho: 12,
    });
    expect(succeeded(world, "h-player", oya.id)).toBe(true);
  });

  it("healthy NPC tenure triggers nothing", () => {
    const { world, oya } = worldWithHeya({ heyaId: "h-npc" });
    expect(succeeded(world, "h-npc", oya.id)).toBe(false);
  });
});

describe("careerMode: sandbox vs career", () => {
  it("sandbox mode exempts the player heya from non-age forced succession", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-player",
      isPlayer: true,
      tenure: { insolvencyEvents: 5, majorScandals: 4 },
      underperformanceBasho: 12,
    });
    world.settings.careerMode = "sandbox";
    expect(succeeded(world, "h-player", oya.id)).toBe(false);
  });

  it("sandbox mode exempts the player oyakata from the age-65 cliff", () => {
    const { world, oya } = worldWithHeya({ heyaId: "h-player", isPlayer: true });
    oya.age = 66;
    world.settings.careerMode = "sandbox";
    expect(succeeded(world, "h-player", oya.id)).toBe(false);
  });

  it("sandbox mode does not exempt NPC heyas", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-npc",
      tenure: { insolvencyEvents: 5 },
      funds: -6_000_000,
    });
    world.playerHeyaId = "h-other";
    world.settings.careerMode = "sandbox";
    expect(succeeded(world, "h-npc", oya.id)).toBe(true);
  });

  it("absent careerMode preserves current behavior (player can be forced out)", () => {
    const { world, oya } = worldWithHeya({
      heyaId: "h-player",
      isPlayer: true,
      tenure: { insolvencyEvents: 5 },
      funds: -6_000_000,
    });
    expect(succeeded(world, "h-player", oya.id)).toBe(true);
  });
});
