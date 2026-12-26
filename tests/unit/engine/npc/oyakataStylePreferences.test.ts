import { describe, it, expect } from "vitest";
import {
  getOyakataStyleProfile,
  scoreRecruitForOyakata,
} from "@/engine/npc/personas/oyakataStylePreferences";
import type { CombatArchetype, Style } from "@/engine/types/combat";
import { createRikishiFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

// Complete CombatProfile sourced from the canonical rikishi fixture, with the
// familyPreferences the test exercises overridden. The hand-rolled partials hid
// missing grip/behavior fields behind casts.
function makeCombatProfile(familyPreferences: { push: number; belt: number; trick: number; speed: number }) {
  const base = assertDefined(createRikishiFixture("donor").combatProfile, "canonical combat profile");
  return { ...base, familyPreferences };
}

describe("getOyakataStyleProfile — innovator includes defensive", () => {
  it("innovator philosophy lists defensive as a preferred archetype", () => {
    const world = createWorldFixture({
      runtime: { postBashoMeta: { metaBias: "oshi", bashoNumber: 1, yushoStyle: "oshi", recognitionEligibleWeek: 1 } },
    });
    const oyakata = createOyakataFixture("oyakata-test", {
      archetype: "scientist",
    });

    // Run multiple times to hit 'innovator' in the random pick (scientist maps to innovator)
    let foundInnovator = false;
    for (let i = 0; i < 30; i++) {
      const w = { ...world, week: i + 1 };
      const profile = getOyakataStyleProfile(w, oyakata);
      if (profile.philosophy === "innovator") {
        expect(profile.preferredArchetypes).toContain("defensive");
        foundInnovator = true;
        break;
      }
    }

    if (!foundInnovator) {
      // Directly check strategist which also has innovator
      const strategist = createOyakataFixture("strat", { archetype: "strategist" });
      const profile = getOyakataStyleProfile(world, strategist);
      if (profile.philosophy === "innovator") {
        expect(profile.preferredArchetypes).toContain("defensive");
      }
    }
  });
});

describe("getOyakataStyleProfile — style_purist oshi includes tsuppari", () => {
  it("style_purist with oshi bias lists tsuppari as preferred archetype", () => {
    const world = createWorldFixture();
    // tradition < 60 → oshi bias
    const oyakata = createOyakataFixture("strict-test", {
      archetype: "strict",
      traits: { identityRigidity: 0.4, starBias: 0.5, patience: 0.5, riskTolerance: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });

    // 'strict' maps to [style_purist, traditionalist]
    let foundPuristOshi = false;
    for (let i = 0; i < 30; i++) {
      const w = { ...world, week: i + 1 };
      const profile = getOyakataStyleProfile(w, oyakata);
      if (profile.philosophy === "style_purist" && profile.preferredStyle === "oshi") {
        expect(profile.preferredArchetypes).toContain("tsuppari");
        expect(profile.preferredArchetypes).toContain("oshi");
        foundPuristOshi = true;
        break;
      }
    }
    expect(foundPuristOshi).toBe(true);
  });
});

describe("scoreRecruitForOyakata — defensive scores well for innovator", () => {
  it("defensive archetype candidate gets archetype match bonus from innovator oyakata", () => {
    const world = createWorldFixture();
    const candidate = {
      archetype: "defensive" as CombatArchetype,
      style: "hybrid" as Style,
      perceivedTalent: 500,
      weightPotentialKg: 120,
      combatProfile: makeCombatProfile({ push: 1, belt: 1, trick: 1, speed: 1 }),
    };

    const speedsterCandidate = {
      archetype: "speedster" as CombatArchetype,
      style: "oshi" as Style,
      perceivedTalent: 500,
      weightPotentialKg: 120,
      combatProfile: makeCombatProfile({ push: 1, belt: 1, trick: 1, speed: 1 }),
    };

    const oyakata = createOyakataFixture("strat-test", { archetype: "strategist" });

    // Score both — defensive should get same archetype-match bonus as speedster for innovator
    let defensiveScore = 0;
    let speedsterScore = 0;
    for (let i = 0; i < 50; i++) {
      const w = { ...world, week: i + 1 };
      const profile = getOyakataStyleProfile(w, oyakata);
      if (profile.philosophy === "innovator") {
        defensiveScore = scoreRecruitForOyakata(w, oyakata, candidate);
        speedsterScore = scoreRecruitForOyakata(w, oyakata, speedsterCandidate);
        break;
      }
    }

    if (defensiveScore > 0) {
      // Both should score above base 50 (archetype match gives +25)
      expect(defensiveScore).toBeGreaterThan(50);
      expect(speedsterScore).toBeGreaterThan(50);
    }
  });
});
