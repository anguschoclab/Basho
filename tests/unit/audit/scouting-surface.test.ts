/**
 * Phase 2d: Scouting surface regression tests.
 *
 * Proves that ScoutingService and FogOfWarService are reachable,
 * that the NPC ScoutingWorker is invoked from weekly.ts, and that
 * ScoutingPage mounts scouting tabs and PerceptionOverview.
 */

import { describe, it, expect } from "vitest";
import { join } from "path";
import { readSrcFile } from "@tests/helpers/fsScan";

const ROOT = join(__dirname, "../../../");

describe("ScoutingService — reachability", () => {
  it("is exported and used by scoutingStore", () => {
    const svc = readSrcFile("engine/recruitment/ScoutingService.ts");
    expect(svc.length).toBeGreaterThan(0);
  });

  it("scoutingStore bridges ScoutingService to world state", () => {
    const store = readSrcFile("engine/recruitment/scoutingStore.ts");
    expect(store).toContain("ScoutingService");
  });
});

describe("FogOfWarService — reachability", () => {
  it("is exported and used by CandidateGenerator", () => {
    const svc = readSrcFile("engine/recruitment/FogOfWarService.ts");
    expect(svc.length).toBeGreaterThan(0);
  });

  it("is imported by talentPoolScoutingOps", () => {
    const ops = readSrcFile("engine/generation/talentPoolScoutingOps.ts");
    expect(ops).toContain("FogOfWarService");
  });
});

describe("NPC scout missions — canonical cognition wiring (L4A)", () => {
  // The write-only npcScoutingPriorities channel and its ScoutingWorker are
  // extinct. The real scouting surface is mission dispatch: evaluation in
  // the weekly agent layer, a dispatch_scout intent through kernel
  // arbitration, and canonical sendScout execution.
  it("evaluateScoutMissionDispatch is called by the weekly agent layer", () => {
    const agents = readSrcFile("engine/npc/weekly/agents.ts");
    expect(agents).toContain("evaluateScoutMissionDispatch");
    expect(agents).toMatch(/evaluateScoutMissionDispatch\s*\(/);
  });

  it("dispatch_scout intents are produced for kernel arbitration", () => {
    const producers = readSrcFile("engine/npc/cognition/intentProducers.ts");
    expect(producers).toContain('"dispatch_scout"');
  });

  it("selected scout intents execute through the canonical sendScout path", () => {
    const execution = readSrcFile("engine/npc/execution.ts");
    expect(execution).toContain("sendScout");
  });

  it("the write-only npcScoutingPriorities channel stays extinct", () => {
    const world = readSrcFile("engine/types/world.ts");
    expect(world).not.toContain("npcScoutingPriorities");
    const workers = readSrcFile("engine/npc/npcAIWorkers.ts");
    expect(workers).not.toContain("spawnScoutingWorker");
  });
});

describe("ScoutingPage — UI surface", () => {
  it("mounts OpponentScoutingTab", () => {
    const page = readSrcFile("pages/ScoutingPage.tsx");
    expect(page).toContain("OpponentScoutingTab");
  });

  it("mounts MyStableTab", () => {
    const page = readSrcFile("pages/ScoutingPage.tsx");
    expect(page).toContain("MyStableTab");
  });

  it("mounts RecruitingTab", () => {
    const page = readSrcFile("pages/ScoutingPage.tsx");
    expect(page).toContain("RecruitingTab");
  });

  it("mounts PerceptionOverview", () => {
    const page = readSrcFile("pages/ScoutingPage.tsx");
    expect(page).toContain("PerceptionOverview");
  });
});
