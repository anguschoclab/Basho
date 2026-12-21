/**
 * sponsorProjection.test.ts
 *
 * V22-20 — canonical sponsor digest integrity.
 *
 * The digest is the single engine→UI projection feeding SponsorContractsPanel,
 * SponsorshipHub, and SponsorSatisfactionChart. It must project canonical
 * engine fields (`sponsorId`, `displayName`, `startedAtTick`) — never legacy
 * aliases — order by a total tier ordering, filter by canonical targeting,
 * and represent open-ended contracts truthfully (`weeksRemaining: null`,
 * never a false zero-week expiry).
 */

import { describe, it, expect } from "vitest";
import { projectSponsorUIDigest } from "@/presenters/projections/sponsorProjection";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import type { Sponsor, SponsorRelationship, SponsorTier } from "@/engine/types/sponsors";
import type { WorldState } from "@/engine/types/world";

const PLAYER_HEYA = "h1";
const KNOWN_WEEK = 20;

function relationshipFor(
  sponsorId: string,
  overrides: Partial<SponsorRelationship> = {}
): SponsorRelationship {
  return MockFactory.createSponsorRelationship(`rel_${sponsorId}`, {
    sponsorId,
    targetType: "heya",
    targetId: PLAYER_HEYA,
    role: "koenkai_member",
    strength: 3,
    startedAtTick: 5,
    ...overrides,
  });
}

function sponsorWith(
  id: string,
  tier: SponsorTier,
  relationships: SponsorRelationship[],
  overrides: Partial<Sponsor> = {}
): Sponsor {
  return MockFactory.createSponsor(id, {
    displayName: `Sponsor ${id}`,
    tier,
    relationships,
    ...overrides,
  });
}

function worldWithSponsors(
  sponsors: Sponsor[],
  week = KNOWN_WEEK
): WorldState {
  const heya = mockHeya(PLAYER_HEYA, { koenkaiBand: "none" });
  return makeMockWorld({
    playerHeyaId: PLAYER_HEYA,
    week,
    heyas: new Map([[PLAYER_HEYA, heya]]),
    economy: {
      sponsorPool: {
        sponsors: new Map(sponsors.map((s) => [s.sponsorId, s])),
        koenkais: new Map(),
      },
    },
  });
}

describe("projectSponsorUIDigest — canonical identity and contract fields", () => {
  it("projects sponsorId, names, since, and contract fields from canonical engine fields", () => {
    const rel = relationshipFor("s1", {
      strength: 4,
      startedAtTick: 7,
      endsAtTick: KNOWN_WEEK + 4,
      role: "benefactor",
    });
    const sponsor = sponsorWith("s1", "T2", [rel], {
      displayName: "Canonical Foods KK",
      category: "regional_corporation",
    });
    const world = worldWithSponsors([sponsor]);

    const digest = assertDefined(projectSponsorUIDigest(world));
    expect(digest.activeSponsors).toHaveLength(1);
    const row = digest.activeSponsors[0];

    expect(row.sponsorId).toBe("s1");
    expect(row.sponsorName).toBe("Canonical Foods KK");
    expect(row.name).toBe("Canonical Foods KK");
    expect(row.relId).toBe("rel_s1");
    expect(row.since).toBe(7);
    expect(row.tier).toBe("T2");
    expect(row.role).toBe("benefactor");
    expect(row.category).toBe("regional_corporation");
    // T2 monthly income is the canonical engine table value.
    expect(row.monthlyIncome).toBe(750_000);
    expect(row.power).toBe(4);
    expect(row.weeksRemaining).toBe(4);
    expect(row.isExpiringSoon).toBe(true);
  });

  it("orders active sponsors T5 → T0 as a total ordering, strength breaking ties", () => {
    const tiers: SponsorTier[] = ["T0", "T1", "T2", "T3", "T4", "T5"];
    const sponsors = tiers.map((tier) => sponsorWith(`s_${tier}`, tier, [relationshipFor(`s_${tier}`)]));
    // Two extra T3s to prove the strength tie-break inside one tier.
    sponsors.push(
      sponsorWith("s_t3_weak", "T3", [relationshipFor("s_t3_weak", { strength: 1 })]),
      sponsorWith("s_t3_strong", "T3", [relationshipFor("s_t3_strong", { strength: 5 })])
    );
    const world = worldWithSponsors(sponsors);

    const digest = assertDefined(projectSponsorUIDigest(world));
    const ids = digest.activeSponsors.map((s) => s.sponsorId);
    expect(ids).toEqual([
      "s_T5",
      "s_T4",
      "s_t3_strong",
      "s_T3",
      "s_t3_weak",
      "s_T2",
      "s_T1",
      "s_T0",
    ]);
  });

  it("includes only relationships whose canonical targetType/targetId identify the player heya", () => {
    const forPlayer = relationshipFor("s1");
    const forOtherHeya = relationshipFor("s2", { targetId: "h2" });
    // A non-heya targetType whose targetId coincidentally matches the heya id
    // must not leak into the player digest — targeting is a composite key.
    const wrongType = relationshipFor("s3", { targetType: "rikishi", targetId: PLAYER_HEYA });
    const world = worldWithSponsors([
      sponsorWith("s1", "T2", [forPlayer]),
      sponsorWith("s2", "T2", [forOtherHeya]),
      sponsorWith("s3", "T2", [wrongType]),
    ]);

    const digest = assertDefined(projectSponsorUIDigest(world));
    expect(digest.activeSponsors.map((s) => s.sponsorId)).toEqual(["s1"]);
  });
});

describe("projectSponsorUIDigest — open-ended contract honesty", () => {
  it("projects open-ended relationships as weeksRemaining null / not expiring", () => {
    const openEnded = relationshipFor("s_open");
    expect(openEnded.endsAtTick).toBeUndefined();
    const world = worldWithSponsors([sponsorWith("s_open", "T2", [openEnded])]);

    const digest = assertDefined(projectSponsorUIDigest(world));
    const row = digest.activeSponsors[0];
    expect(row.weeksRemaining).toBeNull();
    expect(row.isExpiringSoon).toBe(false);
    expect(digest.expiringCount).toBe(0);
  });

  it("projects finite contracts inside and outside the renewal window honestly", () => {
    const inWindow = relationshipFor("s_in", { endsAtTick: KNOWN_WEEK + 4 });
    const beyondWindow = relationshipFor("s_out", { endsAtTick: KNOWN_WEEK + 30 });
    const world = worldWithSponsors([
      sponsorWith("s_in", "T2", [inWindow]),
      sponsorWith("s_out", "T3", [beyondWindow]),
    ]);

    const digest = assertDefined(projectSponsorUIDigest(world));
    const rowsById = new Map(digest.activeSponsors.map((s) => [s.sponsorId, s]));
    expect(rowsById.get("s_in")?.weeksRemaining).toBe(4);
    expect(rowsById.get("s_in")?.isExpiringSoon).toBe(true);
    expect(rowsById.get("s_out")?.weeksRemaining).toBe(30);
    expect(rowsById.get("s_out")?.isExpiringSoon).toBe(false);
    // Only finite in-window contracts count as expiring.
    expect(digest.expiringCount).toBe(1);
  });

  it("projects the genesis mirror shape — kōenkai members with no endsAtTick — as active sponsors", () => {
    // Real genesis relationships carry exactly: relId, sponsorId, targetType,
    // targetId, role, strength, startedAtTick — no endsAtTick. This is the
    // shape the worldgen mirror invariant produces; the legacy-field mismatch
    // survived because tests never exercised the real field set.
    const genesisRel: SponsorRelationship = {
      relId: "SR-GENESIS1",
      sponsorId: "s_gen",
      targetType: "heya",
      targetId: PLAYER_HEYA,
      role: "koenkai_member",
      strength: 2,
      startedAtTick: 0,
    };
    const sponsor = sponsorWith("s_gen", "T1", [genesisRel], {
      displayName: "Genesis Shōten",
    });
    const world = worldWithSponsors([sponsor]);

    const digest = assertDefined(projectSponsorUIDigest(world));
    expect(digest.activeSponsors).toHaveLength(1);
    const row = digest.activeSponsors[0];
    expect(row.sponsorId).toBe("s_gen");
    expect(row.sponsorName).toBe("Genesis Shōten");
    expect(row.since).toBe(0);
    expect(row.weeksRemaining).toBeNull();
    expect(row.isExpiringSoon).toBe(false);
  });
});
