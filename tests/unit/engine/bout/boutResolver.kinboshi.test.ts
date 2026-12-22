import { describe, it, expect } from "vitest";
import { resolveBout } from "@/engine/bout/boutResolver";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { BoutContext } from "@/engine/bout/boutUtils";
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

describe("detectKinboshi ordering and awardFact assignment", () => {
  it("sets result.awardFact = 'kinboshi' and generates award line in pbpLines", () => {
    const east = createRikishiFixture("r-east", { rank: "maegashira", injured: false });
    east.stats = { ...east.stats, power: 90, speed: 90, technique: 90, balance: 90, stamina: 90 };
    const west = createRikishiFixture("r-west", { rank: "yokozuna", injured: false });
    west.stats = { ...west.stats, power: 20, speed: 20, technique: 20, balance: 20, stamina: 20 };
    const basho = createBashoFixture({ year: 2025 }); // fixed seed for deterministic award outcome
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.awardFact).toBe("kinboshi");

    const awardLine = result.pbpLines?.find(
      (l) => l.phase === "award" && l.tags?.includes("kinboshi")
    );
    expect(assertDefined(awardLine).text.length).toBeGreaterThan(0);
  });

  it("sets result.awardFact = 'ginboshi' and generates award line in pbpLines", () => {
    const east = createRikishiFixture("r-east", { rank: "maegashira", injured: false });
    east.stats = { ...east.stats, power: 90, speed: 90, technique: 90, balance: 90, stamina: 90 };
    const west = createRikishiFixture("r-west", { rank: "ozeki", injured: false });
    west.stats = { ...west.stats, power: 20, speed: 20, technique: 20, balance: 20, stamina: 20 };
    const basho = createBashoFixture({ year: 2025 }); // fixed seed for deterministic award outcome
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.awardFact).toBe("ginboshi");

    const awardLine = result.pbpLines?.find(
      (l) => l.phase === "award" && l.tags?.includes("ginboshi")
    );
    expect(assertDefined(awardLine).text.length).toBeGreaterThan(0);
  });

  it("does not set awardFact for non-kinboshi/ginboshi bouts", () => {
    const east = createRikishiFixture("r-east", { rank: "maegashira", injured: false });
    const west = createRikishiFixture("r-west", { rank: "maegashira", injured: false });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.awardFact).toBeUndefined();
  });

  it("does not set awardFact for fusensho wins", () => {
    const east = createRikishiFixture("r-east", { rank: "maegashira", injured: false });
    const west = createRikishiFixture("r-west", { rank: "yokozuna", isKyujo: true });
    const basho = createBashoFixture();
    const ctx = makeBoutContext();

    const { result } = resolveBout(ctx, east, west, basho);

    expect(result.kimarite).toBe("fusensho");
    expect(result.awardFact).not.toBe("kinboshi");
  });
});
