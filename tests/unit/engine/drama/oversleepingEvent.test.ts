import { describe, it, expect, beforeAll } from "vitest";
import { processDramaTick, checkBashoDayDrama } from "@/engine/bard/dramaGenerator";
import { createRikishiFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { OVERSLEEP_CHANCE } from "@/constants/engine/generation";

describe("Oversleeping Event (B1)", () => {
  let world: WorldState;

  beforeAll(() => {
    // Build a world with an active basho on day 5
    const r = createRikishiFixture("sleepy-1", {
      shikona: "Sleepy Riki",
      heyaId: "heya-1",
      motivation: 60,
      isKyujo: false,
      injured: false,
      isRetired: false,
    });

    world = createWorldFixture({
      rikishi: new Map([["sleepy-1", r]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 5,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });
  });

  it("checkBashoDayDrama returns a StateImpact (not null)", () => {
    const impact = checkBashoDayDrama(world);
    expect(typeof impact).toBe("object");
    expect(typeof impact.metadata).toBe("object");
  });

  it("does not trigger outside active_basho phase", () => {
    const offSeason = { ...world, cyclePhase: "interim" as const };
    const impact = checkBashoDayDrama(offSeason);
    // No rikishi updates should be present
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("does not trigger for injured rikishi", () => {
    const injuredR = createRikishiFixture("injured-1", {
      shikona: "Broken",
      heyaId: "heya-1",
      motivation: 50,
      isKyujo: false,
      injured: true,
      isRetired: false,
    });
    const w = createWorldFixture({
      rikishi: new Map([["injured-1", injuredR]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 5,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });
    const impact = checkBashoDayDrama(w);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("does not trigger for retired rikishi", () => {
    const retiredR = createRikishiFixture("retired-1", {
      shikona: "Gone",
      heyaId: "heya-1",
      motivation: 50,
      isKyujo: false,
      injured: false,
      isRetired: true,
    });
    const w = createWorldFixture({
      rikishi: new Map([["retired-1", retiredR]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 5,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });
    const impact = checkBashoDayDrama(w);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("does not trigger for rikishi already in kyujo", () => {
    const kyujoR = createRikishiFixture("kyujo-1", {
      shikona: "Withdrawn",
      heyaId: "heya-1",
      motivation: 50,
      isKyujo: true,
      injured: false,
      isRetired: false,
    });
    const w = createWorldFixture({
      rikishi: new Map([["kyujo-1", kyujoR]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 5,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });
    const impact = checkBashoDayDrama(w);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("logs GOVERNANCE_RULING event with incident: oversleeping when triggered", () => {
    const rikishi = createRikishiFixture("sleepy-trigger", {
      shikona: "Sleepy Trigger",
      heyaId: "heya-1",
      motivation: 60,
      isKyujo: false,
      injured: false,
      isRetired: false,
    });
    const w = createWorldFixture({
      seed: "oversleep-hit-325",
      rikishi: new Map([[rikishi.id, rikishi]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 7,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });

    const impact = checkBashoDayDrama(w);
    const oversleepEvent = impact.events?.find(
      (e) => e.type === "GOVERNANCE_RULING" && e.data?.incident === "oversleeping"
    );

    expect(oversleepEvent?.data.rikishiId).toBe(rikishi.id);
    expect(oversleepEvent?.data.bashoName).toBe("hatsu");
    expect(oversleepEvent?.data.day).toBe(7);
  });

  it("OVERSLEEP_CHANCE constant is 0.005", () => {
    expect(OVERSLEEP_CHANCE).toBe(0.005);
  });

  it("processDramaTick includes basho day drama during active_basho", () => {
    const impact = processDramaTick(world);
    expect(typeof impact).toBe("object");
    expect(typeof impact.metadata).toBe("object");
  });

  it("resolved impact sets oversleptBasho and isKyujo on target", () => {
    const rikishi = createRikishiFixture("force-sleepy", {
      shikona: "Forced Sleepy",
      heyaId: "heya-1",
      motivation: 60,
      isKyujo: false,
      injured: false,
      isRetired: false,
    });
    const w = createWorldFixture({
      seed: "oversleep-hit-325",
      rikishi: new Map([[rikishi.id, rikishi]]),
      cyclePhase: "active_basho",
      currentBasho: createBashoFixture({
        year: 2025,
        bashoNumber: 1,
        bashoName: "hatsu",
        day: 7,
        matches: [],
        standings: new Map(),
        isActive: true,
      }),
    });

    const impact = checkBashoDayDrama(w);
    const resolved = resolveImpacts(w, [impact]);
    const updated = resolved.rikishi.get(rikishi.id);

    expect(updated?.oversleptBasho).toEqual({ bashoName: "hatsu", day: 7, year: 2025 });
    expect(updated?.isKyujo).toBe(true);
    expect(updated?.kyujoReason).toBe("personal");
    expect(updated?.motivation).toBeLessThanOrEqual(60);
  });
});
