/**
 * Golden-master characterization for makeNPCWeeklyDecision — a 306-LOC
 * orchestrator targeted by Phase-2 decomposition (~4 prior tests pin only
 * injury-risk and plan-awareness slices). Pins the full NPCWeeklyDecision
 * across representative world shapes.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import { BardEngine } from "@/engine/bard/BardEngine";
import { toIdMap } from "@/engine/utils/index";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";

function mockOyakata(id: string, overrides: Partial<Oyakata> = {}): Oyakata {
  return {
    id,
    heyaId: "heya-1",
    name: `Oyakata-${id}`,
    shikona: `Shikona-${id}`,
    age: 55,
    archetype: "strategist",
    // W6.5: real trait values — the legacy `traits: {}` produced NaN
    // welfareDiscipline/riskAppetite in persona derivation, so every golden
    // master was silently pinning NaN-comparison fall-through behavior.
    // League-median-ish defaults; protection-intent pins override with
    // caring traits to keep the care mechanism covered.
    traits: { welfareSensitivity: 0.4, riskTolerance: 0.5, starBias: 0.5, patience: 0.5, identityRigidity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    yearsInCharge: 5,
    quirks: ["cold_pragmatist"],
    rivalrySensitivity: 0.5,
    mood: "content",
    ...overrides,
  } as Oyakata;
}

/** Caring-master traits — discipline clearly above the care threshold, so
 *  protection-intent pins exercise the care overlays they exist to pin. */
const CARING_TRAITS = {
  welfareSensitivity: 0.85,
  riskTolerance: 0.3,
  starBias: 0.5,
  patience: 0.6,
  identityRigidity: 0.5,
  pipelineBias: 0.5,
  recoveryBias: 0.5,
  financeDiscipline: 0.5,
  facilityAmbition: 0.5,
  scoutingConfidence: 0.5,
  upsideChasing: 0.5,
  varianceAversion: 0.5,
  loyalty: 0.5,
  foreignSlotAggression: 0.5,
  dualCitizenPreference: 0.5,
  governanceDeference: 0.5,
};

/** Deterministic digest — Maps serialize sorted, reasoning preserved. */
function digest(decision: unknown): string {
  return JSON.stringify(
    decision,
    (_k, v) => (v instanceof Map ? { __map: [...v.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)) } : v),
    2
  );
}

function worldWithHeya(
  rikishi: Array<ReturnType<typeof createRikishiFixture>> = [],
  heyaOverrides: Parameters<typeof createHeyaFixture>[1] = {},
  oyakata?: Oyakata
): WorldState {
  // Financially secure default: these scenarios pin training/personnel/rivalry
  // texture — post-L1 exact financial truth makes the ¥5M factory default
  // runway-critical, which homogenizes every snapshot into finance-crisis
  // noise. Scenario overrides can still engineer distress deliberately.
  const heya = createHeyaFixture("heya-1", {
    oyakataId: oyakata?.id,
    funds: 500_000_000,
    rikishiIds: rikishi.map((r) => r.id),
    ...heyaOverrides,
  });
  const world = createWorldFixture({
    heyas: new Map([[heya.id, heya]]),
    rikishi: toIdMap(rikishi),
    activeRikishiIds: new Set(rikishi.map((r) => r.id)),
    week: 6,
    year: 2026,
  });
  if (oyakata) world.oyakata.set(oyakata.id, oyakata);
  return world;
}

describe("makeNPCWeeklyDecision — golden master", () => {
  beforeEach(() => BardEngine.resetCache());

  it("missing heya → minimal decision (no agent layer)", () => {
    const world = createWorldFixture();
    expect(digest(makeNPCWeeklyDecision(world, "ghost-heya"))).toMatchSnapshot();
  });

  it("heya without oyakata → workers only, no agentDecisions", () => {
    const world = worldWithHeya();
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("heya + oyakata + empty roster → full agent layer", () => {
    const world = worldWithHeya([], {}, mockOyakata("oya-1"));
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("ozeki roster → promotion-aware pushes", () => {
    const ozeki = createRikishiFixture("r-oz", { shikona: "Ozesho", rank: "ozeki", heyaId: "heya-1" });
    const world = worldWithHeya([ozeki], {}, mockOyakata("oya-1"));
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("kadoban ozeki → protect instead of push", () => {
    const ozeki = createRikishiFixture("r-kad", { shikona: "Kadoban", rank: "ozeki", heyaId: "heya-1" });
    const world = worldWithHeya([ozeki], {}, mockOyakata("oya-1"));
    world.competition.ozekiKadoban = { "r-kad": { isKadoban: true, consecutiveMakeKoshi: 1 } };
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("yokozuna with 2+ council warnings → intensity reduced", () => {
    const yoko = createRikishiFixture("r-yoko", {
      shikona: "Yokoyama",
      rank: "yokozuna",
      heyaId: "heya-1",
      councilWarnings: 2,
    });
    const world = worldWithHeya([yoko], {}, mockOyakata("oya-1", { traits: { ...CARING_TRAITS } }));
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("high-risk roster → injury-risk reduction fires", () => {
    const rs = [1, 2, 3, 4].map((i) =>
      createRikishiFixture(`r-hr${i}`, {
        shikona: `Risky${i}`,
        heyaId: "heya-1",
        condition: 20,
        fatigue: 90,
      })
    );
    const world = worldWithHeya(rs, {}, mockOyakata("oya-1", { traits: { ...CARING_TRAITS } }));
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("sekiwake + komusubi → develop list", () => {
    const rs = [
      createRikishiFixture("r-sek", { shikona: "Sekitori", rank: "sekiwake", heyaId: "heya-1" }),
      createRikishiFixture("r-kom", { shikona: "Komusubi", rank: "komusubi", heyaId: "heya-1" }),
    ];
    const world = worldWithHeya(rs, {}, mockOyakata("oya-1"));
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });

  it("furious oyakata — weighting lean, never an override (C8 canon)", () => {
    const oya = mockOyakata("oya-fury", { mood: "furious" });
    const world = worldWithHeya([], {}, oya);
    expect(digest(makeNPCWeeklyDecision(world, "heya-1"))).toMatchSnapshot();
  });
});
