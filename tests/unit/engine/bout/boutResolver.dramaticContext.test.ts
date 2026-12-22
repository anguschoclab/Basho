import { describe, it, expect } from "vitest";
import { resolveBout } from "@/engine/bout/boutResolver";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { BoutContext } from "@/engine/bout/boutUtils";
import type { DramaContext } from "@/engine/matchmaking/DramaMatchmaker";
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

describe("boutResolver copies dramaticContext onto BoutResult", () => {
  it("copies dramaticContext from match schedule to result", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const dramaContext: DramaContext = {
      label: "make_or_break",
      score: 50,
    } as DramaContext;
    const basho = createBashoFixture({
      matches: [
        {
          boutId: "bout-test-001",
          day: 1,
          eastRikishiId: "r-east",
          westRikishiId: "r-west",
          dramaticContext: dramaContext,
        },
      ],
    });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.dramaticContext?.label).toBe("make_or_break");
    expect(result.dramaticContext?.score).toBe(50);
  });

  it("generates drama line in pbpLines when dramaticContext is set", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const dramaContext: DramaContext = {
      label: "make_or_break",
      score: 50,
    } as DramaContext;
    const basho = createBashoFixture({
      matches: [
        {
          boutId: "bout-test-001",
          day: 1,
          eastRikishiId: "r-east",
          westRikishiId: "r-west",
          dramaticContext: dramaContext,
        },
      ],
    });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    const dramaLine = result.pbpLines?.find((l) => l.tags?.includes("drama"));
    expect(assertDefined(dramaLine).phase).toBe("opening");
  });

  it("copies crossDivisionCallupId and eighthBoutForRikishiId from match schedule to result", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture({
      matches: [
        {
          boutId: "bout-test-001",
          day: 1,
          eastRikishiId: "r-east",
          westRikishiId: "r-west",
          crossDivisionCallupId: "r-east",
          eighthBoutForRikishiId: "r-west",
        },
      ],
    });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.crossDivisionCallupId).toBe("r-east");
    expect(result.eighthBoutForRikishiId).toBe("r-west");
  });

  it("does not generate drama line when no dramaticContext is set", () => {
    const east = createRikishiFixture("r-east", { injured: false });
    const west = createRikishiFixture("r-west", { injured: false });
    const basho = createBashoFixture({
      matches: [
        {
          boutId: "bout-test-001",
          day: 1,
          eastRikishiId: "r-east",
          westRikishiId: "r-west",
        },
      ],
    });
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    // The dramaticContext-driven line is the opening-phase "drama" entry;
    // replay-phase highlights also carry the tag independently.
    const dramaLine = result.pbpLines?.find(
      (l) => l.phase === "opening" && l.tags?.includes("drama")
    );
    expect(dramaLine).toBeUndefined();
  });
});
