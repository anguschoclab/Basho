import { describe, it, expect } from "vitest";
import { accumulateTrainingCultureFeedback } from "@/engine/legacy/trainingCultureFeedback";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
  createBashoFixture,
} from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import { FEEDBACK_DRIFT_RATE } from "@/constants/engine/trainingCulture";
import type { Id } from "@/engine/types/common";

/**
 * W6.5 basho-end wiring pins — the emergence writer runs universally at basho
 * conclusion. THE parity invariant: the player's stable accumulates culture
 * drift from its actual results and practice exactly like every NPC stable.
 */

// Ownership derives from world.playerHeyaId alone — there is deliberately
// no isPlayer field on heya (the isPlayerOwned gate bans it).
function setupWorld() {
  const playerHeya = createHeyaFixture("heya-player" as Id, {
    trainingPhilosophy: {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
    },
  });
  const npcHeya = createHeyaFixture("heya-npc" as Id, {
    trainingPhilosophy: {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
    },
  });
  const r1 = createRikishiFixture("r1", { heyaId: "heya-player" as Id, division: "juryo", rank: "juryo" });
  const r2 = createRikishiFixture("r2", { heyaId: "heya-npc" as Id, division: "juryo", rank: "juryo" });
  const world = createWorldFixture({
    playerHeyaId: "heya-player" as Id,
    rikishi: new Map([
      ["r1", r1],
      ["r2", r2],
    ]),
    heyas: new Map([
      ["heya-player", playerHeya],
      ["heya-npc", npcHeya],
    ]),
  });
  return { world, playerHeya, npcHeya };
}

describe("training-culture basho-end wiring — parity invariant", () => {
  it("balanced practice gives no directional signal — no write noise for either side", () => {
    const { world } = setupWorld();
    // fixtures carry no trainingState → practice attribution falls back to
    // balanced → zero directional signal regardless of the won/lost record
    const basho = createBashoFixture({
      standings: new Map([
        ["r1", { wins: 12, losses: 3, absences: 0 }],
        ["r2", { wins: 12, losses: 3, absences: 0 }],
      ]),
    });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const impact = builder.build();
    // fixture heyas DO carry philosophies, so no initialization write either
    expect(impact.entities?.heyaUpdates?.size ?? 0).toBe(0);
  });

  it("heya without a philosophy is initialized through the writer — self-healing", () => {
    const { world, playerHeya } = setupWorld();
    delete playerHeya.trainingPhilosophy;
    const basho = createBashoFixture({
      standings: new Map([["r1", { wins: 12, losses: 3, absences: 0 }]]),
    });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const impact = builder.build();
    const playerWrite = assertDefined(
      impact.entities?.heyaUpdates?.get("heya-player" as Id),
      "initialization write"
    );
    expect(playerWrite.trainingPhilosophy).toBeDefined();
  });

  it("harsh practice + winning produces positive drift on both sides of the parity line", () => {
    const { world, playerHeya, npcHeya } = setupWorld();
    // give both heyas harsh actual practice
    for (const heya of [playerHeya, npcHeya]) {
      (world.training.heyaStates ??= new Map()).set(heya.id, {
        heyaId: heya.id,
        activeProfile: { intensity: "punishing", focus: "power", styleBias: "balanced", recovery: "normal" },
        focusSlots: [],
      } as never);
    }
    const basho = createBashoFixture({
      standings: new Map([
        ["r1", { wins: 12, losses: 3, absences: 0 }],
        ["r2", { wins: 12, losses: 3, absences: 0 }],
      ]),
    });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const impact = builder.build();

    const playerWrite = assertDefined(
      impact.entities?.heyaUpdates?.get("heya-player" as Id),
      "player write"
    );
    const npcWrite = assertDefined(
      impact.entities?.heyaUpdates?.get("heya-npc" as Id),
      "npc write"
    );
    const playerPhil = playerWrite.trainingPhilosophy as { intensityDrift?: number };
    const npcPhil = npcWrite.trainingPhilosophy as { intensityDrift?: number };
    expect(playerPhil.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE, 5);
    expect(npcPhil.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE, 5);
  });

  it("regime shift emits a canonical narrative event — institutional texture is visible, never silent", () => {
    const { world, playerHeya } = setupWorld();
    // prime the player heya near the threshold
    playerHeya.trainingPhilosophy = {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
      intensityDrift: 0.38,
    };
    (world.training.heyaStates ??= new Map()).set(playerHeya.id, {
      heyaId: playerHeya.id,
      activeProfile: { intensity: "punishing", focus: "power", styleBias: "balanced", recovery: "normal" },
      focusSlots: [],
    } as never);
    const basho = createBashoFixture({
      standings: new Map([["r1", { wins: 13, losses: 2, absences: 0 }]]),
    });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const impact = builder.build();

    const events = impact.events ?? [];
    const shiftEvent = assertDefined(
      events.find(
        (e) => (e.data as { incident?: string } | undefined)?.incident === "training_culture_shift"
      ),
      "regime-shift narrative event"
    );
    expect(shiftEvent.heyaId).toBe("heya-player");
  });

  it("heyas with no bouts in the basho produce no write — no outcome signal", () => {
    const { world } = setupWorld();
    const basho = createBashoFixture({ standings: new Map() });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const impact = builder.build();
    expect(impact.entities?.heyaUpdates?.size ?? 0).toBe(0);
  });

  it("division yusho winner's heya gets the confirmation write", () => {
    const { world, npcHeya } = setupWorld();
    (world.training.heyaStates ??= new Map()).set(npcHeya.id, {
      heyaId: npcHeya.id,
      activeProfile: { intensity: "intensive", focus: "power", styleBias: "balanced", recovery: "normal" },
      focusSlots: [],
    } as never);
    const basho = createBashoFixture({
      standings: new Map([["r2", { wins: 14, losses: 1, absences: 0 }]]),
    });
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(["r2" as Id]), builder);
    const impact = builder.build();
    const npcWrite = assertDefined(
      impact.entities?.heyaUpdates?.get("heya-npc" as Id),
      "npc write"
    );
    const phil = npcWrite.trainingPhilosophy as { intensityDrift?: number };
    // outcome write + yusho confirmation — well above the base rate
    expect((phil.intensityDrift ?? 0) > FEEDBACK_DRIFT_RATE).toBe(true);
  });
});
