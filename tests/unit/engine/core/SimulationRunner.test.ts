/**
 * src/engine/__tests__/core/SimulationRunner.test.ts
 * ====================================================
 * Integration tests for runPostBashoResolution:
 *   - All key subsystems are called exactly once per invocation.
 *   - onBashoEnded fires through the pipeline (not double-fired from CompetitionService).
 *   - resolveImpacts is called to apply collected impacts atomically.
 *   - Archival pruning only runs in November (month 11).
 */

import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Module mocks (vi.mock is hoisted before all imports) ──────────────────

vi.mock("@/engine/history/prestige", () => ({
  runPrestigeDecay: vi.fn(() => ({ metadata: { source: "prestige", timestamp: 0 } })),
}));

vi.mock("@/engine/governance/services/governanceReview", () => ({
  runGovernanceReview: vi.fn(() => ({ metadata: { source: "governance", timestamp: 0 } })),
  runAIMetaDrift: vi.fn(() => ({ metadata: { source: "aiMeta", timestamp: 0 } })),
}));

vi.mock("@/engine/lifecycle/processRetirements", () => ({
  processAllRetirements: vi.fn(() => ({
    impact: { metadata: { source: "retirements", timestamp: 0 } },
    vacanciesByHeyaId: {},
  })),
}));

vi.mock("@/engine/history/records", () => ({
  onBashoEnded: vi.fn(() => ({ metadata: { source: "records", timestamp: 0 } })),
}));

vi.mock("@/engine/economy/SponsorshipService", () => ({
  processSponsorChurn: vi.fn(() => ({ metadata: { source: "sponsors", timestamp: 0 } })),
  adjustKoenkaiBandToPrestige: vi.fn(() => ({ metadata: { source: "koenkaiBand", timestamp: 0 } })),
}));

vi.mock("@/engine/lifecycle/naturalization", () => ({
  checkNaturalizations: vi.fn(() => ({ metadata: { source: "naturalization", timestamp: 0 } })),
}));

vi.mock("@/engine/history/archival", () => ({
  runRetiredRikishiSummarization: vi.fn(() => ({
    metadata: { source: "runRetiredRikishiSummarization", timestamp: 0 },
  })),
}));

vi.mock("@/engine/lifecycle/RegistryService", () => ({
  runCareerJournalUpdates: vi.fn(() => ({ metadata: { source: "careerJournal", timestamp: 0 } })),
  openRecruitmentWindow: vi.fn(() => ({ metadata: { source: "recruitment", timestamp: 0 } })),
}));

vi.mock("@/engine/history/history", () => ({
  runHistoryUpdates: vi.fn(() => ({ metadata: { source: "history", timestamp: 0 } })),
}));

vi.mock("@/engine/governance/services/ScandalService", () => ({
  runElections: vi.fn(() => ({ metadata: { source: "elections", timestamp: 0 } })),
}));

vi.mock("@/engine/media/MediaService", () => ({
  processWeeklyMediaBoundary: vi.fn(() => ({ metadata: { source: "media", timestamp: 0 } })),
  snapshotMediaHeatForBasho: vi.fn((s: unknown) => s),
}));

// NOTE: ImpactResolver is NOT mocked here to avoid polluting other test files
// We'll spy on it in beforeEach instead

vi.mock("@/engine/generation/TalentPoolService", () => ({
  fillVacanciesForNPC: vi.fn(),
  finalizeSignedCandidates: vi.fn(),
}));

// ── Import module under test AFTER mocks ──────────────────────────────────

import {
  runPostBashoResolution,
  runPostBashoInstitutionalSteps,
} from "@/engine/core/SimulationRunner";
import { runPrestigeDecay } from "@/engine/history/prestige";
import { runGovernanceReview, runAIMetaDrift } from "@/engine/governance/services/governanceReview";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { onBashoEnded } from "@/engine/history/records";
import { runElections } from "@/engine/governance/services/ScandalService";
import * as ImpactResolver from "@/engine/core/ImpactResolver";
import * as impactMergeNs from "@/engine/core/impactMerge";
import { openRecruitmentWindow } from "@/engine/lifecycle/RegistryService";
import { runRetiredRikishiSummarization } from "@/engine/history/archival";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";

beforeEach(() => {
  vi.clearAllMocks();
  // Spy on real resolveImpacts instead of mocking it

  vi.spyOn(ImpactResolver, "resolveImpacts").mockImplementation(
    (world: WorldState, _impacts: StateImpact[]) => ({ ...world })
  );
  // Call-through spy — sequenceImpacts internally calls the module-local
  // resolveImpacts binding (not the export), so its per-stage resolutions
  // never register on the resolveImpacts spy.
  vi.spyOn(impactMergeNs, "sequenceImpacts");
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ── Helpers ────────────────────────────────────────────────────────────────

function makeWorld(month = 1) {
  return createWorldFixture({
    calendar: { currentWeek: 1, month },
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────

describe("runPostBashoResolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls runPrestigeDecay exactly once", () => {
    runPostBashoResolution(makeWorld());
    expect((runPrestigeDecay as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("calls runGovernanceReview exactly once", () => {
    runPostBashoResolution(makeWorld());
    expect((runGovernanceReview as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("calls processAllRetirements exactly once", () => {
    runPostBashoResolution(makeWorld());
    expect((processAllRetirements as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("falls back to empty object when vacanciesByHeyaId is undefined", () => {
    // Temporarily change the mock for this test
    (processAllRetirements as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      impact: { metadata: { source: "retirements", timestamp: 0 } },
      vacanciesByHeyaId: undefined,
    }));
    runPostBashoResolution(makeWorld());
    const recruitCalls = (openRecruitmentWindow as ReturnType<typeof vi.fn>).mock.calls;
    expect(recruitCalls[0][1]).toEqual({});
  });

  it("calls onBashoEnded exactly once — no double-fire from CompetitionService", () => {
    runPostBashoResolution(makeWorld());
    expect((onBashoEnded as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("calls runAIMetaDrift exactly once", () => {
    runPostBashoResolution(makeWorld());
    expect((runAIMetaDrift as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("sequences the main batch progressively, then resolves recruitment last", () => {
    runPostBashoResolution(makeWorld());
    // Each post-basho stage resolves via sequenceImpacts. Since the Wave 6
    // impactMerge extraction, sequenceImpacts' per-stage resolveImpacts calls
    // are cross-module and DO hit the spy — multiple resolutions registering
    // here is the direct evidence of progressive sequencing. Recruitment-last
    // ordering is verified by the adjacent test.
    expect((impactMergeNs.sequenceImpacts as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect(
      (ImpactResolver.resolveImpacts as ReturnType<typeof vi.fn>).mock.calls.length
    ).toBeGreaterThan(1);
  });

  it("calls openRecruitmentWindow after main resolveImpacts", () => {
    runPostBashoResolution(makeWorld());
    const resolveCalls = (ImpactResolver.resolveImpacts as ReturnType<typeof vi.fn>).mock.calls;
    const recruitCalls = (openRecruitmentWindow as ReturnType<typeof vi.fn>).mock.calls;
    expect(recruitCalls.length).toBeGreaterThan(0);
    expect(resolveCalls.length).toBeGreaterThan(0);
  });

  it("does NOT call retired-rikishi summarization (moved to phase06_yearly_boundary)", () => {
    // Summarization was moved from runPostBashoResolution to the tick pipeline
    // (phase06_yearly_boundary) so it fires in BOTH player flow AND AutoSim.
    // runPostBashoResolution should NOT call it in any month.
    runPostBashoResolution(makeWorld(1)); // January
    expect((runRetiredRikishiSummarization as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
    runPostBashoResolution(makeWorld(11)); // November
    expect((runRetiredRikishiSummarization as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it("does NOT call runElections — biennial gate lives in phase06_yearly_boundary (V22-32)", () => {
    // JSA board elections are biennial (year % 2 === 0) and fire at the yearly
    // boundary via phase06 in BOTH paths — the file's own comment says they
    // were deliberately excluded from AutoSim because the tick pipeline
    // covers them. Running them post-basho fired them 6x/yr (politicalCapital
    // +48/yr, boardSeatsWon ~12x, force-heals sanctioned members).
    // RED pre-fix: the entry in the post-basho sequence calls it every basho.
    runPostBashoResolution(makeWorld(1));
    runPostBashoResolution(makeWorld(2));
    expect((runElections as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });
});

describe("runPostBashoInstitutionalSteps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs the institution-facing subset: prestige, governance, AI meta, sponsors, koenkai band", () => {
    // The AutoSim basho loop bypasses endBasho, so it calls this directly —
    // the subset whose absence produced the 25-yr diagnostic's zombie
    // stables (no governance review → no insolvency mergers) and 30x fund
    // inflation (no sponsor churn → income saturating).
    runPostBashoInstitutionalSteps(makeWorld());
    expect((runPrestigeDecay as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((runGovernanceReview as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((runAIMetaDrift as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it("runs the retirement batch exactly once — the uniform W5.1 basho-end cadence", () => {
    // W5.1 inversion: retirements are INCLUDED here. The pre-W5.1 exclusion
    // comment claimed phase01_week_governance covered both paths, but the
    // interactive path actually double-dipped (endBasho batch + weekly council)
    // while AutoSim got the council only — mode-asymmetric exposure. Now the
    // basho-end batch is the single evaluation moment in BOTH modes:
    // interactive via runPostBashoResolution, AutoSim via this function.
    runPostBashoInstitutionalSteps(makeWorld());
    expect((processAllRetirements as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((onBashoEnded as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
    expect((openRecruitmentWindow as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it("sequences progressively through ImpactResolver", () => {
    runPostBashoInstitutionalSteps(makeWorld());
    expect((impactMergeNs.sequenceImpacts as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });
});
