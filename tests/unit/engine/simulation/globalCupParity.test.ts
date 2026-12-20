import { describe, it, expect } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { GlobalCupService } from "@/engine/economy/GlobalCupService";
import { TalentPoolService } from "@/engine/generation/TalentPoolService";
import { mockTalentPoolState } from "@tests/unit/engine/utils";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

describe("Global Cup & Talent Pool Parity", () => {
  it("SHOULD pick challengers from the talent pool if available", () => {
    const world = generateInitialWorld("test-seed-gc");

    // Inject a specific foreign candidate into a cleared pool — genesis now
    // seeds foreign candidates of its own, so the test must control the field
    // to assert that the cup picks the best available pool candidate.
    const foreignCandidateId = "cd_mongolian_beast";
    world.recruitment.talentPool = TalentPoolService.ensureTalentPoolState(world);
    const tp = world.recruitment.talentPool;
    tp.candidates = {};
    for (const pt of ["high_school", "university", "foreign"] as const) {
      tp.pools[pt] = { ...tp.pools[pt], candidatesHidden: [], candidatesVisible: [] };
    }
    tp.candidates[foreignCandidateId] = MockFactory.createCandidate(foreignCandidateId, {
      name: "Mongolian Beast",
      nationality: "Mongolia",
      talentSeed: 99,
      availabilityState: "available",
      birthYear: world.year - 22,
    });

    const participants = GlobalCupService.selectParticipants(world);
    const challenger = participants.find((p) => p.isChallenger && p.nationality === "Mongolia");

    expect(challenger).toBeDefined();
    expect(challenger?.rikishiId).toBe(foreignCandidateId);
    expect(challenger?.shikona).toBe("Mongolian Beast");
  });

  it("SHOULD fallback to generated challengers if talent pool is empty", () => {
    const world = generateInitialWorld("test-seed-gc-fallback");
    // Ensure no foreign candidates
    world.recruitment.talentPool = { ...mockTalentPoolState(), candidates: {} };

    const participants = GlobalCupService.selectParticipants(world);
    const challengers = participants.filter((p) => p.isChallenger);

    expect(challengers.length).toBe(2);
    expect(challengers[0].rikishiId).toContain("challenger");
  });
});
