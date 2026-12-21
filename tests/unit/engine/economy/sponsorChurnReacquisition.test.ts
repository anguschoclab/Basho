import { describe, it, expect } from "vitest";
import { processSponsorChurn } from "@/engine/economy/sponsorshipMutations";
import { filterEligibleSponsors } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { Koenkai } from "@/engine/types/sponsors";

describe("sponsor churn — free agency not death", () => {
  it("churned sponsor stays active and re-eligible for other heyas", () => {
    const sponsor = MockFactory.createSponsor("sp-1", {
      relationships: [
        {
          relId: "rel-sp-1",
          sponsorId: "sp-1",
          targetType: "heya",
          targetId: "heya-1",
          role: "koenkai_member",
          strength: 2,
          startedAtTick: 0,
        },
      ],
    });
    // local_business churn threshold is 20 — a zero-prestige heya fails it
    const world = makeMockWorld({
      heyas: new Map([["heya-1", makeMockHeya("heya-1")]]),
      economy: {
        sponsorPool: {
          sponsors: new Map([["sp-1", sponsor]]),
          koenkais: new Map([
            [
              "k-1",
              {
                koenkaiId: "k-1",
                heyaId: "heya-1",
                strengthBand: "weak",
                members: [
                  {
                    relId: "rel-sp-1",
                    sponsorId: "sp-1",
                    targetType: "heya",
                    targetId: "heya-1",
                    role: "koenkai_member",
                    strength: 2,
                    startedAtTick: 0,
                  },
                ],
                createdAtTick: 0,
                lastChangedTick: 0,
              } as Koenkai,
            ],
          ]),
        },
      },
    });

    const impact = processSponsorChurn(world);
    const resolved = resolveImpacts(world, [impact]);

    const after = resolved.economy.sponsorPool!.sponsors.get("sp-1")!;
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

describe("sponsor re-sign cooldown", () => {
  function churnedWorld() {
    const sponsor = MockFactory.createSponsor("sp-1", {
      relationships: [
        {
          relId: "rel-sp-1",
          sponsorId: "sp-1",
          targetType: "heya",
          targetId: "heya-1",
          role: "koenkai_member",
          strength: 2,
          startedAtTick: 0,
        },
      ],
    });
    const world = makeMockWorld({
      heyas: new Map([["heya-1", makeMockHeya("heya-1")]]),
      economy: {
        sponsorPool: {
          sponsors: new Map([["sp-1", sponsor]]),
          koenkais: new Map([
            [
              "k-1",
              {
                koenkaiId: "k-1",
                heyaId: "heya-1",
                strengthBand: "weak",
                members: [
                  {
                    relId: "rel-sp-1",
                    sponsorId: "sp-1",
                    targetType: "heya",
                    targetId: "heya-1",
                    role: "koenkai_member",
                    strength: 2,
                    startedAtTick: 0,
                  },
                ],
                createdAtTick: 0,
                lastChangedTick: 0,
              } as Koenkai,
            ],
          ]),
        },
      },
    });
    const impact = processSponsorChurn(world);
    return resolveImpacts(world, [impact]);
  }

  it("stamps departure memory on the churned sponsor", () => {
    const resolved = churnedWorld();
    const after = resolved.economy.sponsorPool!.sponsors.get("sp-1")!;
    expect(after.departedHeyaId).toBe("heya-1");
    expect(after.departedAtTick).toBeTypeOf("number");
  });

  it("the departing heya cannot re-sign the sponsor inside the cooldown window", () => {
    const resolved = churnedWorld();
    // week 0/undefined → zero elapsed — well inside the 52-week cooldown
    const eligible = filterEligibleSponsors(resolved, "heya-1");
    expect(eligible.map((s) => s.sponsorId)).not.toContain("sp-1");
  });

  it("other heyas are unaffected by the cooldown", () => {
    const resolved = churnedWorld();
    const eligible = filterEligibleSponsors(resolved, "heya-2");
    expect(eligible.map((s) => s.sponsorId)).toContain("sp-1");
  });

  it("the departing heya can re-sign once the cooldown lapses", () => {
    const resolved = churnedWorld();
    (resolved as { week: number }).week = 60; // past the 52-week cooldown
    const eligible = filterEligibleSponsors(resolved, "heya-1");
    expect(eligible.map((s) => s.sponsorId)).toContain("sp-1");
  });
});
