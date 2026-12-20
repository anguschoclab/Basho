import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/**
 * V22-20 — every sponsor surface consumes the canonical tier label map.
 *
 * Canonical labels (constants/ui/labels.ts): T0 Local, T1 Regional,
 * T2 Notable, T3 Prominent, T4 Major, T5 Elite. The defect class is
 * contradictory per-surface tables and raw tier-code rendering; the sweep
 * covers every sponsor UI file, including the two positive-control surfaces
 * that already comply.
 */

const SPONSOR_LABEL_SURFACES = [
  "src/components/economy/SponsorsPanelSections.tsx",
  "src/components/dashboard/SponsorRecruitmentWidget.tsx",
  "src/components/economy/SponsorContractsPanel.tsx",
  "src/components/economy/SponsorshipHubSections.tsx",
  "src/components/economy/SponsorSatisfactionChart.tsx",
];

describe("sponsor tier labels", () => {
  it("all sponsor surfaces use the canonical shared label map", () => {
    for (const file of SPONSOR_LABEL_SURFACES) {
      const source = readFileSync(file, "utf8");
      expect(source, `${file} must consume SPONSOR_TIER_LABELS`).toContain("SPONSOR_TIER_LABELS");
      expect(source, `${file} must not keep a local TIER_LABELS table`).not.toContain(
        "const TIER_LABELS"
      );
    }
  });

  it("no surface renders raw tier codes where a label belongs", () => {
    // Raw-code render expressions currently present in the hub card badge and
    // the satisfaction-chart tooltip. These concrete expressions are the
    // defect — the canonical label lookup must replace them.
    const hub = readFileSync("src/components/economy/SponsorshipHubSections.tsx", "utf8");
    expect(hub).not.toMatch(/\{sponsor\.tier\}/);
    const chart = readFileSync("src/components/economy/SponsorSatisfactionChart.tsx", "utf8");
    expect(chart).not.toMatch(/Tier:\s*\{d\.tier\}/);
  });

  it("SponsorContractsPanel drops the contradictory legacy labels", () => {
    const source = readFileSync("src/components/economy/SponsorContractsPanel.tsx", "utf8");
    // The real legacy strings — T2 Established / T4 National / T5 Prestige
    // contradict canonical Notable / Major / Elite. Canonical `Major` is NOT
    // forbidden: it is the correct T4 label.
    expect(source).not.toContain("Established");
    expect(source).not.toContain("National");
    expect(source).not.toContain("Prestige");
  });
});
