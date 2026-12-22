import { describe, it, expect } from "vitest";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("1.75D spatial engine", () => {
  it("is deterministic (non-divergence)", () => {
    const bout = { id: "det-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1", { weight: 120, stats: { power: 70, speed: 60 },});
    const west = createRikishiFixture("r2", { weight: 130, stats: { power: 65, speed: 55 },});
    const basho = createBashoFixture();

    const results = Array.from({ length: 10 }, () => resolveBoutPhysics(bout, east, west, basho));
    const first = results[0];
    for (let i = 1; i < results.length; i++) {
      expect(results[i].result.winner).toBe(first.result.winner);
      expect(results[i].result.kimarite).toBe(first.result.kimarite);
      expect(results[i].result.duration).toBe(first.result.duration);
    }
  });

  it("returns result with momentum and archetype fields", () => {
    const bout = { id: "snap-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1", { weight: 120, stats: { power: 70, speed: 60 },});
    const west = createRikishiFixture("r2", { weight: 130, stats: { power: 65, speed: 55 },});
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);
    expect(typeof result.momentumScore).toBe("number");
    expect(result.inBoutInjury).toBeNull();
    expect(typeof result.archetypeMatchup).toBe("object");
    expect(typeof result.isTimeout).toBe("boolean");
  });

  it("boutLog contains engagement entries with spatial data", () => {
    const bout = { id: "log-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1", { weight: 120, stats: { power: 70, speed: 60 },});
    const west = createRikishiFixture("r2", { weight: 130, stats: { power: 65, speed: 55 },});
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);
    const engagementLogs = result.log.filter((e) => e.phase === "engagement");
    expect(engagementLogs.length).toBeGreaterThanOrEqual(1);
    for (const log of engagementLogs) {
      expect(typeof (log.data as Record<string, unknown>).tick).toBe("number");
    }
  });

  it("resolves without NaN or infinite loops for extreme stats", () => {
    const bout = { id: "extreme-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1", { weight: 200, stats: { power: 99, speed: 99, balance: 1 },});
    const west = createRikishiFixture("r2", { weight: 200, stats: { power: 99, speed: 99, balance: 1 },});
    const basho = createBashoFixture();

    const { result } = resolveBoutPhysics(bout, east, west, basho);
    expect(result.winner).toBeTruthy();
    expect(result.duration).toBeGreaterThan(0);
    expect(result.duration).toBeLessThanOrEqual(240);
  });
});

describe("1.75D determinism — seeded RNG", () => {
  it("identical seed produces identical result", () => {
    const bout = { id: "seed-001", day: 1, rikishiEastId: "r1", rikishiWestId: "r2" };
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const basho = createBashoFixture();

    const a = resolveBoutPhysics(bout, east, west, basho);
    const b = resolveBoutPhysics(bout, east, west, basho);

    expect(a.result.winner).toBe(b.result.winner);
    expect(a.result.duration).toBe(b.result.duration);
    expect(a.result.kimarite).toBe(b.result.kimarite);
    expect(a.result.momentumScore).toBe(b.result.momentumScore);
  });
});
