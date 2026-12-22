import { describe, it, expect } from "vitest";
import {
  assignRecruitmentCohort,
  getCohortMembers,
  getCohortSummary,
} from "@/engine/generation/CohortTracking";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

describe("Cohort Tracking System (B10)", () => {
  it("assignRecruitmentCohort sets recruitmentCohortId on rikishi", () => {
    const r = createRikishiFixture("coh-1");
    const result = assignRecruitmentCohort(r, "2025-hatsu");
    expect(result.recruitmentCohortId).toBe("2025-hatsu");
  });

  it("assignRecruitmentCohort does not override existing cohort", () => {
    const r = createRikishiFixture("coh-2", {
      recruitmentCohortId: "2024-haru",
    });
    const result = assignRecruitmentCohort(r, "2025-hatsu");
    expect(result.recruitmentCohortId).toBe("2024-haru");
  });

  it("getCohortMembers returns all rikishi with same cohort id", () => {
    const r1 = createRikishiFixture("coh-3", { recruitmentCohortId: "2025-hatsu" });
    const r2 = createRikishiFixture("coh-4", { recruitmentCohortId: "2025-hatsu" });
    const r3 = createRikishiFixture("coh-5", { recruitmentCohortId: "2024-haru" });

    const members = getCohortMembers([r1, r2, r3], "2025-hatsu");
    expect(members).toHaveLength(2);
    expect(members.map((m) => m.id)).toContain("coh-3");
    expect(members.map((m) => m.id)).toContain("coh-4");
  });

  it("getCohortMembers returns empty array when no matches", () => {
    const r1 = createRikishiFixture("coh-6", { recruitmentCohortId: "2024-haru" });
    const members = getCohortMembers([r1], "2025-hatsu");
    expect(members).toHaveLength(0);
  });

  it("getCohortSummary returns correct summary for a cohort", () => {
    const r1 = createRikishiFixture("coh-7", {
      recruitmentCohortId: "2025-hatsu",
      division: "makushita",
      isRetired: false,
      careerRecord: { wins: 10, losses: 5, yusho: 0 },
    });
    const r2 = createRikishiFixture("coh-8", {
      recruitmentCohortId: "2025-hatsu",
      division: "juryo",
      isRetired: false,
      careerRecord: { wins: 8, losses: 7, yusho: 1 },
    });
    const r3 = createRikishiFixture("coh-9", {
      recruitmentCohortId: "2025-hatsu",
      division: "makuuchi",
      isRetired: true,
      careerRecord: { wins: 30, losses: 20, yusho: 2 },
    });

    const summary = getCohortSummary([r1, r2, r3], "2025-hatsu");
    expect(assertDefined(summary).cohortId).toBe("2025-hatsu");
    expect(assertDefined(summary).totalMembers).toBe(3);
    expect(assertDefined(summary).activeMembers).toBe(2);
    expect(assertDefined(summary).retiredMembers).toBe(1);
    expect(assertDefined(summary).sekitoriCount).toBe(2); // juryo + makuuchi
    expect(assertDefined(summary).totalYusho).toBe(3);
  });

  it("getCohortSummary returns undefined when cohort not found", () => {
    const r1 = createRikishiFixture("coh-10", { recruitmentCohortId: "2024-haru" });
    const summary = getCohortSummary([r1], "2025-hatsu");
    expect(summary).toBeUndefined();
  });

  it("getCohortSummary counts sekitori correctly", () => {
    const r1 = createRikishiFixture("coh-11", {
      recruitmentCohortId: "2025-hatsu",
      division: "makushita",
      isRetired: false,
    });
    const r2 = createRikishiFixture("coh-12", {
      recruitmentCohortId: "2025-hatsu",
      division: "sandanme",
      isRetired: false,
    });

    const summary = getCohortSummary([r1, r2], "2025-hatsu");
    expect(summary!.sekitoriCount).toBe(0);
  });
});
