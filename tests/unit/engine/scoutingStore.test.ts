import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getOrCreateScouted, tickWeekScouting } from "@/engine/recruitment/scoutingStore";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { logger } from "@/engine/utils/Logger";

describe("scoutingStore - Logger integration", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("warns via Logger when scouting non-existent rikishi", () => {
    const world = makeMockWorld();

    getOrCreateScouted(world, "nonexistent-id");

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Scouting requested for non-existent rikishi"),
      "ScoutingStore",
      undefined
    );
  });

  it("does not warn when rikishi exists", () => {
    const world = makeMockWorld();
    // Add a rikishi to the world so it exists
    world.rikishi.set(
      "existing-id",
      mockRikishi("existing-id", {
        shikona: "Test Wrestler",
        heyaId: "heya-1",
        rank: "maegashira",
        rankNumber: 5,
        division: "makuuchi",
        side: "east",
      })
    );

    const scouted = getOrCreateScouted(world, "existing-id");

    // Return evidence: the existing rikishi resolved — the no-warn path is
    // the found path, not an early-return void.
    expect(scouted).toBeDefined();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});

describe("scoutingStore - tickWeekScouting", () => {
  it("applies decay to scouting levels correctly", () => {
    const world = makeMockWorld();
    world.week = 10;
    world.recruitment.playerKnowledge = {
      scouting: {
        "rikishi-1": {
          rikishiId: "rikishi-1",
          publicInfo: {
            id: "rikishi-1",
            shikona: "Test Wrestler",
            rank: "maegashira",
            height: 180,
            weight: 140,
          },
          isOwned: false,
          timesObserved: 1,
          lastObservedWeek: 5,
          scoutingInvestment: "none",
          scoutingLevel: 80,
          attributes: {
            power: 0,
            speed: 0,
            balance: 0,
            technique: 0,
            aggression: 0,
            experience: 0,
          },
        },
        "owned-rikishi": {
          rikishiId: "owned-rikishi",
          publicInfo: {
            id: "owned-rikishi",
            shikona: "Owned Wrestler",
            rank: "maegashira",
            height: 180,
            weight: 140,
          },
          isOwned: true,
          timesObserved: 1,
          lastObservedWeek: 5,
          scoutingInvestment: "none",
          scoutingLevel: 100,
          attributes: {
            power: 0,
            speed: 0,
            balance: 0,
            technique: 0,
            aggression: 0,
            experience: 0,
          },
        },
      },
    };

    const impact = tickWeekScouting(world);

    // Decay is 0.02 * weeksSince * 100 = 2 * (10 - 5) = 10
    expect(impact.recruitmentUpdates?.playerKnowledge?.scouting?.["rikishi-1"]?.scoutingLevel).toBe(
      70
    );
    // Owned rikishi don't decay
    expect(
      impact.recruitmentUpdates?.playerKnowledge?.scouting?.["owned-rikishi"]?.scoutingLevel
    ).toBe(100);
  });
});
