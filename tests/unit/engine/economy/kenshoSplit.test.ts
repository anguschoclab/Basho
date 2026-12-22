import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { onBoutResolvedEconomics } from "@/engine/economy/economics";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { KENSHO_SPLIT, KENSHO_AMOUNT_PER_ENVELOPE } from "@/constants/engine/economic";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, mockBoutResult } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { BoutResult, MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";

function makeBoutContext(winner: Rikishi, loser: Rikishi, kenshoEnvelopes: number) {
  const match: MatchSchedule = {
    boutId: "bout-kensho",
    eastRikishiId: winner.id,
    westRikishiId: loser.id,
    day: 1,
  };
  const result: BoutResult = mockBoutResult({
    winner: "east",
    winnerRikishiId: winner.id,
    loserRikishiId: loser.id,
    kenshoEnvelopes,
  });
  return {
    match,
    result,
    east: winner,
    west: loser,
  };
}

// Helper to call onBoutResolvedEconomics with a bout context
function resolveKensho(
  world: WorldState,
  winner: Rikishi,
  loser: Rikishi,
  kenshoEnvelopes: number
) {
  return onBoutResolvedEconomics(world, makeBoutContext(winner, loser, kenshoEnvelopes));
}

describe("Kensho split — real JSA model (post-May-2025)", () => {
  it("winner gets ¥10K cash per envelope", () => {
    const winner = createRikishiFixture("w1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-1",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-2",
    });
    const heya = createHeyaFixture("heya-1", { funds: 10_000_000, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 1);
    const resolved = resolveImpacts(world, [impact]);
    const updatedWinner = resolved.rikishi.get("w1");
    expect(updatedWinner?.economics?.cash).toBe(KENSHO_SPLIT.cash);
    expect(updatedWinner?.economics?.cash).toBe(10_000);
  });

  it("winner gets ¥50K retirement account per envelope", () => {
    const winner = createRikishiFixture("w1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-1",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-2",
    });
    const heya = createHeyaFixture("heya-1", { funds: 10_000_000, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 1);
    const resolved = resolveImpacts(world, [impact]);
    const updatedWinner = resolved.rikishi.get("w1");
    expect(updatedWinner?.economics?.retirementFund).toBe(KENSHO_SPLIT.retirement);
    expect(updatedWinner?.economics?.retirementFund).toBe(50_000);
  });

  it("heya gets ¥0 from kensho", () => {
    const winner = createRikishiFixture("w1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-1",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-2",
    });
    const initialFunds = 10_000_000;
    const heya = createHeyaFixture("heya-1", { funds: initialFunds, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 3);
    const resolved = resolveImpacts(world, [impact]);
    const updatedHeya = resolved.heyas.get("heya-1");
    expect(updatedHeya?.funds).toBe(initialFunds);
  });

  it("the envelope total is derived from the complete cash/retirement/JSA split", () => {
    const source = readFileSync("src/constants/engine/economic.ts", "utf8");
    expect(source).toMatch(
      /KENSHO_AMOUNT_PER_ENVELOPE\s*=\s*KENSHO_SPLIT\.cash\s*\+\s*KENSHO_SPLIT\.retirement\s*\+\s*KENSHO_SPLIT\.jsaFee/
    );
  });

  it("JSA fee is ¥10K per envelope (not credited to anyone)", () => {
    expect(KENSHO_SPLIT.jsaFee).toBe(10_000);
    expect(KENSHO_SPLIT.cash + KENSHO_SPLIT.retirement + KENSHO_SPLIT.jsaFee).toBe(
      KENSHO_AMOUNT_PER_ENVELOPE
    );
  });

  it("2 envelopes → ¥20K cash + ¥100K retirement + ¥20K JSA fee", () => {
    const winner = createRikishiFixture("w1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-1",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-2",
    });
    const heya = createHeyaFixture("heya-1", { funds: 10_000_000, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 2);
    const resolved = resolveImpacts(world, [impact]);
    const updatedWinner = resolved.rikishi.get("w1");
    expect(updatedWinner?.economics?.cash).toBe(20_000);
    expect(updatedWinner?.economics?.retirementFund).toBe(100_000);
  });

  it("0 envelopes → no economic update", () => {
    const winner = createRikishiFixture("w1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-1",
      economics: {
        cash: 100_000,
        retirementFund: 50_000,
        careerKenshoWon: 5,
        kinboshiCount: 0,
        totalEarnings: 200_000,
        currentBashoEarnings: 10_000,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "maegashira",
      division: "makuuchi",
      heyaId: "heya-2",
    });
    const heya = createHeyaFixture("heya-1", { funds: 10_000_000, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 0);
    const resolved = resolveImpacts(world, [impact]);
    const updatedWinner = resolved.rikishi.get("w1");
    expect(updatedWinner?.economics?.cash).toBe(100_000);
    expect(updatedWinner?.economics?.retirementFund).toBe(50_000);
  });

  it("non-makuuchi bout → no kensho", () => {
    const winner = createRikishiFixture("w1", {
      rank: "juryo",
      division: "juryo",
      heyaId: "heya-1",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const loser = createRikishiFixture("l1", {
      rank: "juryo",
      division: "juryo",
      heyaId: "heya-2",
    });
    const heya = createHeyaFixture("heya-1", { funds: 10_000_000, rikishiIds: ["w1"] });
    const world = createWorldFixture({
      rikishi: new Map([
        ["w1", winner],
        ["l1", loser],
      ]),
      heyas: new Map([["heya-1", heya]]),
    });

    const impact = resolveKensho(world, winner, loser, 5);
    const resolved = resolveImpacts(world, [impact]);
    const updatedWinner = resolved.rikishi.get("w1");
    expect(updatedWinner?.economics?.cash).toBe(0);
  });
});

/**
 * V22-30 — cross-division kenshō settlement must match metadata eligibility.
 *
 * `applyStakesAndKensho` awards envelopes when EITHER participant is makuuchi,
 * but settlement historically gated on the EAST participant alone. These pins
 * drive the contested-bout matrix through the canonical `applyBoutResult` +
 * `resolveImpacts` path (not a direct economics call), covering both
 * orientations and both winners. A decisive cross-division bout with a
 * makuuchi participant must settle envelopes for the winner regardless of
 * which side the makuuchi rikishi stood on.
 */
describe("V22-30 — cross-division kenshō settlement through applyBoutResult", () => {
  const ENVELOPES = 2;

  interface MatrixCase {
    label: string;
    eastDivision: "juryo" | "makuuchi";
    winnerSide: "east" | "west";
  }

  function buildCrossDivisionWorld({ eastDivision, winnerSide }: MatrixCase) {
    const westDivision = eastDivision === "juryo" ? "makuuchi" : "juryo";
    const lowerDivisionId = eastDivision === "juryo" ? "e1" : "w1";
    const east = createRikishiFixture("e1", {
      division: eastDivision,
      rank: eastDivision === "makuuchi" ? "maegashira" : "juryo",
      side: "east",
      heyaId: "heya-east",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const west = createRikishiFixture("w1", {
      division: westDivision,
      rank: westDivision === "makuuchi" ? "maegashira" : "juryo",
      side: "west",
      heyaId: "heya-west",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const winnerId = winnerSide === "east" ? "e1" : "w1";
    const loserId = winnerSide === "east" ? "w1" : "e1";
    const match: MatchSchedule = {
      boutId: "bout-xdiv",
      eastRikishiId: "e1",
      westRikishiId: "w1",
      day: 1,
      crossDivisionCallupId: lowerDivisionId,
    };
    // mockBoutResult mints literal "east-1"/"west-1" ids from overrides.winner
    // before merging — keep winner/winnerRikishiId/loserRikishiId/tachiaiWinner
    // explicitly coherent with the fixture's real ids.
    const result: BoutResult = mockBoutResult({
      winner: winnerSide,
      winnerRikishiId: winnerId,
      loserRikishiId: loserId,
      tachiaiWinner: winnerSide,
      kenshoEnvelopes: ENVELOPES,
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["e1", east],
        ["w1", west],
      ]),
      heyas: new Map([
        ["heya-east", createHeyaFixture("heya-east", { rikishiIds: ["e1"] })],
        ["heya-west", createHeyaFixture("heya-west", { rikishiIds: ["w1"] })],
      ]),
      currentBasho: createBashoFixture(),
    });
    return { world, match, result, winnerId };
  }

  const cases: MatrixCase[] = [
    { label: "juryū-east/makuuchi-west, east (juryū) wins", eastDivision: "juryo", winnerSide: "east" },
    { label: "juryū-east/makuuchi-west, west (makuuchi) wins", eastDivision: "juryo", winnerSide: "west" },
    { label: "makuuchi-east/juryū-west, east (makuuchi) wins", eastDivision: "makuuchi", winnerSide: "east" },
    { label: "makuuchi-east/juryū-west, west (juryū) wins", eastDivision: "makuuchi", winnerSide: "west" },
  ];

  for (const testCase of cases) {
    it(`settles cash/retirement/career credit for the winner — ${testCase.label}`, () => {
      const { world, match, result, winnerId } = buildCrossDivisionWorld(testCase);
      const impact = applyBoutResult(world, match, result);
      const resolved = resolveImpacts(world, [impact]);
      const winner = resolved.rikishi.get(winnerId);
      expect(winner?.economics?.cash).toBe(ENVELOPES * KENSHO_SPLIT.cash);
      expect(winner?.economics?.retirementFund).toBe(ENVELOPES * KENSHO_SPLIT.retirement);
      expect(winner?.economics?.careerKenshoWon).toBe(ENVELOPES);
    });
  }

  it("does not settle envelopes on a draw even when a makuuchi participant is present", () => {
    const east = createRikishiFixture("e1", {
      division: "juryo",
      rank: "juryo",
      side: "east",
      heyaId: "heya-east",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const west = createRikishiFixture("w1", {
      division: "makuuchi",
      rank: "maegashira",
      side: "west",
      heyaId: "heya-west",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const match: MatchSchedule = {
      boutId: "bout-draw",
      eastRikishiId: "e1",
      westRikishiId: "w1",
      day: 1,
      crossDivisionCallupId: "e1",
    };
    const result: BoutResult = mockBoutResult({
      isDraw: true,
      kenshoEnvelopes: 0,
      winnerRikishiId: "",
      loserRikishiId: "",
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["e1", east],
        ["w1", west],
      ]),
      heyas: new Map([
        ["heya-east", createHeyaFixture("heya-east", { rikishiIds: ["e1"] })],
        ["heya-west", createHeyaFixture("heya-west", { rikishiIds: ["w1"] })],
      ]),
      currentBasho: createBashoFixture(),
    });

    const impact = applyBoutResult(world, match, result);
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.rikishi.get("e1")?.economics?.cash).toBe(0);
    expect(resolved.rikishi.get("w1")?.economics?.cash).toBe(0);
    expect(resolved.rikishi.get("e1")?.economics?.careerKenshoWon).toBe(0);
    expect(resolved.rikishi.get("w1")?.economics?.careerKenshoWon).toBe(0);
  });

  it("shares one either-side eligibility predicate across metadata and settlement", () => {
    // Source-contract pin (not a static import): a missing export must fail
    // here without masking the behavioral payout matrix above at collection.
    const kenshoService = readFileSync("src/engine/economy/KenshoService.ts", "utf8");
    const stakes = readFileSync("src/engine/bout/resolution/stakes.ts", "utf8");
    const economicsSource = readFileSync("src/engine/economy/economics.ts", "utf8");
    expect(kenshoService).toMatch(/export function isKenshoEligibleBout/);
    expect(stakes).toContain("isKenshoEligibleBout");
    expect(economicsSource).toContain("isKenshoEligibleBout");
  });
});
