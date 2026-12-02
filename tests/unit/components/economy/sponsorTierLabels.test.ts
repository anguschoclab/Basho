import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("sponsor tier labels", () => {
  it("all sponsor surfaces use the canonical shared label map", () => {
    for (const file of [
      "src/components/economy/SponsorsPanelSections.tsx",
      "src/components/dashboard/SponsorRecruitmentWidget.tsx",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("SPONSOR_TIER_LABELS");
      expect(source).not.toContain("const TIER_LABELS");
    }
  });
});
