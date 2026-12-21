import { describe, it, expect } from "vitest";
import { TrainingService } from "@/engine/training/TrainingService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { HeyaTrainingState, IndividualFocus, RecoveryEmphasis, TrainingIntensity } from "@/engine/types/training";
import { createDefaultTrainingState } from "@/engine/training/TrainingService";
import type { MockWorldOverrides } from "@tests/helpers/utils/MockFactory";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * WS2 — per-rikishi weekly stat deltas are pure telemetry, not narrative.
 * They no longer enter the event log as TRAINING_STAT_DELTA events
 * (~30% of total event volume: 3,455 per 3 basho, 35k over 5 years).
 * Instead they land in the bounded `world.training.weeklyStatDeltas`
 * structured channel (player heya only, overwritten weekly), which the
 * digest's Training Report reads.
 */

function makeMinimalWorld(overrides: MockWorldOverrides = {}): WorldState {
  const world = makeMockWorld({ year: 2025, seed: "test", ...overrides });
  // legacy harness semantics: active ids track the rikishi map keys
  const rikishiMap = world.rikishi;
  if (rikishiMap instanceof Map) world.activeRikishiIds = new Set(Array.from(rikishiMap.keys()));
  return world;
}

function makeTrainingState(
  heyaId: string,
  intensity: TrainingIntensity,
  recovery: RecoveryEmphasis,
  focusSlots: IndividualFocus[] = []
): Map<string, HeyaTrainingState> {
  return new Map([
    [
      heyaId,
      {
        ...createDefaultTrainingState(heyaId),
        activeProfile: {
          ...createDefaultTrainingState(heyaId).activeProfile,
          intensity,
          recovery,
        },
        focusSlots,
      },
    ],
  ]);
}

function makeTrainee(id: string, heyaId: string, overrides: Record<string, unknown> = {}) {
  return mockRikishi(id, {
    heyaId,
    injured: false,
    fatigue: 20,
    birthYear: 2000,
    stats: { power: 30, speed: 30, technique: 30, balance: 30, mental: 30, adaptability: 30, stamina: 50 },
    ...overrides,
  });
}

function worldWith(
  rikishiEntries: [string, ReturnType<typeof makeTrainee>][],
  heyas: string[],
  playerHeyaId?: string
): WorldState {
  return makeMinimalWorld({
    rikishi: new Map(rikishiEntries),
    heyas: new Map(
      heyas.map((h) => [
        h,
        makeMockHeya(h, {
          rikishiIds: rikishiEntries.filter(([, r]) => r.heyaId === h).map(([id]) => id),
        }),
      ])
    ),
    training: {
      heyaStates: new Map(
        heyas.map((h) => [h, makeTrainingState(h, "balanced", "normal").get(h)!])
      ),
    },
    playerHeyaId,
  });
}

describe("weekly training stat deltas — structured channel (WS2)", () => {
  it("never emits TRAINING_STAT_DELTA events into the narrative log", () => {
    const r1 = makeTrainee("r1", "h1");
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const deltaEvents = updated.narrative.events.log.filter(
      (e) => (e.type as string) === "TRAINING_STAT_DELTA"
    );
    expect(deltaEvents).toHaveLength(0);
  });

  it("writes player-heya delta records into world.training.weeklyStatDeltas", () => {
    const r1 = makeTrainee("r1", "h1");
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const records = updated.training.weeklyStatDeltas ?? [];
    expect(records.length).toBeGreaterThan(0);
    const rec = records.find((d) => d.rikishiId === "r1");
    expect(assertDefined(rec).heyaId).toBe("h1");
    expect(assertDefined(rec).year).toBe(world.year);
    expect(assertDefined(rec).week).toBe(world.week);
    expect(typeof assertDefined(rec).shikona).toBe("string");
    expect(assertDefined(rec).shikona.length).toBeGreaterThan(0);
    expect(typeof assertDefined(rec).deltas).toBe("object");
    expect(Object.keys(assertDefined(rec).deltas).length).toBeGreaterThan(0);
  });

  it("records only include stats with |delta| >= 0.05", () => {
    const r1 = makeTrainee("r1", "h1");
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const rec = (updated.training.weeklyStatDeltas ?? []).find((d) => d.rikishiId === "r1");
    for (const [, delta] of Object.entries(assertDefined(rec).deltas)) {
      expect(Math.abs(delta as number)).toBeGreaterThanOrEqual(0.05);
    }
  });

  it("captures no records for NPC-hey rikishi (player-heya-only channel)", () => {
    const rPlayer = makeTrainee("r-player", "h1");
    const rNpc = makeTrainee("r-npc", "h2");
    const world = worldWith(
      [
        ["r-player", rPlayer],
        ["r-npc", rNpc],
      ],
      ["h1", "h2"],
      "h1"
    );

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const records = updated.training.weeklyStatDeltas ?? [];
    expect(records.some((d) => d.rikishiId === "r-player")).toBe(true);
    expect(records.some((d) => d.rikishiId === "r-npc")).toBe(false);
  });

  it("captures no records for injured rikishi (growth is skipped)", () => {
    const r1 = makeTrainee("r1", "h1", { injured: true });
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const records = (updated.training.weeklyStatDeltas ?? []).filter((d) => d.rikishiId === "r1");
    expect(records).toHaveLength(0);
  });

  it("still emits TRAINING_UPDATE milestone events as narrative events", () => {
    const r1 = makeTrainee("r1", "h1", { stats: { power: 9.5 } });
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const updated = resolveImpacts(world, [TrainingService.applyWeeklyTraining(world)]);

    const milestoneEvents = updated.narrative.events.log.filter(
      (e) => e.type === "TRAINING_UPDATE" && e.rikishiId === "r1"
    );
    expect(milestoneEvents.length).toBeGreaterThan(0);
  });

  it("weeklyStatDeltas survives the full phase01_week_training pipeline composition", async () => {
    const { phase01_week_training } = await import("@/engine/tick/phases/phase01_week_training");
    const r1 = makeTrainee("r1", "h1");
    const world = worldWith([["r1", r1]], ["h1"], "h1");

    const impact = phase01_week_training(world);
    const updated = resolveImpacts(world, [impact]);

    // The phase sequences heritage/mentorship/sparring/etc impacts AFTER
    // applyWeeklyTraining — the key-level trainingUpdates merge must not
    // clobber the stat-delta channel.
    const records = updated.training.weeklyStatDeltas ?? [];
    expect(records.some((d) => d.rikishiId === "r1")).toBe(true);
  });
});
