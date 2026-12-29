import { describe, it, expect } from "vitest";
import { fillVacanciesForNPCWithBidding } from "@/engine/generation/TalentPoolNPCRecruitment";
import { foreignSlotBidAggression } from "@/engine/npc/ForeignSlotPolicy";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createHeyaFixture, createWorldFixture, createOyakataFixture, createCandidate, createTalentPoolFixture } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate } from "@/engine/types/talent";
import type { Id } from "@/engine/types/common";

/**
 * §5.x — the foreign pipeline is a relationship channel, not a pure talent
 * lottery. A heya with an established channel (hadForeigner) and an open
 * slot pursues a replacement aggressively; the 0.8 base damping must not
 * systematically lose the heya's vacancies to equal-talent domestics.
 */
describe("foreign pipeline — open-slot pursuit", () => {
  const HEYA = "pipeline-heya" as Id;

  function buildWorld(opts: {
    oyakataOverrides?: Parameters<typeof createOyakataFixture>[1];
    heyaOverrides?: Parameters<typeof createHeyaFixture>[1];
    candidates: TalentCandidate[];
  }) {
    const oyakata = createOyakataFixture("oy-1", {
      heyaId: HEYA,
      age: 50,
      ...opts.oyakataOverrides,
    });
    const heya = createHeyaFixture(HEYA, {
      oyakataId: "oy-1",
      rikishiIds: [],
      ...opts.heyaOverrides,
    });
    const candidates: Record<string, TalentCandidate> = {};
    for (const c of opts.candidates) candidates[c.candidateId] = c;
    const pool = createTalentPoolFixture({ candidates });
    pool.pools.foreign.candidatesVisible = opts.candidates
      .filter((c) => c.nationality !== "Japan")
      .map((c) => c.candidateId);
    pool.pools.high_school.candidatesVisible = opts.candidates
      .filter((c) => c.nationality === "Japan")
      .map((c) => c.candidateId);
    return createWorldFixture({
      heyas: new Map([[HEYA, heya]]),
      oyakata: new Map([["oy-1", oyakata]]),
      rikishi: new Map(),
      week: 1,
      recruitment: { talentPool: pool },
      economy: {},
    });
  }

  function foreigner(id: string, talentSeed: number): TalentCandidate {
    return createCandidate(id, {
      candidateId: id,
      nationality: "Mongolia",
      talentSeed,
      availabilityState: "available",
    });
  }

  function domestic(id: string, talentSeed: number): TalentCandidate {
    return createCandidate(id, {
      candidateId: id,
      nationality: "Japan",
      talentSeed,
      availabilityState: "available",
    });
  }

  it("established-pipeline heya signs the competitive foreigner over equal domestics", () => {
    const world = buildWorld({
      heyaOverrides: { hadForeigner: true },
      // L8 — the pursuit texture requires foreign-positive posture now: the
      // pipeline mechanism is exercised at high foreignSlotAggression, the
      // canon driver of the selectivity curve.
      oyakataOverrides: { traits: { foreignSlotAggression: 0.75 } },
      candidates: [foreigner("f-1", 85), domestic("d-1", 85), domestic("d-2", 80)],
    });
    const impact = fillVacanciesForNPCWithBidding(world, { [HEYA]: 1 }, { systemBackfill: true });
    const next = resolveImpacts(world, [impact]);
    const signed = Array.from(next.rikishi.values()).filter((r) => r.heyaId === HEYA);
    expect(signed).toHaveLength(1);
    expect(signed[0].nationality).toBe("Mongolia");
  });

  it("fresh heya (no pipeline) is NOT compelled to take a foreigner — domestic wins at parity", () => {
    const world = buildWorld({
      candidates: [foreigner("f-1", 85), domestic("d-1", 90), domestic("d-2", 85)],
    });
    const impact = fillVacanciesForNPCWithBidding(world, { [HEYA]: 1 }, { systemBackfill: true });
    const next = resolveImpacts(world, [impact]);
    const signed = Array.from(next.rikishi.values()).filter((r) => r.heyaId === HEYA);
    expect(signed).toHaveLength(1);
    expect(signed[0].nationality).toBe("Japan");
  });

  it("blocking-quirk oyakata never signs a slot-consuming foreigner", () => {
    const world = buildWorld({
      heyaOverrides: { hadForeigner: true },
      oyakataOverrides: { quirks: ["domestic_only_traditionalist"] },
      candidates: [foreigner("f-1", 95), domestic("d-1", 60)],
    });
    const impact = fillVacanciesForNPCWithBidding(world, { [HEYA]: 1 }, { systemBackfill: true });
    const next = resolveImpacts(world, [impact]);
    const signed = Array.from(next.rikishi.values()).filter((r) => r.heyaId === HEYA);
    expect(signed).toHaveLength(1);
    expect(signed[0].nationality).toBe("Japan");
  });

  it("pipeline bonus raises an established channel's aggression above the base", () => {
    // L8 exact arithmetic: posture 0.75 → base clamp01((0.75−0.35)/0.35) = 1.0
    // (capped); the posture gate (≥0.4) passes, so the established channel
    // multiplies ×1.25 → 1.25.
    const o = createOyakataFixture("oy-x", {
      age: 50,
      traits: { foreignSlotAggression: 0.75 },
    });
    const base = foreignSlotBidAggression(o);
    const pipelined = foreignSlotBidAggression(o, { heyaHadForeigner: true });
    expect(base).toBeCloseTo(1.0, 5);
    expect(pipelined).toBeCloseTo(1.25, 5);
    expect(pipelined).toBeGreaterThan(base);
  });

  it("L8 — the pipeline bonus is posture-gated: foreign-cool heyas do not re-up", () => {
    // posture 0.3 → below the selectivity floor AND below the 0.4 pipeline
    // gate: the established channel earns nothing. Canon §9.3 sunk-cost is
    // retention of the active foreigner, not automatic replacement.
    const o = createOyakataFixture("oy-x", {
      age: 50,
      traits: { foreignSlotAggression: 0.3 },
    });
    const base = foreignSlotBidAggression(o);
    const pipelined = foreignSlotBidAggression(o, { heyaHadForeigner: true });
    expect(base).toBe(0);
    expect(pipelined).toBe(0);
  });

  it("signing a slot-consuming foreigner marks the heya's pipeline established", () => {
    const world = buildWorld({
      candidates: [foreigner("f-1", 95)],
    });
    const impact = fillVacanciesForNPCWithBidding(world, { [HEYA]: 1 }, { systemBackfill: true });
    const next = resolveImpacts(world, [impact]);
    const heya = next.heyas.get(HEYA);
    const signed = Array.from(next.rikishi.values()).filter((r) => r.heyaId === HEYA);
    expect(signed[0]?.nationality).toBe("Mongolia");
    expect((heya as { hadForeigner?: boolean }).hadForeigner).toBe(true);
  });
});
