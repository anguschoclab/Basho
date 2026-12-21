import { it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { tickStaffWeek } from "@/engine/economy/staff";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { assertDefined } from "@tests/helpers/assertions";

it("staff service completion writes bounded social responses for staff and rikishi", () => {
  const rikishi = mockRikishi("r1", { heyaId: "h1", personId: "p-r1" });
  const staff = MockFactory.createStaff("st1", {
    personId: "p-st1",
    careerPhase: "established",
    fatigue: 10,
    morale: 60,
  });
  const heya = mockHeya("h1", { rikishiIds: ["r1"], staffIds: ["st1"] });
  const world = makeMockWorld({
    seed: "staff-u20",
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([["r1", rikishi]]),
    year: 2026,
  });
  (world as { staff?: Map<string, unknown> }).staff = new Map([["st1", staff]]);
  world.personIdentities = new Map([
    ["p-r1", createPersonIdentity({ id: "p-r1", seed: "staff-u20", birthYear: 2000, sex: "male" })],
    [
      "p-st1",
      createPersonIdentity({ id: "p-st1", seed: "staff-u20", birthYear: 1975, sex: "male" }),
    ],
  ]);
  world.narrative.culture = { version: 1, heyas: {} };

  const impact = tickStaffWeek(world);
  const patch = impact.culturePatches?.get("h1");
  const effects = assertDefined(patch, "staff tick must emit culture patches for the heya").activeEffects ?? {};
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
  const rikishi = mockRikishi("r1", { heyaId: "h1", personId: "p-r1" });
  const retired = MockFactory.createStaff("st1", {
    personId: "p-st1",
    careerPhase: "retired",
    fatigue: 0,
    morale: 50,
  });
  const heya = mockHeya("h1", { rikishiIds: ["r1"], staffIds: ["st1"] });
  const world = makeMockWorld({
    seed: "staff-u20-b",
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([["r1", rikishi]]),
    year: 2026,
  });
  (world as { staff?: Map<string, unknown> }).staff = new Map([["st1", retired]]);
  world.personIdentities = new Map([
    [
      "p-r1",
      createPersonIdentity({ id: "p-r1", seed: "staff-u20-b", birthYear: 2000, sex: "male" }),
    ],
  ]);
  world.narrative.culture = { version: 1, heyas: {} };
  const impact = tickStaffWeek(world);
  expect(impact.culturePatches?.get("h1")).toBeUndefined();
});

import {
  queueStaffServiceResponses,
  interactionResponseDelta,
} from "@/engine/uranai/interactionResponses";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { scoreAishoCompatibility } from "@/engine/uranai/compatibility";

it("cohort influence accumulates across all served rikishi — not just the last pair", () => {
  // Regression pin for the overwrite bug: the per-pair loop previously re-read
  // the base effect from culture on every iteration, so only the final pair's
  // scaled contribution survived. The documented design is cohort-scaled
  // ACCUMULATION: each pair contributes delta/rosterSize, summing to roughly
  // one interaction's influence across the whole cohort.
  const r1 = mockRikishi("r1", { heyaId: "h1", personId: "p-r1" });
  const r2 = mockRikishi("r2", { heyaId: "h1", personId: "p-r2" });
  const staff = MockFactory.createStaff("st1", {
    personId: "p-st1",
    careerPhase: "established",
    fatigue: 10,
    morale: 60,
  });
  const heya = mockHeya("h1", { rikishiIds: ["r1", "r2"], staffIds: ["st1"] });
  const world = makeMockWorld({
    seed: "staff-accum",
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([
      ["r1", r1],
      ["r2", r2],
    ]),
    year: 2026,
  });
  (world as { staff?: Map<string, unknown> }).staff = new Map([["st1", staff]]);
  world.personIdentities = new Map([
    [
      "p-r1",
      createPersonIdentity({ id: "p-r1", seed: "staff-accum", birthYear: 2000, sex: "male" }),
    ],
    [
      "p-r2",
      createPersonIdentity({ id: "p-r2", seed: "staff-accum-b", birthYear: 1999, sex: "male" }),
    ],
    [
      "p-st1",
      createPersonIdentity({ id: "p-st1", seed: "staff-accum", birthYear: 1975, sex: "male" }),
    ],
  ]);
  world.narrative.culture = { version: 1, heyas: {} };

  const builder = createImpactBuilder("test");
  queueStaffServiceResponses(builder, world, "h1");
  const effects = builder.build().culturePatches?.get("h1")?.activeEffects ?? {};
  const staffEffect = assertDefined(effects["p-st1"]);

  // Expected accumulation: sum of both pairs' scaled contributions.
  const stIdentity = world.personIdentities.get("p-st1")!;
  const scale = 1 / 2; // roster of 2
  let expectedSum = 0;
  for (const pid of ["p-r1", "p-r2"]) {
    const compat = scoreAishoCompatibility(stIdentity, world.personIdentities.get(pid)!);
    const adjust =
      {
        栄: 0.15,
        親: 0.12,
        友: 0.1,
        成: 0.05,
        安: 0.03,
        命: 0,
        業: 0,
        胎: 0,
        衰: -0.08,
        危: -0.12,
        壊: -0.15,
      }[compat.ab.role] ?? 0;
    expectedSum += interactionResponseDelta(compat.score, adjust, 0) * scale;
  }
  const expected = Math.max(-3, Math.min(3, Math.round(expectedSum * 100) / 100));
  // The buggy last-write-wins value would be only the second pair's share.
  expect(Math.abs(staffEffect.socialResponse - expected)).toBeLessThan(0.02);
  // And materially different from single-pair share when both pulls align.
  const singleShare = expectedSum / 2;
  if (Math.abs(expectedSum) > Math.abs(singleShare) * 1.3) {
    expect(Math.abs(staffEffect.socialResponse)).toBeGreaterThan(Math.abs(singleShare) * 1.3);
  }
});
