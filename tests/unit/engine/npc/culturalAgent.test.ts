import { describe, expect, it } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { spawnCulturalAgent } from "@/engine/npc/agents/CulturalAgent";
import { executeAgentDecisions } from "@/engine/npc/execution";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { projectNPCAgentActivity } from "@/presenters/projections/npcAgentProjections";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import type { WorldState } from "@/engine/types/world";

function culturalFixture(
  options: { tradition?: number; funds?: number; cultureMemoryWeek?: number } = {}
) {
  const tradition = options.tradition ?? 90;
  const heya = createHeyaFixture("h-npc", {
    oyakataId: "o-npc",
    rikishiIds: ["r-1"],
    funds: options.funds ?? 10_000_000,
    runwayBand: "comfortable",
  });
  const oyakata = createOyakataFixture("o-npc", {
    heyaId: "h-npc",
    archetype: tradition >= 70 ? "traditionalist" : "scientist",
    // tradition param stays on the legacy 0–100 caller scale; canonical at the boundary.
    traits: {
      starBias: 0.5,
      patience: 0.5,
      riskTolerance: 0.4,
      identityRigidity: tradition / 100,
      welfareSensitivity: 0.6, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
  if (options.cultureMemoryWeek !== undefined) {
    oyakata.memory = {
      observations: [],
      coreDirectives: [],
      lastConsolidationTick: 0,
      planHistory: [],
      decisionHistory: [],
      opponentModels: {},
      lastExecutedAt: { culture: options.cultureMemoryWeek },
    };
  }
  const rikishi = createRikishiFixture("r-1", {
    heyaId: "h-npc",
    personId: "p-1",
    division: "makuuchi",
    currentBashoWins: 3,
    currentBashoLosses: 6,
  });
  const basePerson = createPersonIdentity({ id: "p-1", seed: "npc-culture", birthYear: 1985 });
  const person = { ...basePerson, birthDate: { year: 1985, month: 5, day: 12 } };
  const world = createWorldFixture({
    seed: "npc-culture-world",
    year: 2026,
    week: 2,
    calendar: { year: 2026, month: 1, currentDay: 10, currentWeek: 2 },
    heyas: new Map([["h-npc", heya]]),
    oyakata: new Map([["o-npc", oyakata]]),
    rikishi: new Map([["r-1", rikishi]]),
    activeRikishiIds: new Set(["r-1"]),
    personIdentities: new Map([["p-1", person]]),
  });
  return { world, heya, oyakata, rikishi, person };
}

function decisionsWithCulture(culture: NonNullable<AgentDecisions["culture"]>): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: false,
      shouldBuildReserves: true,
      riskLevel: "moderate",
    },
    governance: {
      shouldReduceScandal: false,
      shouldUsePoliticalFavor: false,
      shouldSabotageRival: false,
    },
    recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
    rivalry: { escalateRivalry: false, deescalateRivalry: false, targetRivalForMatchmaking: [] },
    narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
    culture,
  };
}

describe("NPC cultural agent", () => {
  it("prioritizes a yakudoshi rikishi for yakubarai through canonical person identity", () => {
    const { world, heya, oyakata } = culturalFixture({ tradition: 90 });
    const result = spawnCulturalAgent({ world, heya, oyakata });
    expect(result.shouldAct).toBe(true);
    expect(result.targetPersonId).toBe("p-1");
    expect(result.ritual).toBe("yakubarai");
    expect(result.reasoning.join(" ")).toContain("yakudoshi");
  });

  it("skeptical low-tradition oyakata do not automatically buy rituals", () => {
    const { world, heya, oyakata } = culturalFixture({ tradition: 10 });
    const result = spawnCulturalAgent({ world, heya, oyakata });
    expect(result.shouldAct).toBe(false);
  });

  it("is reachable from the canonical weekly NPC decision pipeline", () => {
    const { world } = culturalFixture({ tradition: 95 });
    const decision = makeNPCWeeklyDecision(world, "h-npc");
    expect(decision.agentDecisions?.culture?.targetPersonId).toBe("p-1");
    expect(decision.agentDecisions?.culture?.ritual).toBe("yakubarai");
  });

  it("execution uses the same paid cultural service, records the effect, and surfaces a feed-visible decision", () => {
    const { world, oyakata } = culturalFixture();
    const impact = executeAgentDecisions(
      world,
      "h-npc",
      decisionsWithCulture({
        shouldAct: true,
        targetPersonId: "p-1",
        action: "ritual",
        ritual: "yakubarai",
        reason: "yakudoshi purification",
      }),
      oyakata
    );
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.heyas.get("h-npc")?.funds).toBe(9_850_000);
    expect(
      resolved.narrative.culture?.heyas["h-npc"]?.activeEffects?.["p-1"]?.trainingMultiplier
    ).toBeGreaterThanOrEqual(0.99);
    const feed = projectNPCAgentActivity(resolved);
    expect(
      feed.decisions.some(
        (d) => d.category === "culture" && d.decision.includes("Cultural observance")
      )
    ).toBe(true);
  });

  it("does not execute while the NPC culture domain cooldown is active", () => {
    const { world, oyakata } = culturalFixture({ cultureMemoryWeek: 2 });
    const impact = executeAgentDecisions(
      world,
      "h-npc",
      decisionsWithCulture({
        shouldAct: true,
        targetPersonId: "p-1",
        action: "ritual",
        ritual: "yakubarai",
        reason: "yakudoshi purification",
      }),
      oyakata
    );
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.heyas.get("h-npc")?.funds).toBe(10_000_000);
    expect(resolved.narrative.culture?.heyas["h-npc"]?.payments ?? {}).toEqual({});
  });
});
