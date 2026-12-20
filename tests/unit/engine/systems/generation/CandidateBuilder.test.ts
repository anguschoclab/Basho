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

      expect(rikishi.avatarConfig).toBeDefined();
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

      expect(rikishi.avatarConfig?.seed).toBeDefined();
      expect(rikishi.avatarConfig?.headShape).toBeDefined();
      expect(rikishi.avatarConfig?.skinTone).toBeDefined();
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

      expect(rikishi.avatarConfig).toBeDefined();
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

      expect(r.id).toBeDefined();
      expect(r.shikona).toBeDefined();
      expect(r.heyaId).toBeDefined();
      expect(r.nationality).toBeDefined();
      expect(r.birthYear).toBeDefined();
      expect(r.height).toBeDefined();
      expect(r.weight).toBeDefined();
      expect(r.style).toBeDefined();
      expect(r.combatProfile).toBeDefined();
      expect(r.division).toBeDefined();
      expect(r.rank).toBeDefined();
      expect(r.side).toBeDefined();
      expect(r.careerWins).toBeDefined();
      expect(r.careerLosses).toBeDefined();
      expect(r.injured).toBeDefined();
      expect(r.isKyujo).toBeDefined();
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

      expect(r.combatProfile).toBeDefined();
      expect(r.combatProfile.archetype).toBeDefined();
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

      expect(r.stats).toBeDefined();
      expect(r.stats.power).toBeDefined();
      expect(r.stats.technique).toBeDefined();
      expect(r.stats.speed).toBeDefined();
      expect(r.stats.balance).toBeDefined();
      expect(r.stats.stamina).toBeDefined();
      expect(r.stats.mental).toBeDefined();
      expect(r.stats.adaptability).toBeDefined();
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

      expect(r.id).toBeDefined();
      expect(r.shikona).toBeDefined();
      expect(r.heyaId).toBe("heya-001");
      expect(r.nationality).toBeDefined();
      expect(r.combatProfile).toBeDefined();
      expect(r.stats).toBeDefined();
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

      expect(r.potential).toBeDefined();
      expect(r.potential?.profile).toBe("late_bloomer");
    });
  });
});
