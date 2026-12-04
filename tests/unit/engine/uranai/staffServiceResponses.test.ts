import { it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { tickStaffWeek } from "@/engine/economy/staff";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";

it("staff service completion writes bounded social responses for staff and rikishi", () => {
  const rikishi = MockFactory.createRikishi("r1", { heyaId: "h1", personId: "p-r1" });
  const staff = { id: "st1", personId: "p-st1", careerPhase: "established", fatigue: 10, morale: 60 } as never;
  const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1"], staffIds: ["st1"] });
  const world = MockFactory.createWorld({
    seed: "staff-u20",
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([["r1", rikishi]]),
    year: 2026,
  });
  (world as { staff?: Map<string, unknown> }).staff = new Map([["st1", staff]]);
  world.personIdentities = new Map([
    ["p-r1", createPersonIdentity({ id: "p-r1", seed: "staff-u20", birthYear: 2000, sex: "male" })],
    ["p-st1", createPersonIdentity({ id: "p-st1", seed: "staff-u20", birthYear: 1975, sex: "male" })],
  ]);
  world.culture = { heyas: {} } as never;

  const impact = tickStaffWeek(world);
  const patch = impact.culturePatches?.get("h1");
  expect(patch, "staff tick must emit culture patches for the heya").toBeDefined();
  const effects = patch?.activeEffects ?? {};
  expect(Object.keys(effects)).toContain("p-r1");
  expect(Object.keys(effects)).toContain("p-st1");
  // Folklore-only: objective channels stay neutral.
  expect(effects["p-r1"].boutEfficiency).toBe(1);
  expect(effects["p-r1"].trainingMultiplier).toBe(1);
  expect(Math.abs(effects["p-r1"].socialResponse ?? 0)).toBeLessThanOrEqual(3);
  // Familiarity keyed per staff–rikishi pair, incremented once this week.
  const fam = patch?.interactionFamiliarity ?? {};
  expect(Object.values(fam)).toContain(1);
});

it("retired staff and staff without personId produce no responses", () => {
  const rikishi = MockFactory.createRikishi("r1", { heyaId: "h1", personId: "p-r1" });
  const retired = { id: "st1", personId: "p-st1", careerPhase: "retired", fatigue: 0, morale: 50 } as never;
  const heya = MockFactory.createHeya("h1", { rikishiIds: ["r1"], staffIds: ["st1"] });
  const world = MockFactory.createWorld({
    seed: "staff-u20-b",
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([["r1", rikishi]]),
    year: 2026,
  });
  (world as { staff?: Map<string, unknown> }).staff = new Map([["st1", retired]]);
  world.personIdentities = new Map([
    ["p-r1", createPersonIdentity({ id: "p-r1", seed: "staff-u20-b", birthYear: 2000, sex: "male" })],
  ]);
  world.culture = { heyas: {} } as never;
  const impact = tickStaffWeek(world);
  expect(impact.culturePatches?.get("h1")).toBeUndefined();
});
