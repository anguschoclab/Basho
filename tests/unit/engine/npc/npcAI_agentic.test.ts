import { describe, it, expect, vi } from "vitest";
import { consolidateOyakataMemory } from "@/engine/npc/handlers";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import * as PersonaService from "@/engine/npc/personas/NPCPersonaService";
import { createHeyaFixture, createWorldFixture, createOyakataFixture, mockPerceptionSnapshot } from "@tests/helpers/utils/factoryCore";
import type { Id } from "@/engine/types/common";

vi.mock("@/engine/npc/personas/NPCPersonaService", () => ({
  getManagerPersona: vi.fn(),
}));

const mockPersona = {
  perception: mockPerceptionSnapshot({ moraleBand: "neutral", runwayBand: "comfortable", rosterSize: 5, rosterStrengthBand: "competitive", rikishiPerceptions: [] }),
  riskAppetite: 0.5,
  welfareDiscipline: 0.5,
  mood: "content",
  archetype: "traditionalist",
  traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  quirks: [],
  styleBias: "neutral",
};

describe("NPC AI Agentic Refactor", () => {
  const heyaId = "heya-1" as Id;
  const oyakataId = "oyakata-1" as Id;

  const world = createWorldFixture({
    week: 1,
    year: 1990,
    recruitment: { npcScoutingPriorities: {} },
    economy: {},
  });

  const heya = createHeyaFixture(heyaId, {
    oyakataId: oyakataId,
  });

  const oyakata = createOyakataFixture(oyakataId, {
    heyaId,
    archetype: "traditionalist",
    mood: "content",
  });

  world.heyas.set(heyaId, heya);
  world.oyakata.set(oyakataId, oyakata);

  describe("Phase 1: Background Consolidation", () => {
    it("should initialize memory! if missing", () => {
      const impact = consolidateOyakataMemory(world, heyaId, mockPerceptionSnapshot({ moraleBand: "neutral" }));
      const updatedWorld = resolveImpacts(world, [impact]);
      const updatedOyakata = updatedWorld.oyakata.get(oyakataId);
      expect(updatedOyakata?.memory?.coreDirectives).toContain("Prioritize traditionalist values");
    });

    it("should flag skeptical conflicts (e.g. morale drop vs content mood)", () => {
      oyakata.mood = "content";
      const impact = consolidateOyakataMemory(world, heyaId, mockPerceptionSnapshot({ moraleBand: "mutinous" }));
      const updatedWorld = resolveImpacts(world, [impact]);
      const updatedOyakata = updatedWorld.oyakata.get(oyakataId);
      const obs = updatedOyakata?.memory?.observations.find((o) => o.type === "alignment");
      expect(obs?.summary).toContain("Unexpected morale collapse");
    });

    it("should prune noise (limit to 10 observations)", () => {
      const workingOyakata = world.oyakata.get(oyakataId);
      if (!workingOyakata) throw new Error("Oyakata not found");
      workingOyakata.memory = {
        observations: [],
        coreDirectives: [],
        lastConsolidationTick: 0,
        planHistory: [],
        decisionHistory: [],
        opponentModels: {},
      };

      const memory = workingOyakata.memory;
      memory.observations = [];
      for (let i = 0; i < 15; i++) {
        memory.observations.push({
          tick: i,
          type: "alignment", // Changed from 'test' to valid type
          summary: `obs ${i}`,
          importance: i,
        });
      }
      const impact = consolidateOyakataMemory(world, heyaId, mockPerceptionSnapshot({ moraleBand: "neutral" }));
      const updatedWorld = resolveImpacts(world, [impact]);
      const updatedOyakata = updatedWorld.oyakata.get(oyakataId);
      const updatedMemory = updatedOyakata?.memory;
      expect(updatedMemory?.observations.length).toBeLessThanOrEqual(10);
      // Ensure most important remains
      expect(updatedMemory?.observations.some((o) => o.importance === 14)).toBe(true);
    });
  });

  describe("Phase 2 & 3: Delegation & Lead Review", () => {
    it("should override worker caution with punishing intensity when furious", () => {
      (PersonaService.getManagerPersona as ReturnType<typeof vi.fn>).mockReturnValue({
        ...mockPersona,
        // High discipline: post-W6 the critical-band retreat is discipline-gated,
        // so the override scenario needs the retreat to fire first. At the
        // fixture's default exactly-0.5 the gate excludes the retreat and the
        // furious branch produces punishing directly, bypassing Lead Review.
        welfareDiscipline: 0.9,
        perception: {
          ...mockPersona.perception,
          welfareRiskBand: "critical", // This forces the Training Worker to be conservative
        },
        mood: "furious",
      });

      const decision = makeNPCWeeklyDecision(world, heyaId);
      expect(decision.mood).toBe("furious");
      expect(decision.trainingIntensity).toBe("punishing");
      expect(decision.reasoning.some((r) => r.includes("[Lead Review]"))).toBe(true);
    });
  });
});
