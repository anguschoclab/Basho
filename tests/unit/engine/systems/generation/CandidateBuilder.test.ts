import { describe, it, expect } from "vitest";
import {
  generateFullRikishi,
  convertCandidateToRikishi,
} from "@/engine/generation/CandidateBuilder";
import { rngFromSeed } from "@/engine/core/rng";
import { buildCombatProfile } from "@/engine/bout/archetype";
import type { TalentCandidate } from "@/engine/types/talent";
import { assertDefined } from "@tests/helpers/assertions";

describe("CandidateBuilder — avatar field migration", () => {
  describe("generateFullRikishi", () => {
    it("does not set faceAvatarUrl (deprecated field removed)", () => {
      const rng = rngFromSeed("test", "candidate", "full");
      const rikishi = generateFullRikishi({
        id: "rikishi-full-001",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect("faceAvatarUrl" in rikishi).toBe(false);
    });

    it("sets avatarConfig with the rikishi id as seed", () => {
      const rng = rngFromSeed("test", "candidate", "full-avatar");
      const rikishi = generateFullRikishi({
        id: "rikishi-full-002",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(rikishi.avatarConfig?.seed).toBe("rikishi-full-002");
    });

    it("produces a valid AvatarIdentity shape (seed, headShape, skinTone)", () => {
      const rng = rngFromSeed("test", "candidate", "full-shape");
      const rikishi = generateFullRikishi({
        id: "rikishi-full-003",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(typeof rikishi.avatarConfig?.seed).toBe("string");
      expect(typeof rikishi.avatarConfig?.headShape).toBe("string");
      expect(typeof rikishi.avatarConfig?.skinTone).toBe("string");
    });
  });

  describe("convertCandidateToRikishi", () => {
    function makeCandidate(personId: string = "candidate-001"): TalentCandidate {
      return {
        candidateId: `${personId}-cand`,
        personId,
        poolType: "high_school",
        name: "Test Shikona",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
        potentialStats: {
          power: 70,
          speed: 65,
          technique: 60,
          balance: 55,
          stamina: 80,
          mental: 60,
          adaptability: 55,
        },
        developmentProfile: "standard",
        developmentSpeed: 1.0,
        peakAgeOffset: 0,
        ceilingFraction: 1.0,
      };
    }

    it("does not set faceAvatarUrl (deprecated field removed)", () => {
      const rng = rngFromSeed("test", "candidate", "convert");
      const candidate = makeCandidate();
      const rikishi = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect("faceAvatarUrl" in rikishi).toBe(false);
    });

    it("sets avatarConfig with the candidate personId as seed", () => {
      const rng = rngFromSeed("test", "candidate", "convert-avatar");
      const candidate = makeCandidate("candidate-002");
      const rikishi = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect(rikishi.avatarConfig?.seed).toBe("candidate-002");
    });
  });

  describe("createBaseInfo (via public functions)", () => {
    it("generateFullRikishi output has no faceAvatarUrl own property", () => {
      const rng = rngFromSeed("test", "candidate", "baseinfo-full");
      const rikishi = generateFullRikishi({
        id: "rikishi-base-001",
        rng,
        currentYear: 2025,
        rank: "jonokuchi",
        division: "jonokuchi",
        side: "east",
        rankNumber: 50,
      });

      expect(Object.prototype.hasOwnProperty.call(rikishi, "faceAvatarUrl")).toBe(false);
    });

    it("convertCandidateToRikishi output has no faceAvatarUrl own property", () => {
      const rng = rngFromSeed("test", "candidate", "baseinfo-convert");
      const candidate: TalentCandidate = {
        candidateId: "candidate-base-001-cand",
        personId: "candidate-base-001",
        poolType: "high_school",
        name: "Base Info Test",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
      };

      const rikishi = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect(Object.prototype.hasOwnProperty.call(rikishi, "faceAvatarUrl")).toBe(false);
    });
  });
});

// ── Extended tests: structural compatibility and field validation ──

describe("CandidateBuilder — structural compatibility", () => {
  describe("generateFullRikishi", () => {
    it("return value has all required Rikishi fields", () => {
      const rng = rngFromSeed("test", "candidate", "struct-full");
      const r = generateFullRikishi({
        id: "rikishi-struct-001",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(typeof r.id).toBe("string");
      expect(typeof r.shikona).toBe("string");
      expect(typeof r.heyaId).toBe("string");
      expect(typeof r.nationality).toBe("string");
      expect(typeof r.birthYear).toBe("number");
      expect(typeof r.height).toBe("number");
      expect(typeof r.weight).toBe("number");
      expect(typeof r.style).toBe("string");
      expect(typeof r.combatProfile).toBe("object");
      expect(typeof r.division).toBe("string");
      expect(typeof r.rank).toBe("string");
      expect(typeof r.side).toBe("string");
      expect(typeof r.careerWins).toBe("number");
      expect(typeof r.careerLosses).toBe("number");
      expect(typeof r.injured).toBe("boolean");
      expect(typeof r.isKyujo).toBe("boolean");
    });

    it("produces valid combatProfile with archetype", () => {
      const rng = rngFromSeed("test", "candidate", "combat");
      const r = generateFullRikishi({
        id: "rikishi-combat-001",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(typeof r.combatProfile.archetype).toBe("string");
    });

    it("produces valid stats object with all stat keys", () => {
      const rng = rngFromSeed("test", "candidate", "stats");
      const r = generateFullRikishi({
        id: "rikishi-stats-001",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(typeof r.stats.power).toBe("number");
      expect(typeof r.stats.technique).toBe("number");
      expect(typeof r.stats.speed).toBe("number");
      expect(typeof r.stats.balance).toBe("number");
      expect(typeof r.stats.stamina).toBe("number");
      expect(typeof r.stats.mental).toBe("number");
      expect(typeof r.stats.adaptability).toBe("number");
    });

    it("tracks debutYear consistent with the synthetic career", () => {
      const rng = rngFromSeed("test", "candidate", "debut-full");
      const r = generateFullRikishi({
        id: "rikishi-debut-001",
        rng,
        currentYear: 2025,
        rank: "maegashira",
        division: "makuuchi",
        side: "east",
        rankNumber: 10,
      });

      expect(assertDefined(r.debutYear)).toBeGreaterThanOrEqual(r.birthYear);
      expect(assertDefined(r.debutYear)).toBeLessThanOrEqual(2025);
    });
  });

  describe("convertCandidateToRikishi — mochikyukin debut seed", () => {
    it("seeds the symbolic 3-point mochikyukin balance at debut (JSA rule)", () => {
      const rng = rngFromSeed("test", "candidate", "mochi-seed");
      const candidate: TalentCandidate = {
        candidateId: "cand-mochi-001",
        personId: "person-mochi-001",
        poolType: "high_school",
        name: "Seed Test",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
        potentialStats: {
          power: 70,
          speed: 65,
          technique: 60,
          balance: 55,
          stamina: 80,
          mental: 60,
          adaptability: 55,
        },
        developmentProfile: "standard",
        developmentSpeed: 1.0,
        peakAgeOffset: 0,
        ceilingFraction: 1.0,
      };

      const r = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });
      expect(r.stats?.achievements?.mochikyukinPoints).toBe(3);
    });
  });

  describe("convertCandidateToRikishi", () => {
    it("return value has all required Rikishi fields", () => {
      const rng = rngFromSeed("test", "candidate", "struct-convert");
      const candidate: TalentCandidate = {
        candidateId: "cand-struct-001",
        personId: "person-struct-001",
        poolType: "high_school",
        name: "Struct Test",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
        potentialStats: {
          power: 70,
          speed: 65,
          technique: 60,
          balance: 55,
          stamina: 80,
          mental: 60,
          adaptability: 55,
        },
        developmentProfile: "standard",
        developmentSpeed: 1.0,
        peakAgeOffset: 0,
        ceilingFraction: 1.0,
      };

      const r = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect(typeof r.id).toBe("string");
      expect(typeof r.shikona).toBe("string");
      expect(r.heyaId).toBe("heya-001");
      expect(typeof r.nationality).toBe("string");
      expect(typeof r.combatProfile).toBe("object");
      expect(typeof r.stats).toBe("object");
    });

    it("stamps debutYear at recruitment", () => {
      const rng = rngFromSeed("test", "candidate", "debut-convert");
      const candidate: TalentCandidate = {
        candidateId: "cand-debut-001",
        personId: "person-debut-001",
        poolType: "high_school",
        name: "Debut Test",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
      };

      const r = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect(r.debutYear).toBe(2025);
    });

    it("preserves candidate developmentProfile", () => {
      const rng = rngFromSeed("test", "candidate", "dev-profile");
      const candidate: TalentCandidate = {
        candidateId: "cand-dev-001",
        personId: "person-dev-001",
        poolType: "high_school",
        name: "Dev Test",
        birthYear: 2005,
        originRegion: "Tokyo",
        nationality: "Japan",
        visibilityBand: "public",
        reputationSeed: 90,
        tags: [],
        combatProfile: buildCombatProfile("oshi"),
        availabilityState: "available",
        competingSuitors: [],
        archetype: "oshi",
        style: "oshi",
        heightPotentialCm: 180,
        weightPotentialKg: 130,
        talentSeed: 12345,
        temperament: { discipline: 70, volatility: 30 },
        potentialStats: {
          power: 70,
          speed: 65,
          technique: 60,
          balance: 55,
          stamina: 80,
          mental: 60,
          adaptability: 55,
        },
        developmentProfile: "late_bloomer",
        developmentSpeed: 0.8,
        peakAgeOffset: 2,
        ceilingFraction: 0.9,
      };

      const r = convertCandidateToRikishi({
        candidate,
        rng,
        currentYear: 2025,
        heyaId: "heya-001",
      });

      expect(r.potential?.profile).toBe("late_bloomer");
    });
  });

  describe("D16 genesis veteran seeding — mint-context age distributions", () => {
    function mintBatch(rank: "maegashira" | "juryo" | "jonokuchi", count: number, genesis: boolean) {
      const ages: number[] = [];
      for (let i = 0; i < count; i++) {
        const rng = rngFromSeed("test", "d16-batch", `${rank}-${i}`);
        const r = generateFullRikishi({
          id: `rikishi-d16-${rank}-${i}`,
          rng,
          currentYear: 2025,
          rank,
          division: rank === "jonokuchi" ? "jonokuchi" : rank === "juryo" ? "juryo" : "makuuchi",
          side: "east",
          rankNumber: 10,
          mintContext: genesis ? "genesis" : "intake",
        });
        ages.push(2025 - r.birthYear);
      }
      return ages;
    }

    it("T-D16-A: genesis minting produces veterans beyond the intake caps at salaried ranks", () => {
      // The intake table caps maegashira at 31 — real cross-sectional makuuchi
      // populations include veterans to ~38. Genesis mints an ongoing-ecosystem
      // snapshot, so the veteran tail must exist.
      const ages = mintBatch("maegashira", 120, true);
      const veterans = ages.filter((a) => a >= 32);
      expect(veterans.length).toBeGreaterThan(0);
      expect(Math.max(...ages)).toBeGreaterThanOrEqual(34);
    });

    it("T-D16-B: intake minting never exceeds the intake caps (table unchanged)", () => {
      const ages = mintBatch("maegashira", 120, false);
      expect(Math.max(...ages)).toBeLessThanOrEqual(31);
    });

    it("T-D16-C: genesis veterans debut at a plausible age — career depth consistent", () => {
      for (let i = 0; i < 40; i++) {
        const rng = rngFromSeed("test", "d16-career", `c${i}`);
        const r = generateFullRikishi({
          id: `rikishi-d16-career-${i}`,
          rng,
          currentYear: 2025,
          rank: "maegashira",
          division: "makuuchi",
          side: "east",
          rankNumber: 10,
          mintContext: "genesis",
        });
        const age = 2025 - r.birthYear;
        const debutAge = age - (2025 - (r.debutYear ?? 2025));
        // debut age must sit inside the plausible band — no 8-year-old or
        // 30-year-old debuts — regardless of mint age.
        expect(debutAge).toBeGreaterThanOrEqual(15);
        expect(debutAge).toBeLessThanOrEqual(26);
      }
    });

    it("T-D16-D: genesis jonokuchi stays young — recruits are young in every mode", () => {
      const ages = mintBatch("jonokuchi", 80, true);
      expect(Math.max(...ages)).toBeLessThanOrEqual(23);
    });
  });
});

describe("CandidateBuilder — canonical initial momentum (D25)", () => {
  it("generated combat stats carry momentum exactly 0 — never the legacy 50", () => {
    const rng = rngFromSeed("test", "candidate", "momentum-d25");
    const r = generateFullRikishi({
      id: "rikishi-momentum-d25",
      rng,
      currentYear: 2025,
      rank: "maegashira",
      division: "makuuchi",
      side: "east",
      rankNumber: 10,
    });
    expect(r.momentum).toBe(0);
  });

});
