import { describe, it, expect } from "vitest";
import { runCareerJournalUpdates } from "@/engine/lifecycle/RegistryService";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { WorldState } from "@/engine/types/world";
import { jsaYushoPrize, jsaSanshoPrize } from "@/constants/engine/jsaEra";

describe("RegistryService", () => {
  describe("runCareerJournalUpdates", () => {
    it("should NOT update careerWins/careerLosses (deprecated behavior)", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 8,
              currentBashoLosses: 7,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 0 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "rikishi-1",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      // Career wins/losses should NOT be updated (deprecated)
      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.careerWins).toBeUndefined(); // Should not update
      expect(rikishiUpdate?.careerLosses).toBeUndefined(); // Should not update
    });

    it("should update careerRecord helper with current career values", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 8,
              currentBashoLosses: 7,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 0 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "rikishi-1",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.careerRecord?.wins).toBe(100); // Current career value
      expect(rikishiUpdate?.careerRecord?.losses).toBe(50); // Current career value
    });

    it("should update yusho count when rikishi won yusho", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 8,
              currentBashoLosses: 7,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 2 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "rikishi-1",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.careerRecord?.yusho).toBe(3); // 2 + 1
    });

    it("should NOT update yusho count when rikishi did not win yusho", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 8,
              currentBashoLosses: 7,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 2 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "other-rikishi",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.careerRecord?.yusho).toBe(2); // Unchanged
    });

    it("should update momentum based on basho performance", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 12,
              currentBashoLosses: 3,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 0 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "rikishi-1",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.momentum).toBeGreaterThan(0); // Should increase with 12-3 record
    });

    it("should decrease momentum for poor performance", () => {
      const world = createWorldFixture({
        activeRikishiIds: new Set(["rikishi-1"]),
        rikishi: new Map([
          [
            "rikishi-1",
            createRikishiFixture("rikishi-1", {
              shikona: "Test Rikishi",
              careerWins: 100,
              careerLosses: 50,
              currentBashoWins: 3,
              currentBashoLosses: 12,
              momentum: 0,
              careerRecord: { wins: 100, losses: 50, yusho: 0 },
              division: "makuuchi",
              rank: "maegashira",
              side: "east",
            }),
          ],
        ]),
        history: {
          ledger: [
            {
              id: "basho-1",
              year: 2025,
              bashoNumber: 1,
              bashoName: "hatsu",
              yusho: "other-rikishi",
              junYusho: [],
              playoffMatches: [],
              prizes: {
                yushoAmount: jsaYushoPrize("makuuchi", 2026),

                specialPrizes: jsaSanshoPrize(2026),
              },
            },
          ],
        },
      });

      const impact = runCareerJournalUpdates(world);

      const rikishiUpdate = impact.entities?.rikishiUpdates?.get("rikishi-1");
      expect(rikishiUpdate?.momentum).toBeLessThan(0); // Should decrease with 3-12 record
    });
  });
});

describe("runCareerJournalUpdates — canonical momentum integrator (D25)", () => {
  function worldFor(opts: {
    momentum?: number;
    wins?: number;
    losses?: number;
  }): WorldState {
    const r = createRikishiFixture("rikishi-1", {
      shikona: "Test Rikishi",
      currentBashoWins: opts.wins ?? 0,
      currentBashoLosses: opts.losses ?? 0,
      careerRecord: { wins: 100, losses: 50, yusho: 0 },
      division: "makuuchi",
      rank: "maegashira",
      side: "east",
      ...(opts.momentum !== undefined ? { momentum: opts.momentum } : {}),
    });
    if (opts.momentum === undefined) delete (r as Partial<typeof r>).momentum;
    return createWorldFixture({
      activeRikishiIds: new Set(["rikishi-1"]),
      rikishi: new Map([["rikishi-1", r]]),
      history: {
        ledger: [
          {
            id: "basho-1",
            year: 2025,
            bashoNumber: 1,
            bashoName: "hatsu",
            yusho: "someone-else",
            junYusho: [],
            playoffMatches: [],
            prizes: {
              yushoAmount: jsaYushoPrize("makuuchi", 2026),
              specialPrizes: jsaSanshoPrize(2026),
            },
          },
        ],
      },
    });
  }

  function momentumOut(world: WorldState): number | undefined {
    return runCareerJournalUpdates(world).entities?.rikishiUpdates?.get("rikishi-1")?.momentum;
  }

  it("canonicalizes a corrupt legacy base even inside the deadband", () => {
    // 8-7 (53.3%) is deadband — no threshold fires — but the corrupt 50
    // base must still be canonicalized to the saturated +5 rather than
    // passing through unclamped.
    expect(momentumOut(worldFor({ momentum: 50, wins: 8, losses: 7 }))).toBe(5);
  });

  it("canonicalizes a corrupt legacy base on a zero-bout input", () => {
    expect(momentumOut(worldFor({ momentum: 50, wins: 0, losses: 0 }))).toBe(5);
  });

  it("treats missing momentum as neutral 0 in the deadband", () => {
    expect(momentumOut(worldFor({ wins: 8, losses: 7 }))).toBe(0);
  });

  it("integrates exact win-rate thresholds with strict/inclusive comparisons", () => {
    // 15-bout records
    expect(momentumOut(worldFor({ momentum: 0, wins: 8, losses: 7 }))).toBe(0); // 53.3% deadband
    expect(momentumOut(worldFor({ momentum: 0, wins: 9, losses: 6 }))).toBe(1); // 60% → +1
    expect(momentumOut(worldFor({ momentum: 0, wins: 7, losses: 8 }))).toBe(0); // 46.7% deadband
    expect(momentumOut(worldFor({ momentum: 0, wins: 6, losses: 9 }))).toBe(-1); // 40% → −1
    expect(momentumOut(worldFor({ momentum: 0, wins: 5, losses: 10 }))).toBe(-2); // 33.3% → −2
  });

  it("pins exact-boundary inclusivity strictly", () => {
    expect(momentumOut(worldFor({ momentum: 0, wins: 7, losses: 3 }))).toBe(2); // .70 exactly → +2
    expect(momentumOut(worldFor({ momentum: 0, wins: 11, losses: 9 }))).toBe(1); // .55 exactly → +1
    // .35 exactly: high-loss comparison is strict <, so only the medium loss fires
    expect(momentumOut(worldFor({ momentum: 0, wins: 7, losses: 13 }))).toBe(-1);
    // .45 exactly: medium-loss comparison is strict <, so deadband
    expect(momentumOut(worldFor({ momentum: 0, wins: 9, losses: 11 }))).toBe(0);
  });

  it("clamps the integrated result at the canonical boundaries", () => {
    expect(momentumOut(worldFor({ momentum: 4.5, wins: 15, losses: 0 }))).toBe(5);
    expect(momentumOut(worldFor({ momentum: -4.5, wins: 0, losses: 15 }))).toBe(-5);
  });
});
