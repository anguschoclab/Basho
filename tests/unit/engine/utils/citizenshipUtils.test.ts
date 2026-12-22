import { describe, it, expect } from "vitest";
import {
  getCitizenshipStatus,
  countsAsForeign,
  yearsUntilNaturalization,
  getHeyaForeignUsage,
  isAtForeignLimit,
} from "@/engine/utils/citizenshipUtils";
import { convertCandidateToRikishi } from "@/engine/generation/CandidateBuilder";
import { SeededRNG } from "@/engine/core/rng";
import { createRikishiFixture, createCandidate } from "@tests/helpers/utils/factoryCore";

describe("citizenshipUtils", () => {
  describe("getCitizenshipStatus", () => {
    it("returns native for Japan nationality", () => {
      const r = createRikishiFixture("default_id", { nationality: "Japan" });
      expect(getCitizenshipStatus(r, 2024)).toBe("native");
    });

    it("returns native for Japanese nationality", () => {
      const r = createRikishiFixture("default_id", { nationality: "Japanese" });
      expect(getCitizenshipStatus(r, 2024)).toBe("native");
    });

    it("returns naturalized if explicitly set", () => {
      const r = createRikishiFixture("default_id", {
        nationality: "Mongolia",
        citizenshipStatus: "naturalized",
      });
      expect(getCitizenshipStatus(r, 2024)).toBe("naturalized");
    });

    it("returns naturalized if joined 5 years ago", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2019" });
      expect(getCitizenshipStatus(r, 2024)).toBe("naturalized");
    });

    it("returns naturalized if joined more than 5 years ago", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2018" });
      expect(getCitizenshipStatus(r, 2024)).toBe("naturalized");
    });

    it("returns foreign if joined less than 5 years ago", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2020" });
      expect(getCitizenshipStatus(r, 2024)).toBe("foreign");
    });

    it("returns foreign if not Japanese and no joinedHeyaDate", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia" });
      expect(getCitizenshipStatus(r, 2024)).toBe("foreign");
    });
  });

  // Post-2010 JSA rule: a rikishi's foreign status binds at shindeshi kensa
  // (debut). Naturalizing after debut NEVER frees the slot — only rikishi who
  // held Japanese citizenship at debut (dual citizens, e.g. Hokuseiho) are
  // exempt. The pre-2010 tenure-release loophole is gone.
  describe("countsAsForeign (post-2010 quota binding)", () => {
    it("returns true for foreign", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2020" });
      expect(countsAsForeign(r, 2024)).toBe(true);
    });

    it("returns false for native", () => {
      const r = createRikishiFixture("default_id", { nationality: "Japan" });
      expect(countsAsForeign(r, 2024)).toBe(false);
    });

    it("returns TRUE for tenure-naturalized rikishi — post-debut naturalization does not free the slot", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2019" });
      expect(countsAsForeign(r, 2024)).toBe(true);
    });

    it("returns TRUE for explicitly naturalized rikishi (debuted foreign)", () => {
      const r = createRikishiFixture("default_id", {
        nationality: "Mongolia",
        citizenshipStatus: "naturalized",
      });
      expect(countsAsForeign(r, 2024)).toBe(true);
    });

    it("returns false for dual citizens (Japanese citizenship held at debut)", () => {
      const r = createRikishiFixture("default_id", {
        nationality: "Mongolia",
        citizenshipStatus: "dual",
      });
      expect(countsAsForeign(r, 2024)).toBe(false);
    });

    it("materializes a dualCitizen candidate as exempt — raw 'foreign' status must not clobber the §5.3 exemption", () => {
      // Regression: foreign-pool dual citizens carry
      // citizenshipStatus:"foreign" from genesis; at materialization the
      // raw field overrode the "dual" derived from dualCitizen, so an
      // exempt signing counted against the quota (25-yr diagnostic:
      // phantom +1 foreign-slot violations on absorbed stables).
      const candidate = createCandidate("dual-cand", {
        nationality: "Mongolia",
        dualCitizen: true,
        citizenshipStatus: "foreign",
      });
      const r = convertCandidateToRikishi({
        candidate,
        rng: new SeededRNG("dual-seed"),
        currentYear: 2026,
        heyaId: "heya-1",
      });
      expect(r.citizenshipStatus).toBe("dual");
      expect(countsAsForeign(r, 2026)).toBe(false);
    });
  });

  describe("yearsUntilNaturalization", () => {
    it("returns 0 for native rikishi", () => {
      const r = createRikishiFixture("default_id", { nationality: "Japan" });
      expect(yearsUntilNaturalization(r, 2024)).toBe(0);
    });

    it("returns 0 for already naturalized rikishi", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2019" });
      expect(yearsUntilNaturalization(r, 2024)).toBe(0);
    });

    it("returns correct years remaining for foreign rikishi with joined date", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2020" });
      // 2020 + 5 = 2025. 2025 - 2024 = 1
      expect(yearsUntilNaturalization(r, 2024)).toBe(1);
    });

    it("returns 5 for foreign rikishi without joined date", () => {
      const r = createRikishiFixture("default_id", { nationality: "Mongolia" });
      expect(yearsUntilNaturalization(r, 2024)).toBe(5);
    });
  });

  describe("getHeyaForeignUsage", () => {
    it("counts all foreign-at-debut rikishi, including naturalized", () => {
      const rikishiList = [
        createRikishiFixture("default_id", { nationality: "Japan" }), // native
        createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2020" }), // foreign
        createRikishiFixture("default_id", { nationality: "Mongolia", joinedHeyaDate: "2018" }), // naturalized — still consumes
        createRikishiFixture("default_id", { nationality: "USA", joinedHeyaDate: "2024" }), // foreign
      ];
      expect(getHeyaForeignUsage(rikishiList, 2024)).toBe(3);
    });

    it("does not count dual citizens", () => {
      const rikishiList = [
        createRikishiFixture("default_id", { nationality: "Mongolia", citizenshipStatus: "dual" }),
        createRikishiFixture("default_id", { nationality: "Japan" }),
      ];
      expect(getHeyaForeignUsage(rikishiList, 2024)).toBe(0);
    });
  });

  describe("isAtForeignLimit", () => {
    it("returns true at the canonical limit (1 foreign)", () => {
      const rikishiList = [
        createRikishiFixture("f1", { id: "f1", nationality: "Mongolia", joinedHeyaDate: "2020" }),
      ];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(true);
    });

    it("returns true when over the canonical limit", () => {
      const rikishiList = [
        createRikishiFixture("f1", { id: "f1", nationality: "Mongolia", joinedHeyaDate: "2020" }),
        createRikishiFixture("f2", { id: "f2", nationality: "USA", joinedHeyaDate: "2024" }),
      ];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(true);
    });

    it("returns false when no rikishi counts against the foreign slot", () => {
      const rikishiList = [createRikishiFixture("n1", { id: "n1", nationality: "Japan" })];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(false);
    });

    it("returns false when only native and dual citizens are present", () => {
      const rikishiList = [
        createRikishiFixture("n1", { id: "n1", nationality: "Japan" }),
        createRikishiFixture("d1", { id: "d1", nationality: "Mongolia", citizenshipStatus: "dual" }),
      ];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(false);
    });

    it("returns true with a single naturalized foreigner — naturalization does not free the slot", () => {
      const rikishiList = [
        createRikishiFixture("nat1", { id: "nat1", nationality: "Mongolia", joinedHeyaDate: "2018" }),
      ];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(true);
    });

    it("returns true with 2 naturalized + 1 foreign (all consume the slot)", () => {
      const rikishiList = [
        createRikishiFixture("nat1", { id: "nat1", nationality: "Mongolia", joinedHeyaDate: "2018" }),
        createRikishiFixture("nat2", { id: "nat2", nationality: "USA", joinedHeyaDate: "2017" }),
        createRikishiFixture("f1", { id: "f1", nationality: "Brazil", joinedHeyaDate: "2024" }),
      ];
      expect(isAtForeignLimit(rikishiList, 2024)).toBe(true);
    });
  });
});
