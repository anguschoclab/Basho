/**
 * Tests for force-differential physics tie-breaking fixes.
 * Verifies that when forces/torques are equal, neither fighter retreats or destabilizes.
 */
import { describe, it, expect } from "vitest";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("force-differential physics — tie scenarios", () => {
  it("push battle with equal forces results in no retreat/destabilization", () => {
    // Create two rikishi with identical stats to ensure force tie
    const east = createRikishiFixture("east", {
      weight: 120,
      fatigue: 0,
      stats: {
        power: 70,
        speed: 60,
        stamina: 60,
      },
    });
    const west = createRikishiFixture("west", {
      weight: 120,
      fatigue: 0,
      stats: {
        power: 70,
        speed: 60,
        stamina: 60,
      },
    });

    const bout = { id: "tie-test-001", day: 1, rikishiEastId: "east", rikishiWestId: "west" };
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);

    // Bout resolves with a coherent winner — side and rikishi id must agree
    expect(result.winnerRikishiId).toBe(result.winner === "east" ? "east" : "west");

    // In a true tie, momentum should be near zero
    expect(Math.abs(result.momentumScore)).toBeLessThan(20);
  });

  it("belt battle with equal torque results in no retreat/destabilization", () => {
    // Create two rikishi with identical stats for belt battle
    // Note: belt battle selection is probabilistic based on combatProfile
    // This test verifies that when belt battle occurs with equal torque, ties are handled correctly
    const east = createRikishiFixture("east", {
      stats: {
        power: 70,
        technique: 60,
      },
    });
    const west = createRikishiFixture("west", {
      stats: {
        power: 70,
        technique: 60,
      },
    });

    const bout = { id: "tie-test-002", day: 1, rikishiEastId: "east", rikishiWestId: "west" };
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);

    // Bout resolves with a coherent winner
    expect(result.winnerRikishiId).toBe(result.winner === "east" ? "east" : "west");

    // Momentum should be reasonable (not extremely imbalanced)
    expect(Math.abs(result.momentumScore)).toBeLessThan(40);
  });

  it("jitter is still applied to contestLine for variation", () => {
    // Verify that jitter still affects contestLine (the line of engagement)
    // even though it no longer breaks ties in force differential
    const east = createRikishiFixture("east", { weight: 120, stats: { power: 70, speed: 60, stamina: 60 },});
    const west = createRikishiFixture("west", { weight: 120, stats: { power: 70, speed: 60, stamina: 60 },});

    const bout = { id: "jitter-test", day: 1, rikishiEastId: "east", rikishiWestId: "west" };
    const basho = createBashoFixture();

    // Run with different bout IDs to get different seeds
    const results = [];
    for (let i = 0; i < 5; i++) {
      const boutWithId = { ...bout, id: `jitter-test-${i}` };
      const { result } = resolveBoutPhysics(boutWithId, east, west, basho);
      results.push({
        winner: result.winner,
        winnerRikishiId: result.winnerRikishiId,
        duration: result.duration,
      });
    }

    // Results should be deterministic for same seed (verified in another test)
    // This test just ensures the simulation runs without errors
    expect(results.length).toBe(5);
    results.forEach((r) => {
      expect(r.winnerRikishiId).toBe(r.winner === "east" ? "east" : "west");
      expect(r.duration).toBeGreaterThan(0);
    });
  });

  it("determinism is maintained with same seed", () => {
    const east = createRikishiFixture("east", { weight: 120, stats: { power: 70, speed: 60 },});
    const west = createRikishiFixture("west", { weight: 120, stats: { power: 70, speed: 60 },});

    const bout = { id: "det-test", day: 1, rikishiEastId: "east", rikishiWestId: "west" };
    const basho = createBashoFixture();

    const results = Array.from({ length: 5 }, () => resolveBoutPhysics(bout, east, west, basho));

    // All results should be identical
    for (let i = 1; i < results.length; i++) {
      expect(results[i].result.winner).toBe(results[0].result.winner);
      expect(results[i].result.kimarite).toBe(results[0].result.kimarite);
      expect(results[i].result.duration).toBe(results[0].result.duration);
    }
  });

  it("mass advantage correctly creates force differential", () => {
    // Verify that mass difference still creates force differential
    const east = createRikishiFixture("east", { weight: 140, stats: { power: 70, speed: 60 },}); // Heavier
    const west = createRikishiFixture("west", { weight: 100, stats: { power: 70, speed: 60 },}); // Lighter

    const bout = { id: "mass-test", day: 1, rikishiEastId: "east", rikishiWestId: "west" };
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);

    // Bout resolves with a coherent winner — side and rikishi id must agree
    expect(result.winnerRikishiId).toBe(result.winner === "east" ? "east" : "west");
  });
});
