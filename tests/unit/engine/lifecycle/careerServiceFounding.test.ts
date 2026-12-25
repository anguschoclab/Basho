/**
 * Test: the unified retirement processor triggers oyakata conversion + stable founding.
 *
 * Historical defect: the AutoSim path had no founding logic — stables were frozen at
 * their initial count over a 25-year sim. The fix routes processRetireeOyakataConversion
 * through the unified processor so accomplished retirees convert to oyakata and may
 * found stables on every path. W5.1 removed the CareerService compatibility facade
 * this test originally exercised — the assertions are unchanged because the facade
 * was a pure pass-through.
 */

import { describe, it, expect } from "vitest";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

describe("processAllRetirements — oyakata conversion + founding", () => {
  it("an accomplished retirement-age retiree is converted to oyakata even with an empty myoseki market", () => {
    // --- Set up the retiree ---
    // birthYear 1980, world.year 2025 → age 45 → mandatory retirement
    // careerWins 400 → isAccomplished = true
    const retiree = createRikishiFixture("legend-cs", {
      heyaId: "old-heya-cs",
      rank: "maegashira",
      division: "makuuchi",
      birthYear: 1980,
      careerWins: 400,
      nationality: "Japan",
      isRetired: false,
      injured: false,
      injuryWeeksRemaining: 0,
    });

    // --- World with exhausted myoseki market (all stocks held, none available) ---
    const heyas = new Map([
      ["old-heya-cs", createHeyaFixture("old-heya-cs", { rikishiIds: ["legend-cs"] })],
      ["filler-cs", createHeyaFixture("filler-cs", { rikishiIds: [] })],
    ]);

    const world = createWorldFixture({
      year: 2025,
      heyas,
      rikishi: new Map([["legend-cs", retiree]]),
      // Empty stocks object = fully exhausted, no available stock
      economy: { myosekiMarket: { stocks: {}, history: [] } },
    });

    // Sanity check: retiree is in activeRikishiIds (patched by createWorldFixture)
    expect(world.activeRikishiIds.has("legend-cs")).toBe(true);

    const before = {
      heyaCount: world.heyas.size,
      oyakataCount: world.oyakata?.size ?? 0,
    };

    // --- Run the unified retirement processor ---
    const impact = processAllRetirements(world).impact;
    const next = resolveImpacts(world, [impact]);

    // --- Assert deterministic outcomes ---

    // 1. An accomplished, retirement-age rikishi with an empty myoseki market MUST
    //    convert to an oyakata through the unified processor.
    const oyakataConverted = (next.oyakata?.size ?? 0) > before.oyakataCount;
    expect(
      oyakataConverted,
      `Expected a new oyakata (was ${before.oyakataCount}, now ${next.oyakata?.size ?? 0}). ` +
        `Oyakata conversion is deterministic once an accomplished retiree is detected.`
    ).toBe(true);

    // 2. The minted merit stock must be persisted as "held" in the returned world.
    //    This confirms the stock was minted AND transferred — not just created in memory.
    const heldStocks = Object.values(next.economy.myosekiMarket?.stocks ?? {}).filter(
      (s) => s.status === "held"
    );
    expect(
      heldStocks.length,
      `Expected at least one held stock in myosekiMarket.stocks (found ${heldStocks.length}). ` +
        `Merit-mint fix should persist the minted stock as held.`
    ).toBeGreaterThan(0);

    // Stable founding is RNG-gated at 35%, so it is NOT hard-asserted here (that would
    // flake). The 25-year diagnostic validates that heyaCount becomes dynamic over a full sim.
  });
});
