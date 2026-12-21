import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as TalentPoolService from "@/engine/generation/TalentPoolService";
import * as RegistryService from "@/engine/lifecycle/RegistryService";
import * as NPCStrategyService from "@/engine/npc/strategy/NPCStrategyService";
import { SeededRNG } from "@/engine/core/rng";
import { EventBus } from "@/engine/events/events";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { mockPerceptionSnapshot, mockTalentPoolState, mockBashoResult } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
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
    const candidate = MockFactory.createCandidate("c1", {
      name: "Prospect",
      birthYear: 2008,
      talentSeed: 95,
      availabilityState: "in_talks",
      competingSuitors: [{ heyaId: "heya-1", interestBand: "all_in", offerType: "standard", deadlineWeek: 1 }],
    });
    const world = makeMockWorld({
      week: 2,
      year: 2026,
      dayIndexGlobal: 1,
      heyas: new Map([[ "heya-1", mockHeya("heya-1", { name: "Test Heya", reputation: 50 }) ]]),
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
    const r1 = mockRikishi("r1", { shikona: "Wrestler 1", careerWins: 100, currentBashoWins: 1 });
    const world = makeMockWorld({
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

  it("NPCStrategyService resolves dynamic philosophy labels", () => {
    const perception = mockPerceptionSnapshot({ rikishiPerceptions: [], rosterSize: 0 });
    const rng = new SeededRNG("test");

    // Correct order: (perception, riskAppetite, welfareDiscipline, mood, complianceCap, philosophy, providedRng)
    const result = NPCStrategyService.decideTrainingIntensity(
      perception,
      0.5,
      0.5,
      undefined,
      undefined,
      "underdog_hunter",
      rng
    );

    expect(result.reason).toContain("Experimental Training");
  });
});
