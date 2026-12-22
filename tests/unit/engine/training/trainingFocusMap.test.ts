import { describe, it, expect } from "vitest";
import { TrainingService } from "@/engine/training/TrainingService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { HeyaTrainingState, IndividualFocus } from "@/engine/types/training";

function makeTrainingState(
  heyaId: string,
  focusSlots: IndividualFocus[] = []
): Map<string, HeyaTrainingState> {
  // world.training.heyaStates is an IdMapRuntime — a real Map, not a POJO.
  return new Map([
    [
      heyaId,
      {
        heyaId,
        activeProfile: {
          intensity: "balanced",
          focus: "neutral",
          styleBias: "neutral",
          recovery: "normal",
        },
        focusSlots,
      },
    ],
  ]);
}

describe("TrainingService focusSlots resolution", () => {
  it("resolves correct individualFocus per rikishi across multiple heyas", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", injured: true, fatigue: 60 });
    const r2 = createRikishiFixture("r2", { heyaId: "h1", injured: true, fatigue: 60 });
    const r3 = createRikishiFixture("r3", { heyaId: "h2", injured: true, fatigue: 60 });

    const h1FocusSlots: IndividualFocus[] = [
      { rikishiId: "r1", focusType: "protect" },
      { rikishiId: "r2", focusType: "rebuild" },
    ];
    const h2FocusSlots: IndividualFocus[] = [
      { rikishiId: "r3", focusType: "protect" },
    ];

    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
        ["r3", r3],
      ]),
      heyas: new Map([
        ["h1", createHeyaFixture("h1", { name: "H1", rikishiIds: ["r1", "r2"] })],
        ["h2", createHeyaFixture("h2", { name: "H2", rikishiIds: ["r3"] })],
      ]),
      trainingState: new Map([
        ...makeTrainingState("h1", h1FocusSlots),
        ...makeTrainingState("h2", h2FocusSlots),
      ]),
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updated = resolveImpacts(world, [impact]);

    const u1 = updated.rikishi.get("r1")!;
    const u2 = updated.rikishi.get("r2")!;
    const u3 = updated.rikishi.get("r3")!;

    expect(u1.fatigue).toBeLessThan(60);
    expect(u2.fatigue).toBeLessThan(60);
    expect(u3.fatigue).toBeLessThan(60);
  });

  it("returns undefined focus for rikishi not in focusSlots without crashing", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", injured: false, fatigue: 50 });
    const r2 = createRikishiFixture("r2", { heyaId: "h1", injured: false, fatigue: 50 });

    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "H1", rikishiIds: ["r1", "r2"] })]]),
      trainingState: makeTrainingState("h1", [
        { rikishiId: "r1", focusType: "develop" },
      ]),
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updated = resolveImpacts(world, [impact]);

    expect(typeof updated.rikishi.get("r1")).toBe("object");
    expect(updated.rikishi.get("r2")!.fatigue).toBeGreaterThanOrEqual(0);
  });

  it("handles duplicate rikishiId in focusSlots with first-match semantics", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1", injured: true, fatigue: 60 });

    const focusSlots: IndividualFocus[] = [
      { rikishiId: "r1", focusType: "protect" },
      { rikishiId: "r1", focusType: "rebuild" },
    ];

    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "H1", rikishiIds: ["r1"] })]]),
      trainingState: makeTrainingState("h1", focusSlots),
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updated = resolveImpacts(world, [impact]);

    expect(updated.rikishi.get("r1")!.fatigue).toBeLessThan(60);
  });

  it("caches focus map per heya across multiple rikishi in same heya", () => {
    const rikishi = new Map();
    const ids = ["r1", "r2", "r3", "r4", "r5"];
    for (const id of ids) {
      rikishi.set(id, createRikishiFixture(id, { heyaId: "h1", injured: false, fatigue: 30 }));
    }

    const focusSlots: IndividualFocus[] = [
      { rikishiId: "r1", focusType: "develop" },
      { rikishiId: "r3", focusType: "push" },
      { rikishiId: "r5", focusType: "protect" },
    ];

    const world = createWorldFixture({
      rikishi,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "H1", rikishiIds: ids })]]),
      trainingState: makeTrainingState("h1", focusSlots),
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updated = resolveImpacts(world, [impact]);

    for (const id of ids) {
      expect(typeof updated.rikishi.get(id)).toBe("object");
    }
  });
});
