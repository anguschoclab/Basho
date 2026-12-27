import { describe, it, expect } from "vitest";
import {
  spawnPersonnelAgent,
  forceRetireCandidates,
  insolvencyExodusTarget,
  EXODUS_ROSTER_FLOOR,
} from "@/engine/npc/agents/PersonnelAgent";
import { executeAgentDecisions } from "@/engine/npc/execution";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
  createOyakataFixture,
  createStaff,
} from "@tests/helpers/utils/factoryCore";
import type { Heya } from "@/engine/types/heya";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";

/**
 * L2 convergence coverage: the stagnation-culling and insolvency-exodus
 * channels folded out of the retired monthly stack into the weekly kernel
 * path. These pins cover the PersonnelAgent evaluation AND the dispatcher
 * execution — replacing npcRetirementStrategy.test.ts, whose pins were
 * vacuous since the L1 trait-scale migration (the isAmbitious(70) literal
 * never fired against 0-1-scale traits — a dead branch this lane corrected).
 */

function ambitiousOyakata(starBias = 0.8): Oyakata {
  return createOyakataFixture("oyakata-1", {
    heyaId: "heya-1",
    archetype: "traditionalist",
    traits: { starBias, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
}

function worldWithRoster(
  rosterSpecs: { id: string; birthYear: number; power?: number; division?: string }[],
  heyaOverrides: Partial<Heya> = {},
  worldOverrides: Parameters<typeof createWorldFixture>[0] = {}
): { world: WorldState; heya: Heya } {
  const world = createWorldFixture({ year: 2050, ...worldOverrides });
  const ids: string[] = [];
  for (const spec of rosterSpecs) {
    ids.push(spec.id);
    world.rikishi.set(
      spec.id,
      createRikishiFixture(spec.id, {
        birthYear: spec.birthYear,
        division: (spec.division ?? "jonokuchi") as never,
        heyaId: "heya-1",
        stats: { power: spec.power ?? 40 } as never,
      })
    );
  }
  const heya = createHeyaFixture("heya-1", { rikishiIds: ids, oyakataId: "oyakata-1", ...heyaOverrides });
  world.heyas.set("heya-1", heya);
  return { world, heya };
}

function youngRosterSpec(count: number): { id: string; birthYear: number }[] {
  return Array.from({ length: count }, (_, i) => ({ id: `young_${i}`, birthYear: 2030 }));
}

describe("PersonnelAgent — stagnation culling", () => {
  it("never targets rikishi aged 32 or younger", () => {
    // 15 young rikishi (age 20) + 1 aged exactly 32 (born 2018) — nobody is over 32.
    const specs = [...youngRosterSpec(15), { id: "edge", birthYear: 2018 }];
    const { world, heya } = worldWithRoster(specs);
    const oyakata = ambitiousOyakata();

    const result = spawnPersonnelAgent({ world, heya, oyakata, exactRunwayBand: "secure" });
    expect(result.shouldForceRetire).toBe(false);
    expect(forceRetireCandidates(world, heya, oyakata)).toHaveLength(0);
  });

  it("selects the lowest-power veteran over 32 when the roster is full and ambition high", () => {
    const specs = [
      ...youngRosterSpec(14),
      { id: "vet_weak", birthYear: 2010, power: 20 },
      { id: "vet_strong", birthYear: 2012, power: 70 },
    ];
    const { world, heya } = worldWithRoster(specs);
    const oyakata = ambitiousOyakata();

    const result = spawnPersonnelAgent({ world, heya, oyakata, exactRunwayBand: "secure" });
    expect(result.shouldForceRetire).toBe(true);
    expect(result.forceRetireTargetId).toBe("vet_weak");
  });

  it("does not evaluate when ambition is below the 0.7 canonical-scale gate", () => {
    const specs = [...youngRosterSpec(15), { id: "vet", birthYear: 2010 }];
    const { world, heya } = worldWithRoster(specs);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(0.69) , exactRunwayBand: "secure" });
    expect(result.shouldForceRetire).toBe(false);
  });

  it("does not evaluate when the roster is below the full-stable trigger", () => {
    const specs = [...youngRosterSpec(10), { id: "vet", birthYear: 2010 }];
    const { world, heya } = worldWithRoster(specs);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata() , exactRunwayBand: "secure" });
    expect(result.shouldForceRetire).toBe(false);
  });
});

describe("PersonnelAgent — insolvency exodus", () => {
  it("selects the oldest unsalaried rikishi when funds are below the critical tier", () => {
    const specs = [
      { id: "old", birthYear: 2000 },
      { id: "mid", birthYear: 2005 },
      { id: "young", birthYear: 2010 },
      ...youngRosterSpec(5).map((s, i) => ({ ...s, id: `fill_${i}`, birthYear: 2012 })),
    ];
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD - 1 });

    const target = insolvencyExodusTarget(world, heya);
    expect(target?.id).toBe("old");

    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(0.3) , exactRunwayBand: "secure" });
    expect(result.shouldInsolvencyExodus).toBe(true);
    expect(result.exodusTargetId).toBe("old");
  });

  it("never selects sekitori — they are JSA-paid", () => {
    const specs = [
      { id: "seki_old", birthYear: 1998, division: "makuuchi" },
      { id: "unsalaried", birthYear: 2008 },
      ...youngRosterSpec(5).map((s, i) => ({ ...s, id: `fill_${i}`, birthYear: 2012 })),
    ];
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD - 1 });
    const target = insolvencyExodusTarget(world, heya);
    expect(target?.id).toBe("unsalaried");
  });

  it("respects the skeleton-crew floor", () => {
    const specs = youngRosterSpec(EXODUS_ROSTER_FLOOR).map((s, i) => ({
      ...s,
      id: `crew_${i}`,
      birthYear: 2005,
    }));
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD - 1 });
    expect(insolvencyExodusTarget(world, heya)).toBeUndefined();
  });

  it("does not evaluate when funds are above the critical tier", () => {
    const specs = [...youngRosterSpec(8).map((s, i) => ({ ...s, id: `c_${i}` }))];
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD + 1 });
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(0.3) , exactRunwayBand: "secure" });
    expect(result.shouldInsolvencyExodus).toBe(false);
  });
});

describe("PersonnelAgent — dispatcher execution", () => {
  function decisionsWithPersonnel(personnel: AgentDecisions["personnel"]): AgentDecisions {
    return {
      finance: {
        shouldBuyMyoseki: false,
        shouldInvestInFacilities: false,
        shouldBuildReserves: false,
        riskLevel: "moderate",
      },
      governance: { shouldReduceScandal: false, shouldUsePoliticalFavor: false, shouldSabotageRival: false },
      recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
      rivalry: { escalateRivalry: false, deescalateRivalry: false, targetRivalForMatchmaking: [] },
      narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
      personnel,
    };
  }

  it("force-retire execution retires the selected veteran", () => {
    const specs = [...youngRosterSpec(15), { id: "vet", birthYear: 2010 }];
    const { world, heya } = worldWithRoster(specs);
    const oyakata = ambitiousOyakata();

    const impact = executeAgentDecisions(
      world,
      heya.id,
      decisionsWithPersonnel({
        shouldForceRetire: true,
        forceRetireTargetId: "vet",
        shouldInsolvencyExodus: false,
      }),
      oyakata
    );
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.historicalRikishi.has("vet") || resolved.rikishi.get("vet")?.isRetired).toBe(true);
  });

  it("exodus execution retires the target into financial hardship", () => {
    const specs = [{ id: "old", birthYear: 2000 }, ...youngRosterSpec(7).map((s, i) => ({ ...s, id: `x_${i}` }))];
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD - 1 });
    const oyakata = ambitiousOyakata(0.3);

    const impact = executeAgentDecisions(
      world,
      heya.id,
      decisionsWithPersonnel({
        shouldForceRetire: false,
        shouldInsolvencyExodus: true,
        exodusTargetId: "old",
      }),
      oyakata
    );
    const resolved = resolveImpacts(world, [impact]);
    const retired = resolved.rikishi.get("old") ?? resolved.historicalRikishi.get("old");
    expect(retired?.isRetired).toBe(true);
    expect(retired?.retirementReason).toBe("Financial Hardship");
  });

  it("unselected personnel flags execute nothing", () => {
    const specs = [{ id: "old", birthYear: 2000 }, ...youngRosterSpec(7).map((s, i) => ({ ...s, id: `y_${i}` }))];
    const { world, heya } = worldWithRoster(specs, { funds: LOAN_ISSUANCE_THRESHOLD - 1 });
    const oyakata = ambitiousOyakata(0.3);

    const impact = executeAgentDecisions(
      world,
      heya.id,
      decisionsWithPersonnel({ shouldForceRetire: false, shouldInsolvencyExodus: false }),
      oyakata
    );
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.rikishi.get("old")?.isRetired).toBeFalsy();
  });
});

describe("austerity staff release (L3)", () => {
  function worldWithStaff(roles: { id: string; role: import("@/engine/types/staff").StaffRole; skill?: number }[], band = "critical") {
    const world = createWorldFixture({ year: 2050 });
    const ids: string[] = [];
    for (const spec of roles) {
      ids.push(spec.id);
      world.staff.set(
        spec.id,
        createStaff(spec.id, {
          role: spec.role,
          skill: spec.skill ?? 5,
          heyaId: "heya-1",
        })
      );
    }
    const heya = createHeyaFixture("heya-1", { staffIds: ids, oyakataId: "oyakata-1" });
    world.heyas.set("heya-1", heya);
    return { world, heya, band };
  }

  it("critical runway targets the lowest-skill non-coach", () => {
    const { world, heya, band } = worldWithStaff([
      { id: "s-coach", role: "technique_coach", skill: 2 },
      { id: "s-admin", role: "administrator", skill: 3 },
      { id: "s-scout", role: "scout", skill: 7 },
    ]);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(), exactRunwayBand: band });
    expect(result.fireStaffId).toBe("s-admin");
  });

  it("coaches are never targeted even when weakest — the skeleton crew", () => {
    const { world, heya, band } = worldWithStaff([
      { id: "s-coach", role: "technique_coach", skill: 1 },
      { id: "s-admin", role: "administrator", skill: 6 },
    ]);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(), exactRunwayBand: band });
    expect(result.fireStaffId).toBe("s-admin");
  });

  it("secure runway never releases staff — austerity is distress-coupled", () => {
    const { world, heya } = worldWithStaff([
      { id: "s-admin", role: "administrator", skill: 3 },
      { id: "s-scout", role: "scout", skill: 7 },
    ]);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(), exactRunwayBand: "secure" });
    expect(result.fireStaffId).toBeUndefined();
  });

  it("an all-coach skeleton produces no target", () => {
    const { world, heya, band } = worldWithStaff([
      { id: "s-coach", role: "technique_coach", skill: 2 },
      { id: "s-cond", role: "conditioning_coach", skill: 3 },
    ]);
    const result = spawnPersonnelAgent({ world, heya, oyakata: ambitiousOyakata(), exactRunwayBand: band });
    expect(result.fireStaffId).toBeUndefined();
  });
});
