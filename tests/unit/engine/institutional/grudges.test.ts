/**
 * WS5 — Oyakata grudges become real behavior.
 *
 * `oyakata.grudges` was write-only. Now the RivalryAgent escalates grudged
 * rivalries preferentially (a vendetta), and grudge pressure feeds plan
 * scoring toward rivalry_suppression — bounded, never overriding need.
 */

import { createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { spawnRivalryAgent } from "@/engine/npc/agents/RivalryAgent";
import type { Oyakata } from "@/engine/types/oyakata";
import type { RivalryPairState } from "@/constants/engine/rivalry";

const TRAITS = { riskTolerance: 0.3, patience: 0.5, starBias: 0.3, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function oya(grudges: string[] = []): Oyakata {
  return createOyakataFixture("o1", {
    heyaId: "h1",
    archetype: "traditionalist",
    traits: { ...TRAITS },
    age: 55,
    yearsInCharge: 8,
    shikona: "Oya",
    name: "Oya",
    grudges,
  });
}

function pair(key: string, heat: number): RivalryPairState {
  return {
    key,
    aId: `ra-${key}`,
    bId: `rb-${key}`,
    heat,
    meetings: 4,
    lastMetWeek: 8,
    aWins: 2,
    bWins: 2,
  } as RivalryPairState;
}

describe("grudge consumption", () => {
  it("escalates a grudged rivalry even without ambition", () => {
    const rivalries: Record<string, RivalryPairState> = {
      "ra1|rb1": pair("ra1|rb1", 45),
    };
    const res = spawnRivalryAgent({
      oyakata: oya(["h-grudged"]),
      scopedPairs: rivalries,
      scopedHeyaPairs: {},
      heyaId: "h-self",
      grudgeRivalryKeys: ["ra1|rb1"],
    });
    expect(res.escalateRivalry).toBe(true);
    expect(res.target).toEqual({ kind: "pair", pairKey: "ra1|rb1" });
    expect(res.reasoning.join(" ")).toMatch(/vendetta|grudge/i);
  });

  it("without a grudge, the same oyakata does not escalate low heat", () => {
    const res = spawnRivalryAgent({
      oyakata: oya(),
      scopedPairs: { "ra1|rb1": pair("ra1|rb1", 45) },
      scopedHeyaPairs: {},
      heyaId: "h-self",
      grudgeRivalryKeys: [],
    });
    expect(res.escalateRivalry).toBe(false);
  });
});
