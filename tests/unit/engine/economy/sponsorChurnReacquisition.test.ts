import { describe, it, expect } from "vitest";
import { processSponsorChurn } from "@/engine/economy/sponsorshipMutations";
import { filterEligibleSponsors } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld, makeMockHeya } from "@tests/unit/engine/utils";
import type { Sponsor, Koenkai } from "@/engine/types/sponsors";

function makeSponsor(id: string): Sponsor {
  return {
    sponsorId: id,
    displayName: `Sponsor ${id}`,
    category: "local_business",
    tier: "T2",
    originRegionId: "kanto",
    industryTag: "food",
    toneTag: "traditional",
    prestigeAffinity: 50,
    loyalty: 50,
    scandalTolerance: 50,
    riskAppetite: 50,
    visibilityPreference: 1,
    active: true,
    satisfaction: 60,
    createdAtTick: 0,
    lastSeenTick: 0,
    relationships: [
      { relId: `rel-${id}`, sponsorId: id, targetType: "heya", targetId: "heya-1", role: "koenkai_member", strength: 2, startedAtTick: 0 },
    ],
  };
}

describe("sponsor churn — free agency not death", () => {
  it("churned sponsor stays active and re-eligible for other heyas", () => {
    const sponsor = makeSponsor("sp-1");
    // local_business churn threshold is 20 — a zero-prestige heya fails it
    const world = makeMockWorld({
      heyas: new Map([["heya-1", makeMockHeya("heya-1")]]),
      sponsorPool: {
        sponsors: new Map([["sp-1", sponsor]]),
        koenkais: new Map([
          ["k-1", { koenkaiId: "k-1", heyaId: "heya-1", strengthBand: "weak", members: [{ relId: "rel-sp-1", sponsorId: "sp-1", targetType: "heya", targetId: "heya-1", role: "koenkai_member", strength: 2, startedAtTick: 0 }], createdAtTick: 0, lastChangedTick: 0 } as Koenkai],
        ]),
      } as never,
    }) as never;

    const impact = processSponsorChurn(world);
    const resolved = resolveImpacts(world, [impact]);

    const after = resolved.sponsorPool!.sponsors.get("sp-1")!;
    // The regression being pinned: before the fix, churn stamped
    // active:false — the sponsor could never be re-recruited by anyone and
    // the league pool drained one-way.
    expect(after.active).toBe(true);
    expect(after.relationships.some((r) => r.targetId === "heya-1")).toBe(false);
    // exit sours sentiment below the cap
    expect(after.satisfaction).toBeLessThanOrEqual(25);
    // and another heya can now recruit them
    const eligible = filterEligibleSponsors(resolved, "heya-2");
    expect(eligible.map((s) => s.sponsorId)).toContain("sp-1");
  });
});
