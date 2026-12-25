import { describe, it, expect, beforeEach } from "vitest";
import { InfrastructureService } from "@/engine/economy/InfrastructureService";
import * as TalentPoolScouting from "@/engine/generation/TalentPoolScouting";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import { createHeyaFixture, createWorldFixture, createOyakataFixture, createCandidate } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Id } from "@/engine/types/common";

function makePoolState(
  poolType: "high_school" | "university" | "foreign",
  candidatesVisible: string[] = []
): import("@/engine/types/talent").TalentPoolState {
  return {
    poolId: `pool-${poolType}`,
    poolType,
    refreshCadence: "yearly",
    populationCap: 100,
    hiddenReserveCap: 20,
    candidatesVisible,
    candidatesHidden: [],
    lastRefreshWeek: 1,
    scarcityBand: "normal",
    qualityBand: "normal",
  };
}

describe("Phase 5 Depth: Institutional Power & Regional Mastery", () => {
  let mockWorld: WorldState;

  beforeEach(() => {
    mockWorld = createWorldFixture({
      year: 2026,
      week: 1,
      playerHeyaId: "heya_1",
      heyas: new Map<string, Heya>([
        [
          "heya_1",
          createHeyaFixture("heya_1", {
            funds: 1000_000_000,
            regionalPresence: { Mongolia: 10, Georgia: 85 },
            trainingPhilosophy: {
              focusBias: "power",
              intensityBias: "grueling",
              recruitmentBias: "domestic",
              transitionProgress: 0,
            },
          }),
        ],
      ]),
      recruitment: {
        talentPool: {
          candidates: {
            c_1: createCandidate("c_1", {
              name: "Candidate 1",
              nationality: "Mongolia",
              originRegion: "Mongolia",
              visibilityBand: "hidden",
              birthYear: 2006,
              weightPotentialKg: 140,
              style: "yotsu",
              archetype: "yotsu",
              poolType: "foreign",
            }),
            c_2: createCandidate("c_2", {
              name: "Candidate 2",
              nationality: "Georgia",
              originRegion: "Georgia",
              visibilityBand: "hidden",
              birthYear: 2006,
              weightPotentialKg: 140,
              style: "oshi",
              archetype: "oshi",
              poolType: "foreign",
            }),
          },
          pools: {
            foreign: makePoolState("foreign", ["c_1", "c_2"]),
            high_school: makePoolState("high_school"),
            university: makePoolState("university"),
          },
          lastYearlyRefreshYear: 2025,
          version: "1.0.0",
        },
      },
      economy: {},
    });

    // Mock records separately if needed, but WorldState now has proper structures
    mockWorld.history.ledger = [
      {
        id: "basho-2025-kyushu",
        year: 2025,
        bashoNumber: 6,
        bashoName: "kyushu",
        yusho: "legend_1",
        junYusho: ["rival_1"],
        prizes: { yushoAmount: 0, specialPrizes: 0 },
        nextBanzuke: {
          year: 2025,
          bashoNumber: 6,
          divisions: {
            makuuchi: {
              division: "makuuchi",
              slots: [],
              assignments: [
                {
                  rikishiId: "legend_1",
                  position: { rank: "yokozuna", side: "east" },
                },
              ],
            },
            juryo: { division: "juryo", slots: [], assignments: [] },
            makushita: { division: "makushita", slots: [], assignments: [] },
            sandanme: { division: "sandanme", slots: [], assignments: [] },
            jonidan: { division: "jonidan", slots: [], assignments: [] },
            jonokuchi: { division: "jonokuchi", slots: [], assignments: [] },
          },
        },
      },
    ];
  });

  describe("Pillar 1: Foreign Academy Gating", () => {
    it("should prevent building an academy if presence is below 80", () => {
      // Mongolia presence is 10
      const impact = InfrastructureService.startConstruction(
        mockWorld,
        "heya_1",
        "academy_mongolia"
      );
      // Finding log for failed requirements
      const events = impact.events || [];
      const failEvent = events.find(
        (e) =>
          e.type === "CONSTRUCTION_STARTED" &&
          (e.data as { status?: string }).status === "failed_requirements"
      );
      expect(typeof failEvent).toBe("object");
    });

    it("should allow building an academy if presence is 80 or higher", () => {
      // Georgia presence is 85
      const impact = InfrastructureService.startConstruction(
        mockWorld,
        "heya_1",
        "academy_georgia"
      );
      // Success case
      const events = impact.events || [];
      const successEvent = events.find(
        (e) => e.type === "CONSTRUCTION_STARTED" && !(e.data as { status?: string }).status
      );
      expect(typeof successEvent).toBe("object");
    });
  });

  describe("Pillar 2: Regional Scouting Gating (Fog of War)", () => {
    it("should hide foreign candidates from regions with low presence (< 40)", () => {
      const visible = TalentPoolScouting.listVisibleCandidates(mockWorld, "foreign");
      // c_1 is Mongolia (10 presence) -> should be hidden
      // c_2 is Georgia (85 presence) -> should be visible
      expect(visible.map((c: { candidateId: string }) => c.candidateId)).not.toContain("c_1");
      expect(visible.map((c: { candidateId: string }) => c.candidateId)).toContain("c_2");
    });
  });

  describe("Pillar 3: Institutional Style Drift", () => {
    it("should gradually transition training philosophy over multiple ticks", () => {
      const heya = mockWorld.heyas.get("heya_1");
      if (!heya) throw new Error("Heya not found");
      let phil = heya.trainingPhilosophy;
      if (!phil) throw new Error("Philosophy not found");

      // Start succession to Scientist (Technique/Scientific)
      const incomingOyakata = createOyakataFixture("new_oyakata", {
        archetype: "scientist",
      });
      phil = TrainingPhilosophyService.evolveForSuccessor(phil, incomingOyakata);

      expect(phil.transitionProgress).toBe(0);
      expect(phil.targetFocusBias).toBe("technique");

      // Tick 1 (Year 1) -> 25%
      phil = TrainingPhilosophyService.tickPhilosophyDrift(phil);
      expect(phil.transitionProgress).toBe(0.25);
      expect(phil.focusBias).toBe("power"); // Still power

      // Tick 4 (Year 4) -> 100%
      phil = TrainingPhilosophyService.tickPhilosophyDrift(phil); // 0.5
      phil = TrainingPhilosophyService.tickPhilosophyDrift(phil); // 0.75
      phil = TrainingPhilosophyService.tickPhilosophyDrift(phil); // 1.0

      // W6.5 state-machine cleanup: a completed transition leaves no residue —
      // the progress field is deleted rather than parked at 1.0, so future
      // regime shifts can initiate (the in-progress guard keys on presence).
      expect(phil.transitionProgress).toBeUndefined();
      expect(phil.focusBias).toBe("technique"); // Finally transitioned
      expect(phil.targetFocusBias).toBeUndefined();
    });
  });
});
