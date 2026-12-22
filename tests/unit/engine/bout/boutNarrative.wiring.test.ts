import { describe, it, expect } from "vitest";
import { resolveBout } from "@/engine/bout/boutResolver";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { BoutContext } from "@/engine/bout/boutUtils";
import type { MatchSchedule, BoutResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { assertDefined } from "@tests/helpers/assertions";

function makeBoutContext(overrides: Partial<BoutContext> = {}): BoutContext {
  return {
    id: "bout-test-001",
    day: 1,
    rikishiEastId: "r-east",
    rikishiWestId: "r-west",
    ...overrides,
  };
}

function makeMinimalBoutResult(overrides: Partial<BoutResult> = {}): BoutResult {
  return {
    boutId: "test-bout",
    winner: "east",
    winnerRikishiId: "east",
    loserRikishiId: "west",
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "migi-yotsu",
    tachiaiWinner: "east",
    duration: 8.5,
    upset: false,
    isKinboshi: false,
    log: [
      { phase: "tachiai", data: { tick: 0 } },
      { phase: "finish", data: {} },
    ],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    ...overrides,
  };
}

function makeTestWorld(
  east: ReturnType<typeof createRikishiFixture>,
  west: ReturnType<typeof createRikishiFixture>
): WorldState {
  const basho = createBashoFixture({
    matches: [],
    standings: new Map([
      [east.id, { wins: 0, losses: 0 }],
      [west.id, { wins: 0, losses: 0 }],
    ]),
  });

  return createWorldFixture({
    rikishi: new Map([
      [east.id, east],
      [west.id, west],
    ]),
    competition: {
      basho: basho,
    },
    currentBashoName: "hatsu",
    heyas: new Map([
      [
        east.heyaId,
        createHeyaFixture(east.heyaId, {
          name: "East Heya",
          rikishiIds: [east.id],
        }),
      ],
      [
        west.heyaId,
        createHeyaFixture(west.heyaId, {
          name: "West Heya",
          rikishiIds: [west.id],
        }),
      ],
    ]),
  }) as WorldState;
}

describe("boutNarrative.wiring — narrative system is wired to the bout engine", () => {
  // -------------------------------------------------------------------------
  // Path 1: PBP generation via resolveBout
  // -------------------------------------------------------------------------

  describe("resolveBout generates narrative for healthy bouts", () => {
    it("populates pbpLines with phase and voice metadata", () => {
      const east = createRikishiFixture("r-east", { injured: false });
      const west = createRikishiFixture("r-west", { injured: false });
      const basho = createBashoFixture();
      const ctx = makeBoutContext();

      const { result } = resolveBout(ctx, east, west, basho);

      expect(assertDefined(result.pbpLines).length).toBeGreaterThan(0);
      for (const line of assertDefined(result.pbpLines)) {
        expect(typeof line.text).toBe("string");
        expect(line.text.length).toBeGreaterThan(0);
        expect(typeof line.id).toBe("string");
        expect(line.id.length).toBeGreaterThan(0);
        expect(typeof line.phase).toBe("string");
        expect(typeof line.voice).toBe("string");
      }
    });
  });

  describe("resolveBout fusensho narrative", () => {
    it("returns fusensho with a default-win pbp line (W L)", () => {
      const east = createRikishiFixture("r-east", { injured: false });
      const west = createRikishiFixture("r-west", { isKyujo: true });
      const basho = createBashoFixture();
      const ctx = makeBoutContext();

      const { result } = resolveBout(ctx, east, west, basho);

      expect(result.kimarite).toBe("fusensho");
      expect(result.duration).toBe(0);
      // The physics never ran, but the walkover is still narrated — the
      // crowd sees why no bout was fought.
      expect(assertDefined(result.pbpLines).length).toBeGreaterThan(0);
      expect(assertDefined(result.pbpLines)[0].phase).toBe("post_bout");
      expect(assertDefined(result.pbpLines)[0].text).toContain("r-east");
    });
  });

  // -------------------------------------------------------------------------
  // Path 2: Event-bus emission via applyBoutResult
  // -------------------------------------------------------------------------

  describe("applyBoutResult emits BOUT_RESOLVED events", () => {
    it("queues a BOUT_RESOLVED event in the returned StateImpact", () => {
      const east = createRikishiFixture("east", { injured: false, rank: "maegashira" });
      const west = createRikishiFixture("west", { injured: false, rank: "maegashira" });
      const world = makeTestWorld(east, west);
      const match: MatchSchedule = {
        boutId: "test-bout",
        day: 1,
        eastRikishiId: "east",
        westRikishiId: "west",
      };
      const result = makeMinimalBoutResult();

      const impact = applyBoutResult(world, match, result);

      const boutEvents = assertDefined(impact.events).filter((e) => e.type === "BOUT_RESOLVED");
      expect(boutEvents.length).toBe(1);
      expect(boutEvents[0].category).toBe("match");
      expect(boutEvents[0].rikishiId).toBe("east");
    });

    it("events queued by applyBoutResult reach world.narrative.events.log after applyImpact", () => {
      const east = createRikishiFixture("east", { injured: false, rank: "maegashira" });
      const west = createRikishiFixture("west", { injured: false, rank: "maegashira" });
      const world = makeTestWorld(east, west);
      const match: MatchSchedule = {
        boutId: "test-bout",
        day: 1,
        eastRikishiId: "east",
        westRikishiId: "west",
      };
      const result = makeMinimalBoutResult();

      const impact = applyBoutResult(world, match, result);
      const updatedWorld = resolveImpacts(world, [impact]);

      const log = updatedWorld.narrative.events.log;
      const boutEvents = log.filter((e) => e.type === "BOUT_RESOLVED");
      expect(boutEvents.length).toBe(1);
      expect(boutEvents[0].category).toBe("match"); // category set by applyBoutResult builder.logEvent
    });
  });

  describe("applyBoutResult emits MENTOR_MENTEE_BOUT when applicable", () => {
    it("queues a MENTOR_MENTEE_BOUT event when mentor faces apprentice", () => {
      const mentor = createRikishiFixture("mentor", {
        injured: false,
        rank: "maegashira",
        menteeIds: ["apprentice"],
      });
      const apprentice = createRikishiFixture("apprentice", {
        injured: false,
        rank: "maegashira",
        mentorId: "mentor",
      });
      const world = makeTestWorld(mentor, apprentice);
      const match: MatchSchedule = {
        boutId: "test-bout-mentor",
        day: 1,
        eastRikishiId: "mentor",
        westRikishiId: "apprentice",
      };
      const result = makeMinimalBoutResult({
        boutId: "test-bout-mentor",
        winnerRikishiId: "mentor",
        loserRikishiId: "apprentice",
      });

      const impact = applyBoutResult(world, match, result);

      const mentorEvents = assertDefined(impact.events).filter((e) => e.type === "MENTOR_MENTEE_BOUT");
      expect(mentorEvents.length).toBe(1);
      expect(mentorEvents[0].category).toBe("training");
      expect(mentorEvents[0].rikishiId).toBe("apprentice");
    });
  });
});
