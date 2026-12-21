import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { WorldState } from "@/engine/types/world";

vi.mock("@/engine/history/prestige", () => ({
  runPrestigeDecay: vi.fn(() => ({ metadata: { source: "prestige" } })),
}));
vi.mock("@/engine/governance/services/governanceReview", () => ({
  runGovernanceReview: vi.fn(() => ({ metadata: { source: "governance" } })),
  runAIMetaDrift: vi.fn(() => ({ metadata: { source: "aiMeta" } })),
  runRetirements: vi.fn(() => ({
    metadata: { source: "retirements", vacanciesByHeyaId: {} },
  })),
}));
vi.mock("@/engine/history/records", () => ({
  onBashoEnded: vi.fn(() => ({ metadata: { source: "records" } })),
}));
vi.mock("@/engine/economy/SponsorshipService", () => ({
  processSponsorChurn: vi.fn(() => ({ metadata: { source: "sponsors" } })),
  adjustKoenkaiBandToPrestige: vi.fn(() => ({ metadata: { source: "koenkaiBand" } })),
}));
vi.mock("@/engine/lifecycle/naturalization", () => ({
  checkNaturalizations: vi.fn(() => ({ metadata: { source: "naturalization" } })),
}));
vi.mock("@/engine/history/archival", () => ({
  runRetiredRikishiSummarization: vi.fn(() => ({
    metadata: { source: "runRetiredRikishiSummarization" },
  })),
}));
vi.mock("@/engine/lifecycle/RegistryService", () => ({
  runCareerJournalUpdates: vi.fn(() => ({ metadata: { source: "careerJournal" } })),
  openRecruitmentWindow: vi.fn(() => ({ metadata: { source: "recruitment" } })),
}));
vi.mock("@/engine/history/history", () => ({
  runHistoryUpdates: vi.fn(() => ({ metadata: { source: "history" } })),
}));
vi.mock("@/engine/governance/services/ScandalService", () => ({
  runElections: vi.fn(() => ({ metadata: { source: "elections" } })),
}));
vi.mock("@/engine/media/MediaService", () => ({
  processWeeklyMediaBoundary: vi.fn(() => ({ metadata: { source: "media" } })),
  snapshotMediaHeatForBasho: vi.fn((s: unknown) => s),
}));
vi.mock("@/engine/generation/TalentPoolService", () => ({
  fillVacanciesForNPC: vi.fn(),
  finalizeSignedCandidates: vi.fn(),
}));

import { runPostBashoResolution } from "@/engine/core/SimulationRunner";
import * as ImpactResolver from "@/engine/core/ImpactResolver";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(ImpactResolver, "resolveImpacts").mockImplementation((world: WorldState) => ({
    ...world,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Bug N: runPostBashoResolution does not mutate input world (no Object.assign)", () => {
  it("returns a new WorldState instead of mutating the input", () => {
    const world = makeMockWorld({ calendar: { currentWeek: 1, month: 1 } });
    const originalWeek = world.week;
    const result = runPostBashoResolution(world);
    // The input world should not be mutated
    expect(world.week).toBe(originalWeek);
    expect(world).not.toBe(result);
    // The result should be a WorldState (not void)
    expect(result).toBeTruthy();
    expect(typeof result).toBe("object");
  });
});
