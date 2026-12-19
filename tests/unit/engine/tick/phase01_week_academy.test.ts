import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { phase01_week_academy } from "@/engine/tick/phases/phase01_week_academy";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { YouthProspect } from "@/engine/types/academy";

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
    const ceilinged = MockFactory.createProspect("p1", { currentAbility: 60, potential: 60 });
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
    const agedOut = MockFactory.createProspect("p1", {
      currentAbility: 30,
      potential: 60,
      age: 16,
    });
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
    const young = MockFactory.createProspect("p1", { currentAbility: 30, potential: 60, age: 16 });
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
    const ceilinged = MockFactory.createProspect("p1", { currentAbility: 60, potential: 60 });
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
  it("does not graduate into a stable already at its roster target (demand coupling)", () => {
    // Un-gated graduation injected ~40-70/yr demand-insensitively and
    // displaced the vacancy recruitment loop — academies must substitute
    // for intake in thin stables, not inflate full ones.
    const ceilinged = MockFactory.createProspect("p1", { currentAbility: 60, potential: 60 });
    const heya = MockFactory.createHeya("h-npc", {
      rikishiIds: ["x1", "x2"],
      rosterTarget: 2,
      youthAcademy: {
        level: 1,
        prospects: [ceilinged],
        totalGraduated: 0,
        budget: 0,
        staff: [],
        lastIntakeYear: 2026,
      },
    });
    const world = MockFactory.createWorld({
      seed: "academy-noheadroom",
      year: 2027,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeUndefined();
    expect(resolved.heyas.get("h-npc")?.youthAcademy?.prospects).toHaveLength(1);
  });

  it("washes out an aging-out prospect when the stable has no headroom", () => {
    // Enrolled at 16 in 2026; effective age 20 by 2030 — no roster room,
    // so he leaves the sport instead of debuting.
    const agingOut = MockFactory.createProspect("p1", { currentAbility: 30, potential: 60, age: 16 });
    const heya = MockFactory.createHeya("h-npc", {
      rikishiIds: ["x1", "x2"],
      rosterTarget: 2,
      youthAcademy: {
        level: 1,
        prospects: [agingOut],
        totalGraduated: 0,
        budget: 0,
        staff: [],
        lastIntakeYear: 2026,
      },
    });
    const world = MockFactory.createWorld({
      seed: "academy-washout",
      year: 2030,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeUndefined();
    expect(resolved.heyas.get("h-npc")?.youthAcademy?.prospects).toHaveLength(0);
    expect(resolved.heyas.get("h-npc")?.youthAcademy?.totalGraduated).toBe(0);
  });

  it("graduates into a thin stable below target — academy substitutes for vacancy intake", () => {
    const ceilinged = MockFactory.createProspect("p1", { currentAbility: 60, potential: 60 });
    const heya = MockFactory.createHeya("h-npc", {
      rikishiIds: ["x1"],
      rosterTarget: 13,
      youthAcademy: {
        level: 1,
        prospects: [ceilinged],
        totalGraduated: 0,
        budget: 0,
        staff: [],
        lastIntakeYear: 2026,
      },
    });
    const world = MockFactory.createWorld({
      seed: "academy-thin",
      year: 2027,
      playerHeyaId: "h-player",
      heyas: new Map([["h-npc", heya]]),
    });

    const resolved = resolveImpacts(world, [phase01_week_academy(world)]);

    expect(resolved.rikishi.get("p1")).toBeDefined();
  });
});

