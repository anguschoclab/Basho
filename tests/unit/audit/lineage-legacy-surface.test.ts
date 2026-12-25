/**
 * Phase 3b: Lineage & legacy surface regression tests.
 *
 * Proves that BloodlineService, LegacyService, DynastyService, and
 * TrainingPhilosophyService are invoked from their phase call sites
 * and that their effects surface in StablePage, OyakataPage, or HallOfFamePage.
 */

import { describe, it, expect } from "vitest";
import { existsSync } from "fs";
import { join } from "path";
import { readSrcFile, SRC } from "@tests/helpers/fsScan";

const ROOT = join(__dirname, "../../../");

describe("BloodlineService — tick phase wiring", () => {
  it("applyHeritageBonus is called by phase01_week_training", () => {
    const phase = readSrcFile("engine/tick/phases/phase01_week_training.ts");
    expect(phase).toContain("BloodlineService");
    expect(phase).toMatch(/BloodlineService\.applyHeritageBonus/);
  });

  it("exports applyHeritageBonus", () => {
    const svc = readSrcFile("engine/legacy/BloodlineService.ts");
    expect(svc).toContain("applyHeritageBonus");
  });
});

describe("LegacyService — call site wiring", () => {
  it("registerLegacyTrait is called by the unified retirement processor", () => {
    const svc = readSrcFile("engine/lifecycle/processRetirements.ts");
    expect(svc).toContain("LegacyService");
    expect(svc).toMatch(/LegacyService\.registerLegacyTrait/);
  });

  it("the governance retirement path delegates to the unified processor", () => {
    const gr = readSrcFile("engine/governance/services/governanceReview.ts");
    expect(gr).toContain("processAllRetirements");
  });

  it("the CareerService compatibility facade stays extinct (W5.1)", () => {
    // W5.1 removed the production-dead CareerService shim — the unified
    // processor in processRetirements.ts is the only retirement authority.
    expect(existsSync(join(SRC, "engine/lifecycle/CareerService.ts"))).toBe(false);
  });

  it("rollLegacyAncestry is called by CandidateGenerator", () => {
    const cg = readSrcFile("engine/generation/CandidateGenerator.ts");
    expect(cg).toContain("LegacyService");
    expect(cg).toMatch(/LegacyService\.rollLegacyAncestry/);
  });

  it("exports registerLegacyTrait and rollLegacyAncestry", () => {
    const svc = readSrcFile("engine/legacy/LegacyService.ts");
    expect(svc).toContain("registerLegacyTrait");
    expect(svc).toContain("rollLegacyAncestry");
  });
});

describe("DynastyService — tick phase wiring", () => {
  it("tickSuccessionCheck is called by phase06_yearly_boundary", () => {
    const phase = readSrcFile("engine/tick/phases/phase06_yearly_boundary.ts");
    expect(phase).toContain("DynastyService");
    expect(phase).toMatch(/DynastyService\.tickSuccessionCheck/);
  });

  it("exports tickSuccessionCheck", () => {
    const svc = readSrcFile("engine/legacy/DynastyService.ts");
    expect(svc).toContain("tickSuccessionCheck");
  });
});

describe("TrainingPhilosophyService — tick phase wiring", () => {
  it("tickPhilosophyDrift is called by phase06_yearly_boundary", () => {
    const phase = readSrcFile("engine/tick/phases/phase06_yearly_boundary.ts");
    expect(phase).toContain("TrainingPhilosophyService");
    expect(phase).toMatch(/TrainingPhilosophyService\.tickPhilosophyDrift/);
  });

  it("exports tickPhilosophyDrift", () => {
    const svc = readSrcFile("engine/legacy/TrainingPhilosophyService.ts");
    expect(svc).toContain("tickPhilosophyDrift");
  });
});

describe("StablePage — legacy UI surface", () => {
  it("mounts MentorAssignmentPanel for mentor/apprentice wiring", () => {
    const tabs = readSrcFile("components/stable/StablePageTabs.tsx");
    expect(tabs).toContain("MentorAssignmentPanel");
  });

  it("mounts ChronicleRoom for stable history", () => {
    const page = readSrcFile("pages/StablePage.tsx");
    expect(page).toContain("ChronicleRoom");
  });
});

describe("OyakataProfilePage — legacy UI surface", () => {
  it("renders oyakata traits and profile", () => {
    const sections = readSrcFile("components/oyakata/OyakataPageSections.tsx");
    expect(sections).toContain("TRAIT_LABELS");
    expect(sections).toContain("toTraitBand");
  });

  it("uses menteesOf from lineage module", () => {
    // Wave 7 Slice D: the derivation lives in the projections module the page consumes.
    const projections = readSrcFile("presenters/projections/oyakataProjections.ts");
    expect(projections).toContain("menteesOf");
  });
});
