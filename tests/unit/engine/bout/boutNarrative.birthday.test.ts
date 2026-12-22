import { describe, it, expect, beforeEach } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { BoutResult, BashoName } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { getBashoInfo } from "@/engine/calendar/calendar";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

function makeBoutResult(overrides: Partial<BoutResult> = {}): BoutResult {
  return {
    boutId: "test-bout-birthday",
    winner: "east",
    winnerRikishiId: "r-east",
    loserRikishiId: "r-west",
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "migi-yotsu",
    tachiaiWinner: "east",
    duration: 8.5,
    upset: false,
    isKinboshi: false,
    log: [
      { phase: "tachiai", data: { tick: 0, tachiaiWinner: "east", margin: 10 } },
      { phase: "finish", data: {} },
    ],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    ...overrides,
  };
}

function makeWorld(east: Rikishi, west: Rikishi): WorldState {
  return createWorldFixture({
    rikishi: new Map([
      [east.id, east],
      [west.id, west],
    ]),
  }) as WorldState;
}

function getPreBoutLines(result: BoutResult) {
  return (result.pbpLines ?? []).filter((l) => l.phase === "pre_bout");
}

// hatsu basho month = 1 (January)
const BASHO = "hatsu" as BashoName;

/**
 * Day-of-month for a basho day: the basho starts on the 2nd Sunday of its
 * month, so basho day N is the (startDay + N − 1)th. Birthday logic keys on
 * the honest calendar date, not the raw basho day number.
 */
function dayOfMonthFor(bashoDay: number): number {
  // Mock worlds sit at DEFAULT_START_YEAR, so the 2nd-Sunday startDay is fixed.
  return getBashoInfo(BASHO, DEFAULT_START_YEAR).startDay + bashoDay - 1;
}

describe("generateBoutNarrative — birthday narrative (T19)", () => {
  beforeEach(() => {
    BardEngine.resetCache();
  });

  it("T19.1: birthMonth matches basho month → birthday line with tag", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 1,
      birthDay: dayOfMonthFor(10),
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 10, "seed-birthday-1", world);
    const birthdayLines = getPreBoutLines(result).filter((l) => l.tags?.includes("birthday"));
    expect(birthdayLines.length).toBeGreaterThan(0);
  });

  it("T19.3: birthMonth doesn't match → no birthday line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 6,
      birthDay: 10,
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 10, "seed-birthday-no", world);
    const birthdayLines = getPreBoutLines(result).filter((l) => l.tags?.includes("birthday"));
    expect(birthdayLines.length).toBe(0);
  });

  it("T19.4: birthMonth/birthDay undefined → no birthday line, no error", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    // Simulate a pre-migration rikishi missing birth fields.
    delete malformedInput<Rikishi>(east, "pre-migration rikishi missing birthMonth").birthMonth;
    delete malformedInput<Rikishi>(east, "pre-migration rikishi missing birthDay").birthDay;
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    expect(() => {
      generateBoutNarrative(result, east, west, BASHO, 10, "seed-birthday-undef", world);
    }).not.toThrow();
    const birthdayLines = getPreBoutLines(result).filter((l) => l.tags?.includes("birthday"));
    expect(birthdayLines.length).toBe(0);
  });

  it("T19.7: no [MISSING:] tokens in birthday lines", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 1,
      birthDay: 10,
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 10, "seed-birthday-missing", world);
    for (const line of getPreBoutLines(result)) {
      expect(line.text).not.toContain("[MISSING:");
    }
  });

  it("T19.8: birthday tomorrow → 'last bout as a N-year-old' eve line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 1,
      birthDay: dayOfMonthFor(9) + 1,
      birthYear: DEFAULT_START_YEAR - 42,
      age: 41,
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 4,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 9, "seed-birthday-eve", world);
    const text = getPreBoutLines(result)
      .filter((l) => l.tags?.includes("birthday"))
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/last bout as a|final bout as a|41-year-old|turns/);
  });

  it("T19.9: birthday today → exact-birthday line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 1,
      birthDay: dayOfMonthFor(10),
      birthYear: DEFAULT_START_YEAR - 32,
      age: 32,
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 4,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 10, "seed-birthday-exact", world);
    const text = getPreBoutLines(result)
      .filter((l) => l.tags?.includes("birthday"))
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/birthday|turns/);
  });

  it("T19.10: winner whose birthday just passed → belated-birthday post-bout line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      birthMonth: 1,
      birthDay: dayOfMonthFor(10) - 1,
      birthYear: DEFAULT_START_YEAR - 32,
      age: 32,
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 4,
    });
    const world = makeWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 10, "seed-belated-bday", world);
    const text = (result.pbpLines ?? [])
      .filter((l) => l.phase === "post_bout")
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/belated|birthday/);
  });
});
