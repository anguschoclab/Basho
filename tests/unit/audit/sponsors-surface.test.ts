/**
 * Phase 2c: Sponsors surface regression tests.
 *
 * Proves that SponsorContractService is invoked from phase05_monthly_boundary
 * and that SponsorManagementPage uses projectSponsorUIDigest.
 */

import { describe, it, expect } from "vitest";
import { join } from "path";
import { readSrcFile } from "@tests/helpers/fsScan";

const ROOT = join(__dirname, "../../../");

describe("SponsorContractService — tick phase wiring", () => {
  it("renewSponsorContract is imported and called by phase05_monthly_boundary", () => {
    const phase = readSrcFile("engine/tick/phases/phase05_monthly_boundary.ts");
    expect(phase).toContain("renewSponsorContract");
    expect(phase).toMatch(/renewSponsorContract\s*\(/);
  });

  it("is also imported by engine.worker.ts for player-initiated actions", () => {
    const worker = readSrcFile("engine/worker/commands/economy.ts");
    expect(worker).toContain("renewSponsorContract");
  });

  it("exports renewSponsorContract", () => {
    const svc = readSrcFile("engine/economy/SponsorContractService.ts");
    expect(svc).toContain("export function renewSponsorContract");
  });
});

describe("SponsorManagementPage — UI surface", () => {
  it("uses projectSponsorUIDigest for state projection", () => {
    const page = readSrcFile("pages/SponsorManagementPage.tsx");
    expect(page).toContain("projectSponsorUIDigest");
  });

  it("renders SponsorContractsPanel", () => {
    const page = readSrcFile("pages/SponsorManagementPage.tsx");
    expect(page).toContain("SponsorContractsPanel");
  });

  it("renders SponsorSatisfactionChart", () => {
    const page = readSrcFile("pages/SponsorManagementPage.tsx");
    expect(page).toContain("SponsorSatisfactionChart");
  });

  it("passes sponsor data from digest to chart", () => {
    const page = readSrcFile("pages/SponsorManagementPage.tsx");
    expect(page).toContain("activeSponsors");
    expect(page).toContain("satisfaction");
  });
});

describe("EconomyPage — sponsor panel surface", () => {
  it("renders SponsorsPanel", () => {
    const page = readSrcFile("pages/EconomyPage.tsx");
    expect(page).toContain("SponsorsPanel");
  });
});

describe("SponsorshipHubSections — in-file copy honesty (V22-20)", () => {
  it("derives renewal-window copy from SPONSOR_RENEWAL_WINDOW_WEEKS, not a hardcoded four weeks", () => {
    const sections = readSrcFile("components/economy/SponsorshipHubSections.tsx");
    expect(sections).toContain("SPONSOR_RENEWAL_WINDOW_WEEKS");
    expect(sections).not.toMatch(/Renewal window opens at 4 weeks/);
  });

  it("does not render the data-independent PRIME VISIBILITY market-status badge", () => {
    const sections = readSrcFile("components/economy/SponsorshipHubSections.tsx");
    expect(sections).not.toContain("PRIME VISIBILITY");
  });
});
