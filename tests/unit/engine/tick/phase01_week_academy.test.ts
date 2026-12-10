import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { phase01_week_academy } from "@/engine/tick/phases/phase01_week_academy";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { YouthProspect } from "@/engine/types/academy";

function makeProspect(id: string, overrides: Partial<YouthProspect> = {}): YouthProspect {
  return {
    id,
    shikona: `Prospect ${id}`,
    age: 16,
    region: "Japan",
    potential: 60,
    currentAbility: 30,
    developmentPoints: 0,
    enrolledAtYear: 2026,
    enrolledAtWeek: 1,
    developmentHistory: [],
    ...overrides,
  };
}

function heyaWithAcademy(id: string, prospects: YouthProspect[]) {
  return MockFactory.createHeya(id, {
    rikishiIds: [],
    youthAcademy: {
      level: 1,
      prospects,
      totalGraduated: 0,
      budget: 0,
      staff: [],
      lastIntakeYear: 2026,
    },
  });
}

describe("phase01_week_academy — NPC auto-graduation", () => {
  it("promotes a ceilinged NPC prospect (parity: academy grads were zero)", () => {
    const ceilinged = makeProspect("p1", { currentAbility: 60, potential: 60 });
    const heya = heyaWithAcademy("h-npc", [ceilinged]);
    const world = MockFactory.createWorld({
      seed: "academy-autograd",
      year: 2027,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeDefined();
    expect(resolved.rikishi.get("p1")?.heyaId).toBe("h-npc");
    const academy = resolved.heyas.get("h-npc")?.youthAcademy;
    expect(academy?.prospects.find((p) => p.id === "p1")).toBeUndefined();
    expect(academy?.totalGraduated).toBe(1);
  });

  it("promotes an aged-out NPC prospect even below potential", () => {
    // Enrolled at 16 in 2026; by 2030 effective age is 20 — the ageout trigger.
    const agedOut = makeProspect("p1", { currentAbility: 30, potential: 60, age: 16 });
    const heya = heyaWithAcademy("h-npc", [agedOut]);
    const world = MockFactory.createWorld({
      seed: "academy-ageout",
      year: 2030,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeDefined();
  });

  it("keeps an underdeveloped young prospect in the academy", () => {
    const young = makeProspect("p1", { currentAbility: 30, potential: 60, age: 16 });
    const heya = heyaWithAcademy("h-npc", [young]);
    const world = MockFactory.createWorld({
      seed: "academy-young",
      year: 2027,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeUndefined();
    expect(resolved.heyas.get("h-npc")?.youthAcademy?.prospects).toHaveLength(1);
  });

  it("never auto-graduates the player heya — manual control is the player's decision", () => {
    const ceilinged = makeProspect("p1", { currentAbility: 60, potential: 60 });
    const heya = heyaWithAcademy("h-player", [ceilinged]);
    const world = MockFactory.createWorld({
      seed: "academy-player",
      year: 2027,
      playerHeyaId: "h-player",
      heyas: new Map([["h-player", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeUndefined();
    expect(resolved.heyas.get("h-player")?.youthAcademy?.prospects).toHaveLength(1);
  });
});
