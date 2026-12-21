import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi } from "vitest";
import { phase01_monthly_market } from "@/engine/tick/phases/phase01_monthly_market";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { SeededRNG } from "@/engine/core/rng";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { MyosekiMarket } from "@/engine/types/myoseki";
import { assertDefined } from "@tests/helpers/assertions";

describe("phase01_monthly_market", () => {
  it("does nothing if it's not a month boundary", () => {
    const world = makeMockWorld({
      transientContext: {
        boundaries: { monthBoundary: false, yearBoundary: false },
      },
    });

    const impact = phase01_monthly_market(world);
    expect(impact.worldFields).toBeUndefined();
  });

  it("early returns when there are no stocks", () => {
    const world = makeMockWorld({
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
      economy: {
        // Deliberate malformed input: legacy saves may lack the stocks map —
        // the phase must bail out rather than crash.
        myosekiMarket: malformedInput<MyosekiMarket>(
          { stocks: undefined, history: [] },
          "legacy save without stocks map must be tolerated"
        ),
      },
    });

    const impact = phase01_monthly_market(world);
    expect(impact.worldFields).toBeUndefined();
  });

  it("drifts stock prices on month boundary using RNG", () => {
    const world = makeMockWorld({
      year: 2024,
      calendar: { currentWeek: 4, month: 1 },
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
      economy: {
        myosekiMarket: {
          stocks: {
            stock1: {
              id: "stock1",
              name: "Test Myoseki",
              prestigeTier: "respected",
              ownerId: "elder-1",
              holderId: "elder-1",
              status: "available",
              askingPrice: 100000000,
            },
            stock2: {
              id: "stock2",
              name: "Owned Myoseki",
              prestigeTier: "respected",
              ownerId: "heya1",
              holderId: "heya1",
              status: "held",
            },
          },
          history: [],
        },
      },
    });

    // Mock RNG to return a specific value (0.9) to make the price drift predictable
    const rng = new SeededRNG("market-test-seed");
    vi.spyOn(rng, "next").mockReturnValue(0.9);
    vi.spyOn(RNGRegistry, "getSystemRNG").mockReturnValue(rng);

    const impact = phase01_monthly_market(world);

    expect(typeof impact.metadata).toBe("object");

    const newMarket = impact.economyUpdates?.myosekiMarket;
    expect(typeof assertDefined(newMarket).stocks).toBe("object");

    // With RNG=0.9, mid=0.5, range=0.06: drift = 1 + (0.9 - 0.5) * 0.06 = 1.024
    // New asking price = 100,000,000 * 1.024 = 102,400,000
    expect(assertDefined(newMarket).stocks["stock1"].askingPrice).toBe(102400000);

    // Owned stock shouldn't get an asking price
    expect(assertDefined(newMarket).stocks["stock2"].askingPrice).toBeUndefined();

    vi.restoreAllMocks();
  });
});
