import { describe, it, expect } from "vitest";
import { runGovernanceReview } from "@/engine/governance/services/governanceReview";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import {
  CHRONIC_UNDERPERFORMANCE_BASHO,
  PRESTIGE_COLLAPSE_BAND,
  NON_FINANCIAL_MERGER_MAX_ROSTER,
} from "@/constants/engine/economic";

describe("non-financial merger — chronic underperformance + prestige collapse", () => {
  it("triggers merger for small struggling stable with chronic underperformance", () => {
    const world = createWorldFixture();

    // Target stable (healthy, has room, has enough rikishi to avoid low-roster merger)
    const target = createHeyaFixture("heya-target", {
      prestigeBand: "respected",
      funds: 10_000_000,
      rikishiIds: ["rt1", "rt2", "rt3"],
    });
    world.heyas.set("heya-target", target);
    world.rikishi.set("rt1", createRikishiFixture("rt1", { heyaId: "heya-target" }));
    world.rikishi.set("rt2", createRikishiFixture("rt2", { heyaId: "heya-target" }));
    world.rikishi.set("rt3", createRikishiFixture("rt3", { heyaId: "heya-target" }));

    // Source stable: small roster, prestige collapsed, chronic underperformance,
    // but NOT in financial distress (funds positive)
    const source = createHeyaFixture("heya-source", {
      prestigeBand: PRESTIGE_COLLAPSE_BAND,
      funds: 500_000,
      runwayBand: "secure",
      consecutiveUnderperformanceBasho: CHRONIC_UNDERPERFORMANCE_BASHO,
      rikishiIds: ["r1", "r2"],
    });
    world.heyas.set("heya-source", source);

    // Add rikishi to source
    world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "heya-source" }));
    world.rikishi.set("r2", createRikishiFixture("r2", { heyaId: "heya-source" }));

    // Player is not the source
    world.playerHeyaId = "heya-player";
    world.heyas.set(
      "heya-player",
      createHeyaFixture("heya-player", { rikishiIds: ["rp1", "rp2", "rp3"] })
    );
    world.rikishi.set("rp1", createRikishiFixture("rp1", { heyaId: "heya-player" }));
    world.rikishi.set("rp2", createRikishiFixture("rp2", { heyaId: "heya-player" }));
    world.rikishi.set("rp3", createRikishiFixture("rp3", { heyaId: "heya-player" }));

    // Add filler heyas to exceed HEYA_FLOOR so merger is not blocked
    for (let i = 0; i < 8; i++) {
      const id = `heya-fill-${i}`;
      world.heyas.set(id, createHeyaFixture(id, { rikishiIds: [`rf${i}1`, `rf${i}2`, `rf${i}3`] }));
      world.rikishi.set(`rf${i}1`, createRikishiFixture(`rf${i}1`, { heyaId: id }));
      world.rikishi.set(`rf${i}2`, createRikishiFixture(`rf${i}2`, { heyaId: id }));
      world.rikishi.set(`rf${i}3`, createRikishiFixture(`rf${i}3`, { heyaId: id }));
    }

    const initialHeyaCount = world.heyas.size;
    const impact = runGovernanceReview(world);
    const newWorld = resolveImpacts(world, [impact]);

    // Source heya should be removed (merged)
    expect(newWorld.heyas.has("heya-source")).toBe(false);
    expect(newWorld.heyas.size).toBe(initialHeyaCount - 1);
  });

  it("removes the absorbed stable's oyakata and returns its elder stock to the JSA pool", () => {
    const world = createWorldFixture();

    const target = createHeyaFixture("heya-target", {
      prestigeBand: "respected",
      funds: 10_000_000,
      rikishiIds: ["rt1", "rt2", "rt3"],
    });
    world.heyas.set("heya-target", target);
    world.rikishi.set("rt1", createRikishiFixture("rt1", { heyaId: "heya-target" }));
    world.rikishi.set("rt2", createRikishiFixture("rt2", { heyaId: "heya-target" }));
    world.rikishi.set("rt3", createRikishiFixture("rt3", { heyaId: "heya-target" }));

    const source = createHeyaFixture("heya-source", {
      prestigeBand: PRESTIGE_COLLAPSE_BAND,
      funds: 500_000,
      runwayBand: "secure",
      consecutiveUnderperformanceBasho: CHRONIC_UNDERPERFORMANCE_BASHO,
      rikishiIds: ["r1", "r2"],
      oyakataId: "o-src",
    });
    world.heyas.set("heya-source", source);
    world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "heya-source" }));
    world.rikishi.set("r2", createRikishiFixture("r2", { heyaId: "heya-source" }));
    world.oyakata.set("o-src", createOyakataFixture("o-src", { heyaId: "heya-source" }));
    world.economy.myosekiMarket = {
      stocks: {
        "ms-held": {
          id: "ms-held",
          name: "HeldShare",
          prestigeTier: "modest",
          ownerId: "o-src",
          holderId: "o-src",
          status: "held",
        },
      },
      history: [],
    } as NonNullable<typeof world.economy.myosekiMarket>;

    world.playerHeyaId = "heya-player";
    world.heyas.set("heya-player", createHeyaFixture("heya-player"));
    for (let i = 0; i < 8; i++) {
      const id = `heya-fill-${i}`;
      world.heyas.set(id, createHeyaFixture(id, { rikishiIds: [`rf${i}1`, `rf${i}2`, `rf${i}3`] }));
      world.rikishi.set(`rf${i}1`, createRikishiFixture(`rf${i}1`, { heyaId: id }));
      world.rikishi.set(`rf${i}2`, createRikishiFixture(`rf${i}2`, { heyaId: id }));
      world.rikishi.set(`rf${i}3`, createRikishiFixture(`rf${i}3`, { heyaId: id }));
    }

    const next = resolveImpacts(world, [runGovernanceReview(world)]);

    expect(next.heyas.has("heya-source")).toBe(false);
    // No orphaned oyakata pointing at a deleted stable, and the share it
    // held is back on the open market for the next generation.
    expect(next.oyakata.has("o-src")).toBe(false);
    const stock = next.economy.myosekiMarket?.stocks["ms-held"];
    expect(stock?.status).toBe("available");
    expect(stock?.ownerId).toBe("JSA");
    expect(stock?.holderId).toBe("JSA");
  });

  it("does NOT trigger non-financial merger when roster is too large", () => {
    const world = createWorldFixture();

    const target = createHeyaFixture("heya-target", {
      prestigeBand: "respected",
      funds: 10_000_000,
    });
    world.heyas.set("heya-target", target);

    // Source has too many rikishi
    const rikishiIds: string[] = [];
    for (let i = 0; i < NON_FINANCIAL_MERGER_MAX_ROSTER + 1; i++) {
      rikishiIds.push(`r${i}`);
      world.rikishi.set(`r${i}`, createRikishiFixture(`r${i}`, { heyaId: "heya-source" }));
    }

    const source = createHeyaFixture("heya-source", {
      prestigeBand: PRESTIGE_COLLAPSE_BAND,
      funds: 500_000,
      runwayBand: "secure",
      consecutiveUnderperformanceBasho: CHRONIC_UNDERPERFORMANCE_BASHO,
      rikishiIds,
    });
    world.heyas.set("heya-source", source);

    world.playerHeyaId = "heya-player";
    world.heyas.set("heya-player", createHeyaFixture("heya-player"));

    const impact = runGovernanceReview(world);
    const newWorld = resolveImpacts(world, [impact]);

    expect(newWorld.heyas.has("heya-source")).toBe(true);
  });

  it("does NOT trigger non-financial merger when underperformance is below threshold", () => {
    const world = createWorldFixture();

    const target = createHeyaFixture("heya-target", {
      prestigeBand: "respected",
      funds: 10_000_000,
    });
    world.heyas.set("heya-target", target);

    const source = createHeyaFixture("heya-source", {
      prestigeBand: PRESTIGE_COLLAPSE_BAND,
      funds: 500_000,
      runwayBand: "secure",
      consecutiveUnderperformanceBasho: CHRONIC_UNDERPERFORMANCE_BASHO - 1,
      rikishiIds: ["r1", "r2"],
    });
    world.heyas.set("heya-source", source);

    world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "heya-source" }));
    world.rikishi.set("r2", createRikishiFixture("r2", { heyaId: "heya-source" }));

    world.playerHeyaId = "heya-player";
    world.heyas.set("heya-player", createHeyaFixture("heya-player"));

    const impact = runGovernanceReview(world);
    const newWorld = resolveImpacts(world, [impact]);

    expect(newWorld.heyas.has("heya-source")).toBe(true);
  });
});
