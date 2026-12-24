/**
 * D23 Levers 2+3 — cumulative-scandal consequences.
 *
 * Anatomy-probe evidence: a trapped stable's scandalScore climbed 82 → 289
 * over 48 weeks because (a) `reportScandal` never capped the score, unlike
 * every other writer discipline (clampStat 0–100), and (b) closure
 * proceedings require a single CRITICAL-severity incident — cumulative
 * minor-incident spam carries no terminal consequence at any total. Trapped
 * stables could neither exit sanctions nor die, so the population only
 * accumulated. These pins define:
 *
 * - Lever 3: scandalScore is a bounded 0–100 statistic everywhere, including
 *   the reportScandal path.
 * - Lever 2: sustained high cumulative scandal across consecutive governance
 *   reviews escalates to the same board-imposed custody/closure path a
 *   critical incident triggers — repeated scandal IS how real stables die.
 */

import { describe, it, expect } from "vitest";
import { reportScandal } from "@/engine/governance/services/ScandalService";
import { runGovernanceReview } from "@/engine/governance/services/governanceReview";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { heyaCodec } from "@/engine/persistence/codec/entities";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

function worldWithHeyas(...heyas: Heya[]): WorldState {
  const world = createWorldFixture({ cyclePhase: "interim", week: 10 });
  for (const h of heyas) world.heyas.set(h.id, h);
  world.playerHeyaId = "h-player";
  world.heyas.set("h-player", createHeyaFixture("h-player", {}));
  return world;
}

describe("reportScandal — score is bounded", () => {
  it("caps scandalScore at 100 for a major incident on an already-scarred stable", () => {
    const heya = createHeyaFixture("h1", { scandalScore: 95 });
    const world = worldWithHeyas(heya);
    const next = resolveImpacts(world, [reportScandal(world, "h1", "major", "test")]);
    expect(next.heyas.get("h1")!.scandalScore).toBe(100);
  });

  it("caps scandalScore at 100 for minor incident spam at the boundary", () => {
    const heya = createHeyaFixture("h1", { scandalScore: 98 });
    const world = worldWithHeyas(heya);
    const next = resolveImpacts(world, [reportScandal(world, "h1", "minor", "test")]);
    expect(next.heyas.get("h1")!.scandalScore).toBe(100);
  });

  it("does not alter scores below the cap beyond the severity bump", () => {
    const heya = createHeyaFixture("h1", { scandalScore: 40 });
    const world = worldWithHeyas(heya);
    const next = resolveImpacts(world, [reportScandal(world, "h1", "minor", "test")]);
    expect(next.heyas.get("h1")!.scandalScore).toBe(45);
  });
});

describe("runGovernanceReview — sustained cumulative scandal escalates to closure", () => {
  function scarredStable(scandalScore: number, strikes?: number): Heya {
    return createHeyaFixture("h-scarred", {
      scandalScore,
      rikishiIds: ["r1", "r2"],
      prestigeBand: "modest",
      ...(strikes !== undefined ? ({ scandalReviewStrikes: strikes } as Partial<Heya>) : {}),
    });
  }

  function addRosterAndHost(world: WorldState): void {
    world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "h-scarred" }));
    world.rikishi.set("r2", createRikishiFixture("r2", { heyaId: "h-scarred" }));
    world.heyas.set("h-host", createHeyaFixture("h-host", { prestigeBand: "respected" }));
  }

  it("a first high-scandal review records a strike but does not close the stable", () => {
    const world = worldWithHeyas(scarredStable(75, 0));
    addRosterAndHost(world);
    const next = resolveImpacts(world, [runGovernanceReview(world)]);
    const h = next.heyas.get("h-scarred")!;
    expect((h as Heya & { scandalReviewStrikes?: number }).scandalReviewStrikes).toBe(1);
    expect(h.governanceStatus).not.toBe("suspended");
  });

  it("sustained high scandal across consecutive reviews triggers custody proceedings", () => {
    const world = worldWithHeyas(scarredStable(85, 1));
    addRosterAndHost(world);
    const next = resolveImpacts(world, [runGovernanceReview(world)]);
    const h = next.heyas.get("h-scarred")!;
    expect(h.governanceStatus).toBe("suspended");
    expect(h.custodyStatus?.hostHeyaId).toBe("h-host");
    expect(next.rikishi.get("r1")!.inCustodyOf).toBe("h-host");
  });

  it("strikes reset when scandal falls below the review threshold", () => {
    const world = worldWithHeyas(scarredStable(50, 1));
    addRosterAndHost(world);
    const next = resolveImpacts(world, [runGovernanceReview(world)]);
    const h = next.heyas.get("h-scarred")!;
    expect((h as Heya & { scandalReviewStrikes?: number }).scandalReviewStrikes ?? 0).toBe(0);
    expect(h.governanceStatus).not.toBe("suspended");
  });
  it("scandalReviewStrikes round-trips through the save codec", () => {
    const h = scarredStable(80, 1);
    const decoded = heyaCodec.decode(heyaCodec.encode(h, "h"), "h");
    expect((decoded as Heya & { scandalReviewStrikes?: number }).scandalReviewStrikes).toBe(1);
  });
});
