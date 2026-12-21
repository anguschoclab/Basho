/**
 * lowerSwissDay1Golden.characterization.test.ts
 * =============================================
 * Byte-identical gate for lower-division DAY-1 pairings across the swissCore
 * extraction. Day 1 is sanctioned-no-change: odd day (no west-priority
 * alternation), single-division pool ordering unaffected by the ordinal
 * rebase (constant offset), proximity scan first-legal in both implementations
 * today. Any day-1 drift is a regression. Day-3+ bucket output intentionally
 * drifts under the approved unification and is NOT gated here.
 */
import { describe, it, expect } from "vitest";
import { buildLowerDivisionSwiss } from "@/engine/matchmaking/index";
import type { MatchPairing } from "@/engine/matchmaking/MatchmakingPhases";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Division, Rank } from "@/engine/types/banzuke";

function shape(pairings: MatchPairing[]) {
  return pairings.map((p) => ({ eastId: p.eastId, westId: p.westId, score: p.score, reasons: p.reasons }));
}

function divisionPool(division: Division & Rank, count: number, heyaModulo = 5): Rikishi[] {
  return Array.from({ length: count }, (_, i) =>
    mockRikishi(`${division}-r${i}`, {
      id: `${division}-r${i}`,
      division,
      rank: division,
      rankNumber: Math.floor(i / 2) + 1,
      side: i % 2 === 0 ? "east" : "west",
      heyaId: `heya-${i % heyaModulo}`,
    })
  );
}

describe("lower-division day-1 golden — byte-identical gate", () => {
  for (const division of ["makushita", "sandanme", "jonidan", "jonokuchi"] as const) {
    it(`${division} day 1 pairing shape is unchanged`, () => {
      const pool = divisionPool(division, 12);
      const basho = MockFactory.createBasho({ day: 1 });
      const pairings = buildLowerDivisionSwiss(basho, pool, {
        seed: `ld-gold-${division}`,
        division,
        day: 1,
      });
      expect(shape(pairings)).toMatchSnapshot();
    });
  }

  it("makushita day 1 with heya collisions is unchanged", () => {
    const pool = divisionPool("makushita", 10, 2);
    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, pool, {
      seed: "ld-gold-collide",
      division: "makushita",
      day: 1,
    });
    expect(shape(pairings)).toMatchSnapshot();
  });
});
