import { describe, it, expect } from "vitest";
import { renewSponsorContract } from "@/engine/economy/SponsorContractService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld } from "@tests/unit/engine/utils";
import type { WorldState } from "@/engine/types/world";
import type { Sponsor, SponsorRelationship, SponsorPool } from "@/engine/types/sponsors";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";

function makeSponsor(strength: 1 | 2 | 3 | 4 | 5 = 3): Sponsor {
  const rel: SponsorRelationship = MockFactory.createSponsorRelationship("rel1", {
    sponsorId: "s1",
    targetType: "heya",
    targetId: "h1",
    role: "benefactor",
    strength,
    startedAtTick: 48,
    endsAtTick: 100,
  });
  return MockFactory.createSponsor("s1", {
    displayName: "Test Sponsor",
    category: "local_business",
    tier: "T2",
    prestigeAffinity: 50,
    loyalty: 50,
    scandalTolerance: 50,
    riskAppetite: 50,
    visibilityPreference: 1,
    satisfaction: 50,
    createdAtTick: 0,
    lastSeenTick: 0,
    originRegionId: "r1",
    industryTag: "tech",
    toneTag: "traditional",
    active: true,
    relationships: [rel],
  });
}

function makeSponsorWorld(strength: 1 | 2 | 3 | 4 | 5 = 3): WorldState {
  const sponsor = makeSponsor(strength);
  const pool: SponsorPool = {
    sponsors: new Map([["s1", sponsor]]),
    koenkais: new Map(),
  };
  return makeMockWorld({
    economy: { sponsorPool: pool },
    week: 10,
  });
}

/**
 * V22-20 — renewal must be mirror-consistent.
 *
 * Recruitment mirrors every new relationship into both `sponsor.relationships`
 * and the owning kōenkai's `members`; churn removes it from both. Renewal must
 * update the same canonical relationship in both places — a sponsor-side-only
 * write leaves the kōenkai mirror (the engine-authoritative income/UI source)
 * stale at the old end date and strength.
 */
describe("renewSponsorContract — kōenkai mirror consistency (V22-20)", () => {
  function makeMirroredWorld(strength: 1 | 2 | 3 | 4 | 5 = 3): WorldState {
    const rel: SponsorRelationship = MockFactory.createSponsorRelationship("rel1", {
      sponsorId: "s1",
      targetType: "heya",
      targetId: "h1",
      role: "koenkai_member",
      strength,
      startedAtTick: 4,
      endsAtTick: 40,
    });
    const sponsor = MockFactory.createSponsor("s1", {
      displayName: "Mirrored Sponsor",
      tier: "T2",
      loyalty: 50,
      active: true,
      relationships: [rel],
    });
    const koenkai = MockFactory.createKoenkai("KN-H1", {
      heyaId: "h1",
      members: [rel],
    });
    const heya = mockHeya("h1", { koenkaiId: "KN-H1" });
    const pool: SponsorPool = {
      sponsors: new Map([["s1", sponsor]]),
      koenkais: new Map([["KN-H1", koenkai]]),
    };
    return makeMockWorld({
      heyas: new Map([["h1", heya]]),
      economy: { sponsorPool: pool },
      week: 10,
    });
  }

  it("renews endsAtTick in both the sponsor relationships and the kōenkai members mirror", () => {
    const world = makeMirroredWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);

    const updatedSponsorRel = nextWorld.economy.sponsorPool?.sponsors
      .get("s1")
      ?.relationships.find((r) => r.relId === "rel1");
    const mirroredRel = nextWorld.economy.sponsorPool?.koenkais
      .get("KN-H1")
      ?.members.find((m) => m.relId === "rel1");

    expect(updatedSponsorRel?.endsAtTick).toBe(62); // week 10 + 52
    expect(mirroredRel?.endsAtTick).toBe(62);
  });

  it("renews capped strength in both copies, not only the sponsor-side array", () => {
    const world = makeMirroredWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);

    const updatedSponsorRel = nextWorld.economy.sponsorPool?.sponsors
      .get("s1")
      ?.relationships.find((r) => r.relId === "rel1");
    const mirroredRel = nextWorld.economy.sponsorPool?.koenkais
      .get("KN-H1")
      ?.members.find((m) => m.relId === "rel1");

    expect(updatedSponsorRel?.strength).toBe(4);
    expect(mirroredRel?.strength).toBe(4);
  });

  it("does not duplicate or drop mirrored memberships — exactly one entry per side", () => {
    const world = makeMirroredWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);

    const sponsorRels = nextWorld.economy.sponsorPool?.sponsors.get("s1")?.relationships ?? [];
    const mirrorMembers = nextWorld.economy.sponsorPool?.koenkais.get("KN-H1")?.members ?? [];
    expect(sponsorRels.filter((r) => r.relId === "rel1")).toHaveLength(1);
    expect(mirrorMembers.filter((m) => m.relId === "rel1")).toHaveLength(1);
  });
});

describe("Bug B: renewSponsorContract uses rel.strength (not rel.power)", () => {
  it("renews contract with strength 3 → strength 4", () => {
    const world = makeSponsorWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);
    const updatedSponsor = nextWorld.economy.sponsorPool?.sponsors.get("s1");
    const updatedRel = updatedSponsor?.relationships.find((r) => r.relId === "rel1");
    expect(updatedRel?.strength).toBe(4);
  });

  it("renews contract with strength 5 → stays at 5 (capped)", () => {
    const world = makeSponsorWorld(5);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);
    const updatedSponsor = nextWorld.economy.sponsorPool?.sponsors.get("s1");
    const updatedRel = updatedSponsor?.relationships.find((r) => r.relId === "rel1");
    expect(updatedRel?.strength).toBe(5);
  });

  it("does not produce NaN strength", () => {
    const world = makeSponsorWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);
    const updatedSponsor = nextWorld.economy.sponsorPool?.sponsors.get("s1");
    const updatedRel = updatedSponsor?.relationships.find((r) => r.relId === "rel1");
    expect(updatedRel?.strength).not.toBeNaN();
    expect(typeof updatedRel?.strength).toBe("number");
  });

  it("extends endsAtTick by 52 weeks", () => {
    const world = makeSponsorWorld(3);
    const impact = renewSponsorContract(world, "rel1", "s1");
    const nextWorld = resolveImpacts(world, [impact]);
    const updatedSponsor = nextWorld.economy.sponsorPool?.sponsors.get("s1");
    const updatedRel = updatedSponsor?.relationships.find((r) => r.relId === "rel1");
    expect(updatedRel?.endsAtTick).toBe(62); // week 10 + 52
  });
});
