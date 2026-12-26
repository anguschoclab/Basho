import { describe, it, expect, beforeEach, vi } from "vitest";
import { phase01_week_npc_ai } from "@/engine/tick/phases/phase01_week_npc_ai";
import * as PersonaService from "@/engine/npc/personas/NPCPersonaService";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture, mockPerceptionSnapshot } from "@tests/helpers/utils/factoryCore";
import type { Id } from "@/engine/types/common";
import type { Rikishi } from "@/engine/types/rikishi";
import type { SparringState } from "@/engine/types/training";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { CombatArchetype } from "@/engine/types/combat";
import type { Oyakata } from "@/engine/types/oyakata";
import { assertDefined } from "@tests/helpers/assertions";

vi.mock("@/engine/npc/personas/NPCPersonaService", () => ({
  getManagerPersona: vi.fn(),
  ensurePersonaForOyakata: vi.fn((_world: unknown, oyakata: Oyakata) => ({
    managerFlags: { welfareHawk: false, disciplineHawk: false, publicityHawk: false, nepotist: false },
    ...oyakata,
  })),
}));

const basePersona: import("@/engine/npc/personas/NPCPersonaService").NPCPersona = {
  perception: mockPerceptionSnapshot({
    moraleBand: "neutral",
    runwayBand: "comfortable",
    rosterSize: 5,
    rosterStrengthBand: "competitive",
    welfareRiskBand: "safe",
    rikishiPerceptions: [],
  }),
  riskAppetite: 0.5,
  welfareDiscipline: 0.5,
  mood: "content",
  archetype: "traditionalist",
  traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  quirks: [],
  flags: { welfareHawk: false, disciplineHawk: false, publicityHawk: false, nepotist: false },
  styleBias: "neutral",
};

describe("NPC Sparring Pair Assignment", () => {
  const heyaId = "heya-spar-1" as Id;
  const oyakataId = "oyakata-spar-1" as Id;
  let world: ReturnType<typeof createWorldFixture>;
  let heya: ReturnType<typeof createHeyaFixture>;
  let oyakata: ReturnType<typeof createOyakataFixture>;

  beforeEach(() => {
    vi.mocked(PersonaService.getManagerPersona).mockReturnValue(basePersona);
    vi.mocked(PersonaService.ensurePersonaForOyakata).mockReturnValue({
      quirks: [],
      managerFlags: { welfareHawk: false, disciplineHawk: false, publicityHawk: false, nepotist: false },
    });
    world = createWorldFixture({ week: 1, year: 1990 });
    heya = createHeyaFixture(heyaId, { oyakataId });
    oyakata = createOyakataFixture(oyakataId, { heyaId, archetype: "traditionalist" });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
    world.playerHeyaId = "player-heya";
  });

  function makeRikishi(id: string, arch: CombatArchetype, overrides: Partial<Rikishi> = {}): Rikishi {
    return createRikishiFixture(id, {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      combatProfile: {
        archetype: arch,
        familyPreferences: { push: 10, belt: 0, trick: 0, speed: 0 },
        preferredGrip: "none",
        preferredGripDepth: "standard",
        statModifiers: {},
        counterFamily: "push",
        archetypeBehavior: {
          tachiaiSpeedBonus: 0,
          lateralMovementBonus: 0,
          edgeEscapeBonus: 0,
          beltTorqueBonus: 0,
          pushVelocityBonus: 0,
        },
      },
      ...overrides,
    });
  }

  it("assigns sparring pairs for NPC heya with 2+ eligible rikishi", () => {
    const r1 = makeRikishi("spar-r1", "oshi");
    const r2 = makeRikishi("spar-r2", "yotsu");
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    heya.rikishiIds = ["spar-r1", "spar-r2"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    const pairKeys = Object.keys(assertDefined(sparringState).pairs);
    expect(pairKeys.length).toBe(1);
  });

  it("prefers friction chemistry (push vs tech archetype) when pairing", () => {
    const r1 = makeRikishi("spar-r1", "oshi");
    const r2 = makeRikishi("spar-r2", "yotsu");
    const r3 = makeRikishi("spar-r3", "oshi");
    const r4 = makeRikishi("spar-r4", "yotsu");
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    world.rikishi.set("spar-r3", r3);
    world.rikishi.set("spar-r4", r4);
    heya.rikishiIds = ["spar-r1", "spar-r2", "spar-r3", "spar-r4"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    const pairs = Object.values(assertDefined(sparringState).pairs);
    expect(pairs.length).toBe(2);

    // Each pair should have friction chemistry (oshi vs yotsu)
    for (const pair of pairs) {
      expect(pair.chemistry).toBe("friction");
    }
  });

  it("does not assign pairs for rikishi already in existing pairs", () => {
    const r1 = makeRikishi("spar-r1", "oshi");
    const r2 = makeRikishi("spar-r2", "yotsu");
    const r3 = makeRikishi("spar-r3", "oshi");
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    world.rikishi.set("spar-r3", r3);
    heya.rikishiIds = ["spar-r1", "spar-r2", "spar-r3"];

    // Pre-assign r1+r2 as a pair
    const existingState: SparringState = {
      heyaId,
      pairs: {
        "spar-r1|spar-r2": {
          key: "spar-r1|spar-r2",
          aId: "spar-r1",
          bId: "spar-r2",
          chemistry: "friction",
          weeksActive: 3,
          establishedWeek: 1,
        },
      },
    };
    world.training.sparringPairs = new Map([[heyaId, existingState]]);

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    const pairKeys = Object.keys(assertDefined(sparringState).pairs);
    // r1 and r2 are already paired; r3 is alone — no new pair should be created
    expect(pairKeys.length).toBe(1);
    expect(pairKeys).toContain("spar-r1|spar-r2");
  });

  it("does not assign pairs for injured or retired rikishi", () => {
    const r1 = makeRikishi("spar-r1", "oshi", { injured: true });
    const r2 = makeRikishi("spar-r2", "yotsu");
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    heya.rikishiIds = ["spar-r1", "spar-r2"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    // r1 is injured, r2 alone — no pairs
    expect(sparringState).toBeUndefined();
  });

  it("does not assign pairs for player heya", () => {
    const playerHeyaId = "player-heya" as Id;
    const playerOyakataId = "player-oyakata" as Id;
    const playerHeya = createHeyaFixture(playerHeyaId, { oyakataId: playerOyakataId });
    const playerOyakata = createOyakataFixture(playerOyakataId, {
      heyaId: playerHeyaId,
      archetype: "traditionalist",
    });
    world.heyas.set(playerHeyaId, playerHeya);
    world.oyakata.set(playerOyakataId, playerOyakata);
    world.playerHeyaId = playerHeyaId;

    const r1 = makeRikishi("spar-r1", "oshi", { heyaId: playerHeyaId });
    const r2 = makeRikishi("spar-r2", "yotsu", { heyaId: playerHeyaId });
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    playerHeya.rikishiIds = ["spar-r1", "spar-r2"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(playerHeyaId);
    expect(sparringState).toBeUndefined();
  });

  it("assigns no pairs when fewer than 2 eligible rikishi available", () => {
    const r1 = makeRikishi("spar-r1", "oshi");
    world.rikishi.set("spar-r1", r1);
    heya.rikishiIds = ["spar-r1"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    expect(sparringState).toBeUndefined();
  });

  it("handles odd number of rikishi (one left unpaired)", () => {
    const r1 = makeRikishi("spar-r1", "oshi");
    const r2 = makeRikishi("spar-r2", "yotsu");
    const r3 = makeRikishi("spar-r3", "oshi");
    world.rikishi.set("spar-r1", r1);
    world.rikishi.set("spar-r2", r2);
    world.rikishi.set("spar-r3", r3);
    heya.rikishiIds = ["spar-r1", "spar-r2", "spar-r3"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const sparringState = updatedWorld.training.sparringPairs?.get(heyaId);
    const pairKeys = Object.keys(assertDefined(sparringState).pairs);
    expect(pairKeys.length).toBe(1); // Only one pair, one rikishi left out
  });

  it("assigns pairs for EVERY NPC heya in the same week (no stale-base overwrite)", () => {
    // V17-F16: maybeAssignNPCSparringPairs ran per-heya against the ORIGINAL
    // base world and wrote the whole sparringPairs field — last write won, so
    // only the final heya's assignments survived.
    const heyaBId = "heya-spar-2" as Id;
    const oyakataBId = "oyakata-spar-2" as Id;
    const heyaB = createHeyaFixture(heyaBId, { oyakataId: oyakataBId });
    const oyakataB = createOyakataFixture(oyakataBId, {
      heyaId: heyaBId,
      archetype: "traditionalist",
    });
    world.heyas.set(heyaBId, heyaB);
    world.oyakata.set(oyakataBId, oyakataB);

    // Two eligible rikishi per heya.
    const a1 = makeRikishi("multi-a1", "oshi");
    const a2 = makeRikishi("multi-a2", "yotsu");
    const b1 = makeRikishi("multi-b1", "oshi", { heyaId: heyaBId });
    const b2 = makeRikishi("multi-b2", "yotsu", { heyaId: heyaBId });
    world.rikishi.set("multi-a1", a1);
    world.rikishi.set("multi-a2", a2);
    world.rikishi.set("multi-b1", b1);
    world.rikishi.set("multi-b2", b2);
    heya.rikishiIds = ["multi-a1", "multi-a2"];
    heyaB.rikishiIds = ["multi-b1", "multi-b2"];

    const impact = phase01_week_npc_ai(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const stateA = updatedWorld.training.sparringPairs?.get(heyaId);
    const stateB = updatedWorld.training.sparringPairs?.get(heyaBId);
    expect(Object.keys(assertDefined(stateA).pairs).length).toBe(1);
    expect(Object.keys(assertDefined(stateB).pairs).length).toBe(1);
  });
});
