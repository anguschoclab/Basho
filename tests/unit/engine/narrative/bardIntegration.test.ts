import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as TalentPoolService from "@/engine/generation/TalentPoolService";
import * as RegistryService from "@/engine/lifecycle/RegistryService";
import * as NPCStrategyService from "@/engine/npc/strategy/NPCStrategyService";
import { SeededRNG } from "@/engine/core/rng";
import { EventBus } from "@/engine/events/events";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createCandidate, mockBashoResult, mockPerceptionSnapshot, mockTalentPoolState } from "@tests/helpers/utils/factoryCore";
import type { EngineEvent } from "@/engine/types/events";

function makeEventBusReturn(): EngineEvent {
  return {
    id: "evt-test-1",
    type: "RECRUIT_DISCOVERED",
    phase: "weekly",
    category: "scouting",
    importance: "minor",
    scope: "world",
    title: "test",
    summary: "test",
    week: 1,
    year: 2026,
    data: {},
  };
}

describe("Bard Engine Integration", () => {
  beforeEach(() => {
    vi.spyOn(EventBus, "recruitDiscovered").mockImplementation(() => makeEventBusReturn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("TalentPoolService logs RECRUIT_DISCOVERED with high_talent_signed status", () => {
    const candidate = createCandidate("c1", {
      name: "Prospect",
      birthYear: 2008,
      talentSeed: 95,
      availabilityState: "in_talks",
      competingSuitors: [{ heyaId: "heya-1", interestBand: "all_in", offerType: "standard", deadlineWeek: 1 }],
    });
    const world = createWorldFixture({
      week: 2,
      year: 2026,
      dayIndexGlobal: 1,
      heyas: new Map([[ "heya-1", createHeyaFixture("heya-1", { name: "Test Heya", reputation: 50 }) ]]),
      recruitment: {
        talentPool: mockTalentPoolState(
          { c1: candidate },
          { high_school: { candidatesVisible: ["c1"], candidatesHidden: [] } }
        ),
      },
    });

    const impact = TalentPoolService.tickWeekTalentPool(world);

    // tickWeekTalentPool now returns StateImpact with logged events
    const discoveredEvent = impact.events?.find(
      (e) =>
        e.type === "RECRUIT_DISCOVERED" &&
        (e.data as { status?: string; rikishiId?: string } | undefined)?.status === "high_talent_signed" &&
        (e.data as { status?: string; rikishiId?: string } | undefined)?.rikishiId === candidate.personId
    );
    expect(typeof discoveredEvent).toBe("object");
  });

  it("RegistryService logs LIFECYCLE_EVENT with wins_milestone status", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Wrestler 1", careerWins: 100, currentBashoWins: 1 });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      activeRikishiIds: new Set(["r1"]),
      // runCareerJournalUpdates early-returns without a completed basho in the ledger.
      history: { ledger: [mockBashoResult()] },
    });

    const impact = RegistryService.runCareerJournalUpdates(world);

    // runCareerJournalUpdates now returns StateImpact with logged events
    const milestoneEvent = impact.events?.find(
      (e) =>
        (e.data as { status?: string; rikishiId?: string } | undefined)?.status === "wins_milestone" &&
        (e.data as { status?: string; rikishiId?: string } | undefined)?.rikishiId === "r1"
    );
    expect(typeof milestoneEvent).toBe("object");
  });

  it("NPCStrategyService resolves dynamic culture labels", () => {
    const perception = mockPerceptionSnapshot({ rikishiPerceptions: [], rosterSize: 0 });
    const rng = new SeededRNG("test");

    // W6.5: the reason's dynamic label now reflects the stable's training
    // culture (the institutional tradition), not a recruitment philosophy.
    const result = NPCStrategyService.decideTrainingIntensity({
      perception,
      archetype: "strategist",
      trainingPhilosophy: {
        focusBias: "balanced",
        intensityBias: "grueling",
        recruitmentBias: "domestic",
      },
      yearsInCharge: 0,
      riskAppetite: 0.5,
      welfareDiscipline: 0.9,
      mood: undefined,
      complianceCap: undefined,
      providedRng: rng,
    });

    expect(result.reason).toContain("Grueling house tradition");
  });
});
