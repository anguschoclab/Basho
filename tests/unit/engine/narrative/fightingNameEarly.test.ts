import { describe, it, expect } from "vitest";
import {
  maybeAssignEarlyShikona,
  getEarlyShikonaMotivationBoost,
} from "@/engine/generation/FightingNameEarly";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";

function mockRng(seed: string): SeededRNG {
  return new SeededRNG(seed);
}

describe("Fighting Name Early System (B11)", () => {
  it("maybeAssignEarlyShikona sets flag for lower-division rikishi with some probability", () => {
    const r = createRikishiFixture("fn-1", {
      division: "makushita",
      shikona: "TestRikishi",
    });
    const rng = mockRng("test-early-shikona-1");

    // Run multiple times to check it can set the flag
    let wasSet = false;
    for (let i = 0; i < 100; i++) {
      const result = maybeAssignEarlyShikona(r, rng);
      if (result.shikonaConferredEarly === true) {
        wasSet = true;
        break;
      }
    }
    expect(wasSet).toBe(true);
  });

  it("maybeAssignEarlyShikona does not set flag for sekitori (juryo+)", () => {
    const r = createRikishiFixture("fn-2", {
      division: "juryo",
      shikona: "TestRikishi",
    });
    const rng = mockRng("test-early-shikona-2");

    for (let i = 0; i < 100; i++) {
      const result = maybeAssignEarlyShikona(r, rng);
      expect(result.shikonaConferredEarly).not.toBe(true);
    }
  });

  it("maybeAssignEarlyShikona does not set flag for makuuchi", () => {
    const r = createRikishiFixture("fn-3", {
      division: "makuuchi",
      shikona: "TestRikishi",
    });
    const rng = mockRng("test-early-shikona-3");

    const result = maybeAssignEarlyShikona(r, rng);
    expect(result.shikonaConferredEarly).not.toBe(true);
  });

  it("maybeAssignEarlyShikona does not override existing flag", () => {
    const r = createRikishiFixture("fn-4", {
      division: "makushita",
      shikonaConferredEarly: true,
    });
    const rng = mockRng("test-early-shikona-4");

    const result = maybeAssignEarlyShikona(r, rng);
    expect(result.shikonaConferredEarly).toBe(true);
  });

  it("getEarlyShikonaMotivationBoost returns positive boost for lower divisions with flag", () => {
    const r = createRikishiFixture("fn-5", {
      division: "makushita",
      shikonaConferredEarly: true,
    });

    const boost = getEarlyShikonaMotivationBoost(r);
    expect(boost).toBeGreaterThan(0);
  });

  it("getEarlyShikonaMotivationBoost returns 0 for sekitori with flag", () => {
    const r = createRikishiFixture("fn-6", {
      division: "juryo",
      shikonaConferredEarly: true,
    });

    const boost = getEarlyShikonaMotivationBoost(r);
    expect(boost).toBe(0);
  });

  it("getEarlyShikonaMotivationBoost returns 0 without flag", () => {
    const r = createRikishiFixture("fn-7", {
      division: "makushita",
    });

    const boost = getEarlyShikonaMotivationBoost(r);
    expect(boost).toBe(0);
  });
});
