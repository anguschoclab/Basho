import { describe, it, expect, beforeEach } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult, makeBoutWorld } from "@tests/helpers/boutTestHelpers";
import type { BoutResult, BashoName } from "@/engine/types/basho";
import type { H2HRecord } from "@/engine/types/records";

function getPreBoutLines(result: BoutResult) {
  return (result.pbpLines ?? []).filter((l) => l.phase === "pre_bout");
}

function makeH2H(overrides: Partial<H2HRecord> = {}): H2HRecord {
  return {
    wins: 3,
    losses: 2,
    streak: 3,
    lastMatch: null,
    ...overrides,
  } as H2HRecord;
}

const BASHO = "hatsu" as BashoName;

describe("generateBoutNarrative — true H2H streak (T20)", () => {
  beforeEach(() => {
    BardEngine.resetCache();
  });

  it("T20.1: streak >= 3 → H2H streak line with rivalry tag", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    east.h2h[west.id] = makeH2H({ streak: 5 });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-5", world);
    const streakLines = getPreBoutLines(result).filter((l) => l.tags?.includes("rivalry"));
    expect(streakLines.length).toBeGreaterThan(0);
  });

  it("T20.3: streak = 2 → no streak line (below threshold)", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    east.h2h[west.id] = makeH2H({ streak: 2 });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-2", world);
    const streakLines = getPreBoutLines(result).filter((l) => l.tags?.includes("rivalry"));
    expect(streakLines.length).toBe(0);
  });

  it("T20.4: streak = 0 → no streak line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    east.h2h[west.id] = makeH2H({ streak: 0 });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-0", world);
    const streakLines = getPreBoutLines(result).filter((l) => l.tags?.includes("rivalry"));
    expect(streakLines.length).toBe(0);
  });

  it("T20.5: h2h entry missing → no streak line, no error", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    // No h2h entry set
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    expect(() => {
      generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-none", world);
    }).not.toThrow();
    const streakLines = getPreBoutLines(result).filter((l) => l.tags?.includes("rivalry"));
    expect(streakLines.length).toBe(0);
  });

  it("T20.2: negative streak (losing streak) → streak line from opponent perspective", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    east.h2h[west.id] = makeH2H({ streak: -4 });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-neg", world);
    const streakLines = getPreBoutLines(result).filter((l) => l.tags?.includes("rivalry"));
    expect(streakLines.length).toBeGreaterThan(0);
  });

  it("T20.10: no [MISSING:] tokens in H2H streak lines", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 5,
    });
    east.h2h[west.id] = makeH2H({ streak: 6 });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-h2h-missing", world);
    for (const line of getPreBoutLines(result)) {
      expect(line.text).not.toContain("[MISSING:");
    }
  });
});
