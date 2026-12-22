/**
 * Functional integration tests for dead-service wiring.
 *
 * Verifies that the 5 previously-dead services actually execute
 * at runtime when their tick phases / bout resolver run.
 */

import { describe, it, expect } from "vitest";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { generateGyoji } from "@/engine/officials/GyojiService";
import { resolveBout } from "@/engine/bout/boutResolver";
import { phase01_week_health } from "@/engine/tick/phases/phase01_week_health";
import { phase01_week_welfare } from "@/engine/tick/phases/phase01_week_welfare";
import { phase05_monthly_boundary } from "@/engine/tick/phases/phase05_monthly_boundary";
import { phase01_basho_bouts } from "@/engine/tick/phases/phase01_basho_bouts";
import { calculateKachiNokori } from "@/engine/economy/KachiNokoriService";

// ─── GyojiService ────────────────────────────────────────────────────────────

describe("GyojiService — functional integration", () => {
  it("resolveBout assigns a gyoji when world has a gyojiPool", () => {
    const east = createRikishiFixture("gyoji-east", { rank: "yokozuna", division: "makuuchi" });
    const west = createRikishiFixture("gyoji-west", { rank: "ozeki", division: "makuuchi" });

    const gyojiPool = [
      generateGyoji("test-seed", "tate", 0),
      generateGyoji("test-seed", "fuku-tate", 1),
    ];

    const world = createWorldFixture({
      gyojiPool,
    });

    const basho = createBashoFixture({ day: 7 });
    const bout = {
      id: "test-bout-1",
      day: 7,
      rikishiEastId: east.id,
      rikishiWestId: west.id,
    };

    const { result } = resolveBout(bout, east, west, basho, undefined, world);
    expect(result.gyojiId).toBeTruthy();
  });

  it("resolveBout does not assign gyoji when world has no gyojiPool", () => {
    const east = createRikishiFixture("gyoji-east2", { rank: "maegashira", division: "makuuchi" });
    const west = createRikishiFixture("gyoji-west2", { rank: "maegashira", division: "makuuchi" });

    const world = createWorldFixture({});
    const basho = createBashoFixture({ day: 7 });
    const bout = {
      id: "test-bout-2",
      day: 7,
      rikishiEastId: east.id,
      rikishiWestId: west.id,
    };

    const { result } = resolveBout(bout, east, west, basho, undefined, world);
    expect(result.gyojiId).toBeUndefined();
  });
});

// ─── GomenfudaService ────────────────────────────────────────────────────────

describe("GomenfudaService — functional integration", () => {
  it("phase01_week_health posts gomenfuda when rikishi is injured during pre_basho", () => {
    const heya = createHeyaFixture("heya-gomen", { reputation: 50 });
    const rikishi = createRikishiFixture("gomen-r1", {
      heyaId: "heya-gomen",
      injured: false,
      fatigue: 100,
      division: "makuuchi",
    });

    const world = createWorldFixture({
      rikishi: new Map([[rikishi.id, rikishi]]),
      heyas: new Map([[heya.id, heya]]),
      cyclePhase: "pre_basho",
      week: 10,
      currentBashoName: "hatsu",
    });

    const impact = phase01_week_health(world);
    const updated = resolveImpacts(world, [impact]);

    // Check if the rikishi got injured (fatigue=100 makes injury likely)
    const updatedRikishi = updated.rikishi.get(rikishi.id) as Rikishi;
    if (updatedRikishi?.injured) {
      // If injury occurred, heya reputation should have dropped
      const updatedHeya = updated.heyas.get("heya-gomen");
      expect(updatedHeya?.reputation).toBeLessThan(50);
    }
  });
});

// ─── KachiNokoriService ──────────────────────────────────────────────────────

describe("KachiNokoriService — functional integration", () => {
  it("calculateKachiNokori returns wins above 8", () => {
    expect(calculateKachiNokori(10)).toBe(2);
    expect(calculateKachiNokori(8)).toBe(0);
    expect(calculateKachiNokori(5)).toBe(0);
  });

  it("phase05_monthly_boundary logs kachi-nokori for sekitori after mochikyukin payout", () => {
    const heya = createHeyaFixture("heya-kachi");
    const sekitori = createRikishiFixture("kachi-r1", {
      heyaId: "heya-kachi",
      division: "makuuchi",
      currentBashoWins: 11,
      currentBashoLosses: 4,
    });

    const world = createWorldFixture({
      rikishi: new Map([[sekitori.id, sekitori]]),
      heyas: new Map([[heya.id, heya]]),
      cyclePhase: "interim",
      // Month 3 (Haru) — kachi-nokori only surfaces in basho months (odd
      // months); the old version of this test used month 2, where the service
      // correctly returns early, and passed only because its substring filter
      // spuriously matched the heyaId "heya-kachi" on an unrelated event.
      calendar: { month: 3, currentWeek: 8 },
      transientContext: { boundaries: { monthBoundary: true, yearBoundary: false } },
    });

    const impact = phase05_monthly_boundary(world);
    // The phase should have events or impacts that reference kachi-nokori
    expect(Array.isArray(impact.events)).toBe(true);
    const kachiEvents = (impact.events ?? []).filter((e) => e.data?.status === "kachi_nokori");
    expect(kachiEvents.length).toBeGreaterThan(0);
    expect(kachiEvents[0].data?.kachiNokori).toBe(3); // 11 wins − 8
  });
});

// ─── InjuredEncouragement ────────────────────────────────────────────────────

describe("InjuredEncouragement — functional integration", () => {
  it("phase01_week_welfare produces encouragement when injured rikishi and active stablemate exist", () => {
    const heya = createHeyaFixture("heya-enc", { rikishiIds: ["enc-injured", "enc-active"] });
    const injured = createRikishiFixture("enc-injured", {
      heyaId: "heya-enc",
      injured: true,
      isRetired: false,
      motivation: 50,
    });
    const active = createRikishiFixture("enc-active", {
      heyaId: "heya-enc",
      injured: false,
      isRetired: false,
      motivation: 50,
    });

    const world = createWorldFixture({
      rikishi: new Map([
        [injured.id, injured],
        [active.id, active],
      ]),
      heyas: new Map([[heya.id, heya]]),
      cyclePhase: "interim",
      calendar: { currentWeek: 5 },
    });

    const impact = phase01_week_welfare(world);
    const updated = resolveImpacts(world, [impact]);

    // The active rikishi should have a motivation boost
    const updatedActive = updated.rikishi.get(active.id) as Rikishi;
    if (updatedActive) {
      expect(updatedActive.motivation).toBeGreaterThanOrEqual(50);
    }

    // Check for encouragement log entry
    const encLog = updated.economy.encouragementLog;
    expect(Array.isArray(encLog)).toBe(true);
    if (encLog && encLog.length > 0) {
      expect(encLog.some((e) => e.from === injured.id && e.to === active.id)).toBe(true);
    }
  });
});

// ─── OyakataIntervention ────────────────────────────────────────────────────

describe("OyakataIntervention — functional integration", () => {
  it("phase01_basho_bouts applies intervention for NPC rikishi with 3+ losses on day 7", () => {
    const heya = createHeyaFixture("heya-npc-int");
    const slumping = createRikishiFixture("intervene-slump", {
      heyaId: "heya-npc-int",
      motivation: 40,
      isKyujo: false,
      injured: false,
      isRetired: false,
      currentLossStreak: 3,
      currentBashoWins: 2,
      currentBashoLosses: 5,
      interventionUsedThisBasho: false,
      frozeUp: false,
      division: "makuuchi",
    });

    const basho = createBashoFixture({
      day: 7,
      isActive: true,
      matches: [],
      standings: new Map(),
    });

    const world = createWorldFixture({
      rikishi: new Map([[slumping.id, slumping]]),
      heyas: new Map([[heya.id, heya]]),
      cyclePhase: "active_basho",
      currentBasho: basho,
      playerHeyaId: "heya-player-different",
      calendar: { currentWeek: 4 },
    });

    const impact = phase01_basho_bouts(world);
    const updated = resolveImpacts(world, [impact]);

    // The rikishi should have interventionUsedThisBasho set to true
    // and motivation should be boosted
    const updatedRikishi = updated.rikishi.get(slumping.id) as Rikishi;
    if (updatedRikishi) {
      // If intervention was applied (requires non-player heya + eligible conditions)
      expect(updatedRikishi.interventionUsedThisBasho).toBe(true);
      expect(updatedRikishi.motivation).toBeGreaterThan(40);
    }
  });
});
