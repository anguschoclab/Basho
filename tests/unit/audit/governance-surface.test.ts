/**
 * Phase 2a: Governance surface regression tests.
 *
 * Proves that YokozunaService, ScandalService (via evaluateScandals), KihakuService,
 * and PoliticalFavorsService are invoked from their call sites and that
 * GovernancePage reads scandal/politicalCapital/welfare state via projections.
 */

import { describe, it, expect } from "vitest";
import { join } from "path";
import { readSrcFile } from "@tests/helpers/fsScan";

const ROOT = join(__dirname, "../../../");

describe("YokozunaService — tick phase wiring", () => {
  it("is imported and called by phase01_week_governance", () => {
    const phase = readSrcFile("engine/tick/phases/phase01_week_governance.ts");
    expect(phase).toContain("YokozunaService");
  });
});

describe("W5.1 uniform retirement cadence — extinction guards", () => {
  it("the weekly council no longer evaluates retirements (basho-end batch is the only path)", () => {
    // W5.1: processAllRetirements was removed from the post_basho weekly tick —
    // it duplicated the endBasho batch, making interactive exposure 12/yr vs
    // AutoSim's 6/yr and compounding the weeklyProb conversion mismatch. The
    // basho-end batch (runPostBashoResolution / runPostBashoInstitutionalSteps)
    // is now the single uniform evaluation moment. See
    // docs/audit/d24-attrition-decomposition.md §F-b/F-c.
    const phase = readSrcFile("engine/tick/phases/phase01_week_governance.ts");
    expect(phase).not.toContain("processAllRetirements");
  });

  it("both basho-end resolution paths include the retirement batch", () => {
    const runner = readSrcFile("engine/core/SimulationRunner.ts");
    // interactive path
    expect(runner).toContain("processAllRetirements");
    // both call sites present: resolution destructures vacancies, institutional uses .impact
    expect(runner).toContain("processAllRetirements(w).impact");
  });
});

describe("ScandalService — evaluateScandals wiring", () => {
  it("evaluateScandals is imported and called by phase01_week_governance", () => {
    const phase = readSrcFile("engine/tick/phases/phase01_week_governance.ts");
    expect(phase).toContain("evaluateScandals");
  });

  it("runElections is imported and called by phase06_yearly_boundary", () => {
    const phase = readSrcFile("engine/tick/phases/phase06_yearly_boundary.ts");
    expect(phase).toContain("runElections");
  });
});

describe("KihakuService — call site wiring", () => {
  it("is imported and called by BanzukePublisher", () => {
    const pub = readSrcFile("engine/banzuke/publish/performance.ts");
    expect(pub).toContain("KihakuService");
    expect(pub).toMatch(/KihakuService\.calculateScore/);
    expect(pub).toMatch(/KihakuService\.extractFromBasho/);
  });

  it("exports calculateScore and extractFromBasho", () => {
    const svc = readSrcFile("engine/governance/services/KihakuService.ts");
    expect(svc).toContain("calculateScore");
    expect(svc).toContain("extractFromBasho");
  });
});

describe("PoliticalFavorsService — call site wiring", () => {
  it("is imported and used by engine.worker.ts", () => {
    const worker = readSrcFile("engine/worker/commands/governance.ts");
    expect(worker).toContain("PoliticalFavorsService");
    expect(worker).toMatch(/PoliticalFavorsService\.requestFavor/);
  });

  it("exports requestFavor and POLITICAL_FAVORS", () => {
    const svc = readSrcFile("engine/governance/services/PoliticalFavorsService.ts");
    expect(svc).toContain("requestFavor");
    expect(svc).toContain("POLITICAL_FAVORS");
  });
});

describe("GovernancePage — UI surface", () => {
  it("uses projectGovernanceDerived projection", () => {
    const page = readSrcFile("pages/GovernancePage.tsx");
    const hook = readSrcFile("hooks/useGovernanceDerived.tsx");
    expect(page).toContain("useGovernanceDerived");
    expect(hook).toContain("projectGovernanceDerived");
  });

  it("renders scandal score and band from projection", () => {
    const hook = readSrcFile("hooks/useGovernanceDerived.tsx");
    expect(hook).toContain("scandal");
    expect(hook).toContain("SCANDAL_LABELS");
  });

  it("renders welfare state and compliance status", () => {
    const hook = readSrcFile("hooks/useGovernanceDerived.tsx");
    expect(hook).toContain("welfare");
    expect(hook).toContain("complianceState");
  });

  it("renders governance history and pending rulings", () => {
    const hook = readSrcFile("hooks/useGovernanceDerived.tsx");
    expect(hook).toContain("governanceHistory");
    expect(hook).toContain("pendingRulings");
  });

  it("renders faction list with influence values", () => {
    const hook = readSrcFile("hooks/useGovernanceDerived.tsx");
    expect(hook).toContain("factionList");
    expect(hook).toContain("influence");
  });
});

describe("governanceProjections — state field mapping", () => {
  it("maps scandalScore, politicalCapital, and welfare state", () => {
    const proj = readSrcFile("presenters/projections/governanceProjections.ts");
    expect(proj).toContain("scandalScore");
    expect(proj).toContain("politicalCapital");
    expect(proj).toContain("scandalBand");
  });
});

describe("myosekiMarket — tick wiring", () => {
  it("generateMyosekiMarket is called by WorldFactory", () => {
    const factory = readSrcFile("engine/generation/WorldFactory.ts");
    expect(factory).toContain("generateMyosekiMarket");
  });

  it("tickMyosekiMarket is imported and called by phase01_week_governance", () => {
    const phase = readSrcFile("engine/tick/phases/phase01_week_governance.ts");
    expect(phase).toContain("tickMyosekiMarket");
  });
});
