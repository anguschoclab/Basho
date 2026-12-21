import { describe, it, expect } from "vitest";
import {
  isRecruitmentPlayerRelevant,
  isMyosekiPlayerRelevant,
  isGovernancePlayerRelevant,
  isSponsorPlayerRelevant,
} from "@/engine/npc/eventSurfacing";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { mockOyakata } from "@tests/unit/engine/utils";
import { assertDefined } from "@tests/helpers/assertions";
import type { MyosekiStock } from "@/engine/types/myoseki";

describe("NPC Activity Surfacing Heuristics", () => {
  const world = generateInitialWorld("test-seed");
  const playerHeyaId = "heya-player";
  world.playerHeyaId = playerHeyaId;

  describe("Recruitment Surfacing", () => {
    it("surfaces headline importance for player-competed talent", () => {
      const candidate = MockFactory.createCandidate("c1", {
        competingSuitors: [
          { heyaId: playerHeyaId, interestBand: "high", offerType: "standard", deadlineWeek: 10 },
        ],
      });
      const importance = isRecruitmentPlayerRelevant(world, candidate);
      expect(importance).toBe("headline");
    });

    it("surfaces major importance for scouted talent", () => {
      const candidate = MockFactory.createCandidate("c2");
      const pool = assertDefined(
        world.recruitment.talentPool,
        "generated world must include a talent pool"
      );
      pool.playerScouting = {
        c2: { scoutingLevel: 2, lastScoutedWeek: 1 },
      };
      const importance = isRecruitmentPlayerRelevant(world, candidate);
      expect(importance).toBe("major");
    });

    it("surfaces notable importance for prodigies", () => {
      const candidate = MockFactory.createCandidate("c3", { isEmergentProdigy: true } as Partial<import("@/engine/types/talent").TalentCandidate>);
      const importance = isRecruitmentPlayerRelevant(world, candidate);
      expect(importance).toBe("notable");
    });
  });

  describe("Myoseki Surfacing", () => {
    it("surfaces major for elite tier shares", () => {
      const playerHeya = mockHeya(playerHeyaId, { funds: 0, oyakataId: "o1" });
      world.heyas.set(playerHeyaId, playerHeya);

      const stock: MyosekiStock = {
        id: "myo-1",
        name: "Test Share",
        prestigeTier: "elite",
        ownerId: "elder-1",
        holderId: "elder-1",
        status: "available",
      };
      const importance = isMyosekiPlayerRelevant(world, stock);
      expect(importance).toBe("major");
    });

    it("surfaces notable for affordable shares with high ambition", () => {
      const playerHeya = world.heyas.get(playerHeyaId)!;
      playerHeya.funds = 1000000;
      playerHeya.oyakataId = "o1";
      const oyakata = mockOyakata("o1", { name: "Test Oyakata", traits: { ambition: 80 } });
      world.oyakata.set("o1", oyakata);

      const stock: MyosekiStock = {
        id: "myo-2",
        name: "Test Share",
        prestigeTier: "respected",
        ownerId: "elder-1",
        holderId: "elder-1",
        status: "available",
        askingPrice: 500000,
      };
      const importance = isMyosekiPlayerRelevant(world, stock);
      expect(importance).toBe("notable");
    });
  });

  describe("Governance Surfacing", () => {
    it("surfaces headline for critical rulings", () => {
      const importance = isGovernancePlayerRelevant("some-heya", "critical");
      expect(importance).toBe("headline");
    });

    it("surfaces major for major rulings", () => {
      const importance = isGovernancePlayerRelevant("some-heya", "major");
      expect(importance).toBe("major");
    });
  });

  describe("Sponsorship Surfacing", () => {
    it("surfaces notable for high tier sponsors", () => {
      const importance = isSponsorPlayerRelevant("T5");
      expect(importance).toBe("notable");
    });

    it("surfaces minor for low tier sponsors", () => {
      const importance = isSponsorPlayerRelevant("T1");
      expect(importance).toBe("minor");
    });
  });
});
