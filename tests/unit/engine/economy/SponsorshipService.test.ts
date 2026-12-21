import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  createKoenkai,
  calculateKoenkaiIncome,
  selectBenefactor,
  applyAchievementImpact,
  computeStarPower,
  processSponsorChurn,
  recruitSponsor,
  computeHeyaPrestigeScore,
  targetKoenkaiBandFromPrestige,
  recalculateKoenkaiBand,
  adjustKoenkaiBandToPrestige,
} from "@/engine/economy/SponsorshipService";
import type { WorldState } from "@/engine/types/world";
import type {
  Sponsor,
  Koenkai,
  KoenkaiBandType,
  SponsorPool,
  SponsorRelationship,
} from "@/engine/types/sponsors";
import type { Rikishi } from "@/engine/types/rikishi";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { rngFromSeed } from "@/engine/core/rng";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { assertDefined } from "@tests/helpers/assertions";

describe("SponsorshipService", () => {
  beforeEach(() => {
    // Reset any singleton state between tests
    vi.clearAllMocks();
  });

  describe("createKoenkai", () => {
    it("creates a koenkai and determines strength band based on prestige", () => {
      const rng = rngFromSeed("test", "sponsorship", "create-koenkai");
      const sponsors = new Map<string, Sponsor>();
      for (let i = 0; i < 10; i++) {
        sponsors.set(
          `s${i}`,
          MockFactory.createSponsor(`s${i}`, {
            active: true,
            tier: i % 3 === 0 ? "T1" : "T2", // Eligible
            prestigeAffinity: i * 10,
          })
        );
      }
      const sponsorPool = MockFactory.createSponsorPool({ sponsors });

      const koenkaiElite = createKoenkai("heya-1", sponsorPool, "elite", rng, 1);
      expect(koenkaiElite.strengthBand).toBe("powerful");
      expect(koenkaiElite.heyaId).toBe("heya-1");
      expect(koenkaiElite.members.length).toBeGreaterThan(0);

      const koenkaiWeak = createKoenkai("heya-2", sponsorPool, "weak", rng, 1);
      expect(koenkaiWeak.strengthBand).toBe("weak");
    });
  });

  describe("calculateKoenkaiIncome", () => {
    it("returns expected income for each band", () => {
      expect(calculateKoenkaiIncome("none")).toBe(350_000);
      expect(calculateKoenkaiIncome("weak")).toBe(650_000);
      expect(calculateKoenkaiIncome("moderate")).toBe(1_500_000);
      expect(calculateKoenkaiIncome("strong")).toBe(3_500_000);
      expect(calculateKoenkaiIncome("powerful")).toBe(7_000_000);
    });
  });

  describe("selectBenefactor", () => {
    it("returns null if koenkai is undefined", () => {
      const sponsorPool = MockFactory.createSponsorPool();
      expect(selectBenefactor("heya-1", sponsorPool, undefined)).toBeNull();
    });

    it("returns null if no pillar with risk appetite >= 50", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", MockFactory.createSponsor("s1", { riskAppetite: 40 })],
      ]);
      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "heya-1",
        members: [
          MockFactory.createSponsorRelationship("rel-s1", {
            sponsorId: "s1",
            targetId: "heya-1",
            role: "koenkai_pillar",
          }),
        ],
      });
      expect(
        selectBenefactor("heya-1", MockFactory.createSponsorPool({ sponsors }), koenkai)
      ).toBeNull();
    });

    it("returns pillar with highest risk appetite >= 50", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", MockFactory.createSponsor("s1", { riskAppetite: 60 })],
        ["s2", MockFactory.createSponsor("s2", { riskAppetite: 80 })],
      ]);
      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "heya-1",
        members: [
          MockFactory.createSponsorRelationship("rel-s1", {
            sponsorId: "s1",
            targetId: "heya-1",
            role: "koenkai_pillar",
          }),
          MockFactory.createSponsorRelationship("rel-s2", {
            sponsorId: "s2",
            targetId: "heya-1",
            role: "koenkai_pillar",
          }),
        ],
      });
      const benefactor = selectBenefactor(
        "heya-1",
        MockFactory.createSponsorPool({ sponsors }),
        koenkai
      );
      expect(benefactor?.sponsorId).toBe("s2");
    });
  });

  describe("applyAchievementImpact", () => {
    it("applies popularity boost based on award type", () => {
      const rikishi = mockRikishi("r1", {
        economics: { popularity: 10 },
      });
      const world = MockFactory.createWorld({ rikishi: new Map([["r1", rikishi]]) });

      const impact = applyAchievementImpact(world, rikishi, "kinboshi");
      const resolved = resolveImpacts(world, [impact]);
      expect(resolved.rikishi.get("r1")?.economics?.popularity).toBe(30);

      const impact2 = applyAchievementImpact(resolved, assertDefined(resolved.rikishi.get("r1"), "rikishi r1"), "ginboshi");
      const resolved2 = resolveImpacts(resolved, [impact2]);
      expect(resolved2.rikishi.get("r1")?.economics?.popularity).toBe(38);

      const impact3 = applyAchievementImpact(resolved2, assertDefined(resolved2.rikishi.get("r1"), "rikishi r1"), "sansho");
      const resolved3 = resolveImpacts(resolved2, [impact3]);
      expect(resolved3.rikishi.get("r1")?.economics?.popularity).toBe(50);
    });

    it("caps popularity at 100", () => {
      const rikishi = mockRikishi("r1", {
        economics: { popularity: 90 },
      });
      const world = MockFactory.createWorld({ rikishi: new Map([["r1", rikishi]]) });
      const impact = applyAchievementImpact(world, rikishi, "kinboshi");
      const resolved = resolveImpacts(world, [impact]);
      expect(resolved.rikishi.get("r1")?.economics?.popularity).toBe(100);
    });
  });

  describe("computeStarPower", () => {
    it("computes star power based on rikishi ranks", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })], // +30
          ["r2", mockRikishi("r2", { rank: "ozeki", division: "makuuchi" })], // +20
          ["r3", mockRikishi("r3", { rank: "sekiwake", division: "makuuchi" })], // +10
          ["r4", mockRikishi("r4", { rank: "maegashira", division: "makuuchi" })], // +5
          ["r5", mockRikishi("r5", { rank: "juryo", division: "juryo" })], // +0
        ]),
      });

      const heya = MockFactory.createHeya("heya-1", {
        rikishiIds: ["r1", "r2", "r3", "r4", "r5"],
      });

      expect(computeStarPower(heya, world)).toBe(65); // 30+20+10+5
    });

    it("caps star power at 100", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna" })],
          ["r2", mockRikishi("r2", { rank: "yokozuna" })],
          ["r3", mockRikishi("r3", { rank: "yokozuna" })],
          ["r4", mockRikishi("r4", { rank: "yokozuna" })],
        ]),
      });

      const heya = MockFactory.createHeya("heya-1", {
        rikishiIds: ["r1", "r2", "r3", "r4"],
      });

      expect(computeStarPower(heya, world)).toBe(100); // 4*30 = 120 -> capped 100
    });
  });

  describe("processSponsorChurn", () => {
    const createSponsorsAndKoenkai = (extraSponsor = false) => {
      const sponsors = new Map<string, Sponsor>([
        [
          "s_local",
          MockFactory.createSponsor("s_local", {
            active: true,
            category: "local_business",
            displayName: "Local",
            tier: "T1",
          }),
        ],
        [
          "s_corp",
          MockFactory.createSponsor("s_corp", {
            active: true,
            category: "national_brand",
            displayName: "Corp",
            tier: "T2",
          }),
        ],
      ]);
      const members: SponsorRelationship[] = [
        MockFactory.createSponsorRelationship("rel-local", {
          sponsorId: "s_local",
          targetId: "h1",
          role: "koenkai_member",
        }),
        MockFactory.createSponsorRelationship("rel-corp", {
          sponsorId: "s_corp",
          targetId: "h1",
          role: "koenkai_pillar",
        }),
      ];
      if (extraSponsor) {
        sponsors.set(
          "s_other",
          MockFactory.createSponsor("s_other", {
            active: true,
            category: "anonymous_patron",
            displayName: "Other",
            tier: "T1",
          })
        );
        members.push(
          MockFactory.createSponsorRelationship("rel-other", {
            sponsorId: "s_other",
            targetId: "h1",
            role: "koenkai_member",
          })
        );
      }

      const koenkais = new Map<string, Koenkai>([
        [
          "koenkai_h1",
          MockFactory.createKoenkai("koenkai_h1", {
            heyaId: "h1",
            members,
          }),
        ],
      ]);
      return { sponsors, koenkais };
    };
    it("returns empty values if no sponsors pool", () => {
      const result = processSponsorChurn(MockFactory.createWorld());
      expect(result.metadata?.churned).toEqual([]);
      expect(result.metadata?.retained).toBe(0);
    });

    it("evaluates satisfaction and updates koenkai band", () => {
      const heya = MockFactory.createHeya("h1", {
        name: "Heya 1",
        koenkaiId: "koenkai_h1",
        reputation: 20,
        scandalScore: 0,
        rikishiIds: [],
      });
      const { sponsors, koenkais } = createSponsorsAndKoenkai();

      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map(),
        economy: { sponsorPool: { sponsors, koenkais } },
      });

      const result = processSponsorChurn(world);
      const resolvedWorld = resolveImpacts(world, [result]);
      Object.assign(world, resolvedWorld);

      const metadata = result.metadata as { churned?: string[]; retained?: number } | undefined;
      expect(metadata?.churned?.length).toBe(2);
      expect(metadata?.churned).toContain("Local");
      expect(metadata?.churned).toContain("Corp");
      expect(metadata?.retained).toBe(0);
      // Churn is free-agency, not death: the sponsor stays active in the
      // pool (re-recruitable by others), relationship severed, sentiment
      // soured to the churn cap.
      expect(resolvedWorld.economy.sponsorPool?.sponsors.get("s_local")?.active).toBe(true);
      expect(
        resolvedWorld.economy.sponsorPool?.sponsors
          .get("s_local")
          ?.relationships.some((r) => r.targetId === "h1")
      ).toBe(false);
      expect(
        resolvedWorld.economy.sponsorPool?.sponsors.get("s_local")?.satisfaction
      ).toBeLessThanOrEqual(25);

      const updatedKoenkai = resolvedWorld.economy.sponsorPool?.koenkais.get("koenkai_h1");
      expect(updatedKoenkai?.members.length).toBe(0);
      const updatedHeya = resolvedWorld.heyas.get("h1");
      expect(updatedHeya?.koenkaiBand).toBe("none");
    });

    it("retains sponsors if satisfaction is high enough", () => {
      const heya = MockFactory.createHeya("h1", {
        name: "Heya 1",
        koenkaiId: "koenkai_h1",
        reputation: 100,
        scandalScore: 0,
        // prestige = 40 (yokozuna); starPower = 30 -> satisfaction = 40 + 30*0.3 = 49
        // sits exactly at the calibrated boundary: anonymous patrons (threshold 50)
        // churn, every other category retains.
        rikishiIds: ["r1"],
      });

      const { sponsors, koenkais } = createSponsorsAndKoenkai(true);

      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })],
        ]),
        economy: { sponsorPool: { sponsors, koenkais } },
      });

      const result = processSponsorChurn(world);
      const resolvedWorld = resolveImpacts(world, [result]);
      Object.assign(world, resolvedWorld);

      const metadata2 = result.metadata as { churned?: string[]; retained?: number } | undefined;
      expect(metadata2?.churned?.length).toBe(1);
      expect(metadata2?.churned).toContain("Other");
      expect(metadata2?.retained).toBe(2);
      expect(resolvedWorld.economy.sponsorPool?.sponsors.get("s_other")?.active).toBe(true);
      expect(
        resolvedWorld.economy.sponsorPool?.sponsors
          .get("s_other")
          ?.relationships.some((r) => r.targetId === "h1")
      ).toBe(false);
      expect(resolvedWorld.economy.sponsorPool?.sponsors.get("s_local")?.active).toBe(true);

      const updatedKoenkai = resolvedWorld.economy.sponsorPool?.koenkais.get("koenkai_h1");
      expect(updatedKoenkai?.members.length).toBe(2);
      const updatedHeya = resolvedWorld.heyas.get("h1");
      expect(updatedHeya?.koenkaiBand).toBe("moderate"); // prestige 48 >= 30 -> moderate
    });
  });

  // ── recruitSponsor ─────────────────────────────────────────────────────

  describe("recruitSponsor", () => {
    const rng = rngFromSeed("test", "sponsorship", "recruit");

    const setupWorld = (
      opts: {
        funds?: number;
        sponsorTier?: Sponsor["tier"];
        sponsorActive?: boolean;
        existingMember?: boolean;
      } = {}
    ) => {
      const sponsor = MockFactory.createSponsor("sp1", {
        active: opts.sponsorActive ?? true,
        tier: opts.sponsorTier ?? "T2",
        displayName: "Test Sponsor",
        prestigeAffinity: 50,
        riskAppetite: 50,
      });

      const members: SponsorRelationship[] = opts.existingMember
        ? [
            MockFactory.createSponsorRelationship("rel-sp1", {
              sponsorId: "sp1",
              targetId: "h1",
              role: "koenkai_member",
              strength: 2,
            }),
          ]
        : [];

      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "h1",
        strengthBand: "moderate",
        members,
      });

      const heya = MockFactory.createHeya("h1", {
        funds: opts.funds ?? 10_000_000,
        rikishiIds: [],
        koenkaiId: "k1",
      });

      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map(),
        economy: {
          sponsorPool: {
            sponsors: new Map([["sp1", sponsor]]),
            koenkais: new Map([["k1", koenkai]]),
          },
        },
        week: 1,
      });

      return { world, heya, sponsor, koenkai };
    };

    it("blocks re-signing a sponsor that churned away inside the cooldown window", () => {
      const { world, sponsor } = setupWorld();
      sponsor.departedHeyaId = "h1";
      sponsor.departedAtTick = 1; // world.week is 1 → zero elapsed
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(impact.entities?.heyaUpdates?.get("h1")).toBeUndefined();
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("allows re-signing the same sponsor once the cooldown lapses", () => {
      const { world, sponsor } = setupWorld();
      sponsor.departedHeyaId = "h1";
      sponsor.departedAtTick = 1;
      world.week = 60; // 59 elapsed ≥ 52-week cooldown
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(typeof impact.entities?.heyaUpdates?.get("h1")).toBe("object");
    });

    it("cooldown is per-heya: another heya can sign the same sponsor immediately", () => {
      const { world, sponsor } = setupWorld();
      sponsor.departedHeyaId = "some-other-heya";
      sponsor.departedAtTick = 1;
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(typeof impact.entities?.heyaUpdates?.get("h1")).toBe("object");
    });

    it("returns empty impact when no sponsorPool", () => {
      const world = MockFactory.createWorld({ heyas: new Map(), rikishi: new Map() });
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("returns empty impact when heya not found", () => {
      const { world } = setupWorld();
      const impact = recruitSponsor(world, "nonexistent", "sp1", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("returns empty impact when sponsor not found", () => {
      const { world } = setupWorld();
      const impact = recruitSponsor(world, "h1", "nonexistent", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("returns empty impact when sponsor is inactive", () => {
      const { world } = setupWorld({ sponsorActive: false });
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("returns empty impact when sponsor already in koenkai", () => {
      const { world } = setupWorld({ existingMember: true });
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("returns empty impact when heya has insufficient funds", () => {
      const { world } = setupWorld({ funds: 100, sponsorTier: "T5" });
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("deducts recruitment cost and adds sponsor to koenkai", () => {
      const { world, heya } = setupWorld({ funds: 10_000_000, sponsorTier: "T2" });
      const impact = recruitSponsor(world, "h1", "sp1", rng);
      const resolved = resolveImpacts(world, [impact]);

      const updatedHeya = assertDefined(resolved.heyas.get("h1"), "heya h1");
      // T2 cost = 400,000
      expect(updatedHeya.funds).toBe(10_000_000 - 400_000);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.members.length).toBe(1);
      expect(updatedKoenkai.members[0].sponsorId).toBe("sp1");

      // Check event logged
      const hasEvent = impact.events?.some(
        (e) => e.type === "RECRUIT_DISCOVERED" && e.data?.sponsorId === "sp1"
      );
      expect(hasEvent).toBe(true);
    });
  });

  // ── computeHeyaPrestigeScore ───────────────────────────────────────────

  describe("computeHeyaPrestigeScore", () => {
    it("sums prestige weights for roster ranks", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })],
          ["r2", mockRikishi("r2", { rank: "maegashira", division: "makuuchi" })],
        ]),
      });
      const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1", "r2"] });
      // yokozuna=40 + maegashira=8 = 48
      expect(computeHeyaPrestigeScore(heya, world)).toBe(48);
    });

    it("caps at 100", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna" })],
          ["r2", mockRikishi("r2", { rank: "yokozuna" })],
          ["r3", mockRikishi("r3", { rank: "yokozuna" })],
        ]),
      });
      const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1", "r2", "r3"] });
      // 3*40 = 120 -> capped 100
      expect(computeHeyaPrestigeScore(heya, world)).toBe(100);
    });

    it("returns 0 for non-sekitori roster", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([["r1", mockRikishi("r1", { rank: "makushita", division: "makushita" })]]),
      });
      const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1"] });
      expect(computeHeyaPrestigeScore(heya, world)).toBe(0);
    });
  });

  // ── targetKoenkaiBandFromPrestige ──────────────────────────────────────

  describe("targetKoenkaiBandFromPrestige", () => {
    it("maps prestige >= 80 to powerful", () => {
      expect(targetKoenkaiBandFromPrestige(80)).toBe("powerful");
      expect(targetKoenkaiBandFromPrestige(100)).toBe("powerful");
    });

    it("maps prestige >= 55 to strong", () => {
      expect(targetKoenkaiBandFromPrestige(55)).toBe("strong");
      expect(targetKoenkaiBandFromPrestige(79)).toBe("strong");
    });

    it("maps prestige >= 30 to moderate", () => {
      expect(targetKoenkaiBandFromPrestige(30)).toBe("moderate");
    });

    it("maps prestige >= 10 to weak", () => {
      expect(targetKoenkaiBandFromPrestige(10)).toBe("weak");
    });

    it("maps prestige < 10 to none", () => {
      expect(targetKoenkaiBandFromPrestige(0)).toBe("none");
      expect(targetKoenkaiBandFromPrestige(9)).toBe("none");
    });
  });

  // ── recalculateKoenkaiBand ─────────────────────────────────────────────

  describe("recalculateKoenkaiBand", () => {
    it("returns band derived from heya prestige", () => {
      const world = MockFactory.createWorld({
        rikishi: new Map([
          ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })],
          ["r2", mockRikishi("r2", { rank: "ozeki", division: "makuuchi" })],
        ]),
      });
      const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1", "r2"] });
      // prestige = 40 + 30 = 70 -> strong
      expect(recalculateKoenkaiBand(heya, world)).toBe("strong");
    });
  });

  // ── adjustKoenkaiBandToPrestige ────────────────────────────────────────

  describe("adjustKoenkaiBandToPrestige", () => {
    it("does nothing when band matches target", () => {
      const heya = MockFactory.createHeya("h1", { rikishiIds: [], koenkaiBand: "none" });
      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "h1",
        strengthBand: "none",
        members: [],
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map(),
        economy: {
          sponsorPool: {
            sponsors: new Map(),
            koenkais: new Map([["k1", koenkai]]),
          },
        },
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      // No events or updates when band matches
      expect(impact.events ?? []).toHaveLength(0);
    });

    it("trims weakest members on band downgrade", () => {
      const heya = MockFactory.createHeya("h1", { rikishiIds: [], koenkaiBand: "strong" });
      const members: SponsorRelationship[] = [
        MockFactory.createSponsorRelationship("sr1", {
          sponsorId: "s1",
          targetId: "h1",
          strength: 1,
          role: "koenkai_member",
        }),
        MockFactory.createSponsorRelationship("sr2", {
          sponsorId: "s2",
          targetId: "h1",
          strength: 3,
          role: "koenkai_pillar",
        }),
        MockFactory.createSponsorRelationship("sr3", {
          sponsorId: "s3",
          targetId: "h1",
          strength: 2,
          role: "koenkai_member",
        }),
      ];
      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "h1",
        strengthBand: "strong",
        members,
      });
      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: new Map(),
        economy: {
          sponsorPool: {
            sponsors: new Map(),
            koenkais: new Map([["k1", koenkai]]),
          },
        },
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      // Downgrade from strong (idx 3) to none (idx 0) = gap 3, remove 3 weakest
      // But only 3 members, so all removed
      expect(updatedKoenkai.strengthBand).toBe("none");
      expect(updatedKoenkai.members.length).toBe(0);
    });

    // ── Band upgrade branch (Set-based O(1) sponsor ID lookup) ──

    /**
     * Helper: build a world where the koenkai's strengthBand is below the
     * prestige-derived target, triggering the upgrade/recruit branch.
     * `currentBand` controls the koenkai's starting band; rikishi roster
     * is set to produce a prestige score that maps to `targetBand`.
     */
    const setupUpgradeWorld = (opts: {
      currentBand: KoenkaiBandType;
      targetBand: KoenkaiBandType;
      sponsors: Map<string, Sponsor>;
      existingMembers?: SponsorRelationship[];
    }) => {
      // Build a roster that produces the desired prestige target band
      let rikishiMap: Map<string, Rikishi>;
      switch (opts.targetBand) {
        case "weak": // prestige >= 10
          rikishiMap = new Map([
            ["r1", mockRikishi("r1", { rank: "maegashira", division: "makuuchi" })], // 8
            ["r2", mockRikishi("r2", { rank: "maegashira", division: "makuuchi" })], // 8 → total 16
          ]);
          break;
        case "moderate": // prestige >= 30
          rikishiMap = new Map([
            ["r1", mockRikishi("r1", { rank: "ozeki", division: "makuuchi" })], // 30
          ]);
          break;
        case "strong": // prestige >= 55
          rikishiMap = new Map([
            ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })], // 40
            ["r2", mockRikishi("r2", { rank: "sekiwake", division: "makuuchi" })], // 20 → total 60
          ]);
          break;
        case "powerful": // prestige >= 80
          rikishiMap = new Map([
            ["r1", mockRikishi("r1", { rank: "yokozuna", division: "makuuchi" })], // 40
            ["r2", mockRikishi("r2", { rank: "ozeki", division: "makuuchi" })], // 30
            ["r3", mockRikishi("r3", { rank: "sekiwake", division: "makuuchi" })], // 20 → total 90
          ]);
          break;
        default:
          rikishiMap = new Map();
      }

      const heya = MockFactory.createHeya("h1", {
        rikishiIds: Array.from(rikishiMap.keys()),
        koenkaiBand: opts.currentBand,
      });

      const koenkai = MockFactory.createKoenkai("k1", {
        heyaId: "h1",
        strengthBand: opts.currentBand,
        members: opts.existingMembers ?? [],
      });

      const world = MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        rikishi: rikishiMap,
        economy: {
          sponsorPool: {
            sponsors: opts.sponsors,
            koenkais: new Map([["k1", koenkai]]),
          },
        },
        dayIndexGlobal: 100,
      });

      return { world, heya, koenkai };
    };

    const makeInactiveSponsor = (id: string, tier: Sponsor["tier"]): Sponsor =>
      MockFactory.createSponsor(id, { active: false, tier });

    it("recruits eligible inactive sponsors on band upgrade", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", makeInactiveSponsor("s1", "T1")],
        ["s2", makeInactiveSponsor("s2", "T2")],
        ["s3", makeInactiveSponsor("s3", "T3")],
      ]);
      // none → moderate (gap 2, addCount 2)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "moderate",
        sponsors,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("moderate");
      expect(updatedKoenkai.members.length).toBe(2);
      // New members should have sponsorIds from the picked sponsors
      const newSponsorIds = updatedKoenkai.members.map((m) => m.sponsorId);
      expect(newSponsorIds).toContain("s1");
      expect(newSponsorIds).toContain("s2");
      // Recruited sponsors should be marked active
      expect(resolved.economy.sponsorPool?.sponsors.get("s1")?.active).toBe(true);
      expect(resolved.economy.sponsorPool?.sponsors.get("s2")?.active).toBe(true);
      // s3 should remain inactive (only 2 picked)
      expect(resolved.economy.sponsorPool?.sponsors.get("s3")?.active).toBe(false);
    });

    it("respects max 2 sponsors per basho even with larger gap", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", makeInactiveSponsor("s1", "T1")],
        ["s2", makeInactiveSponsor("s2", "T2")],
        ["s3", makeInactiveSponsor("s3", "T3")],
        ["s4", makeInactiveSponsor("s4", "T1")],
      ]);
      // none → powerful (gap 4, but addCount capped at 2)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "powerful",
        sponsors,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("powerful");
      // Only 2 sponsors added despite gap of 4
      expect(updatedKoenkai.members.length).toBe(2);
    });

    it("skips sponsors already in koenkai (Set-based dedup)", () => {
      const sponsors = new Map<string, Sponsor>([
        // s1 is already a member — must not be re-picked
        ["s1", { ...makeInactiveSponsor("s1", "T1"), active: false }],
        ["s2", makeInactiveSponsor("s2", "T2")],
        ["s3", makeInactiveSponsor("s3", "T3")],
      ]);
      const existingMembers: SponsorRelationship[] = [
        {
          relId: "sr_existing",
          sponsorId: "s1",
          targetType: "heya",
          targetId: "h1",
          role: "koenkai_member",
          strength: 2,
          startedAtTick: 50,
        },
      ];
      // none → moderate (gap 2, addCount 2)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "moderate",
        sponsors,
        existingMembers,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("moderate");
      // Should have 3 members: 1 existing + 2 new (s2, s3)
      expect(updatedKoenkai.members.length).toBe(3);
      const sponsorIds = updatedKoenkai.members.map((m) => m.sponsorId);
      expect(sponsorIds).toContain("s1");
      expect(sponsorIds).toContain("s2");
      expect(sponsorIds).toContain("s3");
      // s1 should NOT be re-added as a duplicate
      const s1Count = sponsorIds.filter((id) => id === "s1").length;
      expect(s1Count).toBe(1);
    });

    it("only recruits T1/T2/T3 tier sponsors", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s_t0", makeInactiveSponsor("s_t0", "T0")],
        ["s_t4", makeInactiveSponsor("s_t4", "T4")],
        ["s_t5", makeInactiveSponsor("s_t5", "T5")],
        ["s_t1", makeInactiveSponsor("s_t1", "T1")],
      ]);
      // none → weak (gap 1, addCount 1)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "weak",
        sponsors,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("weak");
      // Only 1 sponsor should be picked, and it must be s_t1 (the only eligible tier)
      expect(updatedKoenkai.members.length).toBe(1);
      expect(updatedKoenkai.members[0].sponsorId).toBe("s_t1");
      // Ineligible tier sponsors should remain inactive
      expect(resolved.economy.sponsorPool?.sponsors.get("s_t0")?.active).toBe(false);
      expect(resolved.economy.sponsorPool?.sponsors.get("s_t4")?.active).toBe(false);
      expect(resolved.economy.sponsorPool?.sponsors.get("s_t5")?.active).toBe(false);
    });

    it("recruits active-but-unseated sponsors — the post-churn free-agent state", () => {
      // Regression coverage for the dead-ladder defect: every sponsor in a
      // live world is active:true (worldgen, entrants, and churned free
      // agents alike). Eligibility must be seating-based, so an active free
      // agent is recruitable — otherwise no upgrade can ever fire.
      const sponsors = new Map<string, Sponsor>([
        ["s1", { ...makeInactiveSponsor("s1", "T1"), active: true }],
      ]);
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "weak",
        sponsors,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("weak");
      expect(updatedKoenkai.members.length).toBe(1);
      expect(updatedKoenkai.members[0].sponsorId).toBe("s1");
    });

    it("skips sponsors seated in another koenkai during upgrade recruitment", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", { ...makeInactiveSponsor("s1", "T1"), active: true }],
        ["s2", { ...makeInactiveSponsor("s2", "T2"), active: true }],
      ]);
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "weak",
        sponsors,
      });
      // Seat s1 in a different heya's koenkai — committed sponsors must not
      // be poached by this heya's band upgrade.
      const pool = assertDefined(world.economy.sponsorPool, "sponsor pool");
      pool.koenkais.set("k2", {
        ...assertDefined(pool.koenkais.get("k1"), "source koenkai k1"),
        koenkaiId: "k2",
        heyaId: "h2",
        members: [
          {
            relId: "sr_s1_seated",
            sponsorId: "s1",
            targetType: "heya",
            targetId: "h2",
            role: "koenkai_member",
            strength: 2,
            startedAtTick: 0,
          },
        ],
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      expect(updatedKoenkai.strengthBand).toBe("weak");
      expect(updatedKoenkai.members.length).toBe(1);
      expect(updatedKoenkai.members[0].sponsorId).toBe("s2");
    });

    it("updates heya koenkaiBand to match target band on upgrade", () => {
      const sponsors = new Map<string, Sponsor>([
        ["s1", makeInactiveSponsor("s1", "T1")],
        ["s2", makeInactiveSponsor("s2", "T2")],
      ]);
      // none → moderate (gap 2)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "moderate",
        sponsors,
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedHeya = assertDefined(resolved.heyas.get("h1"), "heya h1");
      expect(updatedHeya.koenkaiBand).toBe("moderate");
    });

    it("handles no eligible sponsors gracefully", () => {
      // s1 is correct tier but seated in another koenkai; s2 is wrong tier —
      // no eligible sponsors remain for this heya's upgrade.
      const sponsors = new Map<string, Sponsor>([
        ["s1", { ...makeInactiveSponsor("s1", "T1"), active: true }],
        ["s2", makeInactiveSponsor("s2", "T0")], // wrong tier
      ]);
      // none → weak (gap 1, addCount 1)
      const { world } = setupUpgradeWorld({
        currentBand: "none",
        targetBand: "weak",
        sponsors,
      });

      const pool = assertDefined(world.economy.sponsorPool, "sponsor pool");
      pool.koenkais.set("k2", {
        ...assertDefined(pool.koenkais.get("k1"), "source koenkai k1"),
        koenkaiId: "k2",
        heyaId: "h2",
        members: [
          {
            relId: "sr_s1_seated",
            sponsorId: "s1",
            targetType: "heya",
            targetId: "h2",
            role: "koenkai_member",
            strength: 2,
            startedAtTick: 0,
          },
        ],
      });

      const impact = adjustKoenkaiBandToPrestige(world);
      const resolved = resolveImpacts(world, [impact]);

      const updatedKoenkai = assertDefined(resolved.economy.sponsorPool?.koenkais.get("k1"), "koenkai k1");
      // Band should still update even with no new members
      expect(updatedKoenkai.strengthBand).toBe("weak");
      expect(updatedKoenkai.members.length).toBe(0);
    });
  });
});

/**
 * V22-20 — genesis mirror invariant + week-unit startedAtTick.
 *
 * Measured against real worldgen during validation: 336 sponsors with zero
 * sponsor-side relationships versus 171 income-bearing kōenkai memberships.
 * The two-sided mirror is the documented invariant of every organic creation
 * path; genesis must uphold it too. Separately, `startedAtTick` arithmetic is
 * week-based everywhere else in the contract system — the band-adjustment
 * recruit fill must not write day-index values into a week-unit field.
 */
describe("V22-20 — genesis mirror invariant and startedAtTick units", () => {
  it("mirror helper backfills sponsor relationships from kōenkai members, idempotently", async () => {
    // Dynamic import: the helper does not exist pre-fix — a static import of a
    // missing export would fail collection and mask every other pin in this file.
    const mod = (await import("@/engine/economy/sponsorshipQueries")) as Record<string, unknown>;
    const mirror = mod.mirrorKoenkaiMembershipsIntoSponsors as
      | ((pool: SponsorPool) => void)
      | undefined;
    expect(typeof mirror, "mirrorKoenkaiMembershipsIntoSponsors export").toBe("function");
    if (!mirror) return;

    const relA = MockFactory.createSponsorRelationship("SR-A", {
      sponsorId: "s1",
      targetType: "heya",
      targetId: "h1",
      startedAtTick: 0,
    });
    const relB = MockFactory.createSponsorRelationship("SR-B", {
      sponsorId: "s2",
      targetType: "heya",
      targetId: "h1",
      startedAtTick: 0,
    });
    // s2 is already mirrored (organic-recruitment shape) — must not duplicate.
    const pool: SponsorPool = {
      sponsors: new Map([
        ["s1", MockFactory.createSponsor("s1")],
        ["s2", MockFactory.createSponsor("s2", { relationships: [relB] })],
      ]),
      koenkais: new Map([
        ["KN-1", MockFactory.createKoenkai("KN-1", { heyaId: "h1", members: [relA, relB] })],
      ]),
    };

    mirror(pool);

    const s1Rels = pool.sponsors.get("s1")?.relationships ?? [];
    expect(s1Rels.map((r) => r.relId)).toEqual(["SR-A"]);
    expect(s1Rels[0]).toEqual(relA);
    const s2Rels = pool.sponsors.get("s2")?.relationships ?? [];
    expect(s2Rels.filter((r) => r.relId === "SR-B")).toHaveLength(1);

    mirror(pool);
    expect(pool.sponsors.get("s1")?.relationships).toHaveLength(1);
    expect(pool.sponsors.get("s2")?.relationships).toHaveLength(1);
  });

  it("WorldFactory invokes the mirror helper and passes week-based ticks at genesis", () => {
    const factory = readFileSync("src/engine/generation/WorldFactory.ts", "utf8");
    expect(factory).toContain("mirrorKoenkaiMembershipsIntoSponsors");
    expect(factory).not.toMatch(/createKoenkai\([^)]*world\.dayIndexGlobal/);
    expect(factory).toMatch(/createKoenkai\([^)]*world\.week/);
  });

  it("adjustKoenkaiBandToPrestige writes week-unit startedAtTick, not the day index", () => {
    // Prestige 30 (one ozeki) → target band "moderate" from current "none",
    // triggering the recruit fill. week/dayIndexGlobal deliberately diverge so
    // the unit is unambiguous.
    const sponsors = new Map<string, Sponsor>([
      ["s1", MockFactory.createSponsor("s1", { active: true, tier: "T1" })],
      ["s2", MockFactory.createSponsor("s2", { active: true, tier: "T2" })],
    ]);
    const rikishiMap = new Map([
      ["r1", mockRikishi("r1", { rank: "ozeki", division: "makuuchi" })],
    ]);
    const heya = MockFactory.createHeya("h1", {
      rikishiIds: ["r1"],
      koenkaiBand: "none",
    });
    const koenkai = MockFactory.createKoenkai("k1", {
      heyaId: "h1",
      strengthBand: "none",
      members: [],
    });
    const world = MockFactory.createWorld({
      week: 20,
      dayIndexGlobal: 100,
      heyas: new Map([["h1", heya]]),
      rikishi: rikishiMap,
      economy: {
        sponsorPool: {
          sponsors,
          koenkais: new Map([["k1", koenkai]]),
        },
      },
    });

    const impact = adjustKoenkaiBandToPrestige(world);
    const resolved = resolveImpacts(world, [impact]);

    const updatedKoenkai = assertDefined(
      resolved.economy.sponsorPool?.koenkais.get("k1"),
      "koenkai k1"
    );
    expect(updatedKoenkai.members.length).toBeGreaterThan(0);
    for (const member of updatedKoenkai.members) {
      expect(member.startedAtTick).toBe(20);
    }
  });
});
