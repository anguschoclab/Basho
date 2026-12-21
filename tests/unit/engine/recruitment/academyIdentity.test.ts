import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { generateYearlyIntake, promoteIntake } from "@/engine/recruitment/YouthAcademyService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

describe("youth academy person identity", () => {
  it("mints identity at intake and carries it unchanged into promotion", () => {
    const heya = mockHeya("h-academy", {
      rikishiIds: [],
      youthAcademy: {
        level: 1,
        prospects: [],
        totalGraduated: 0,
        budget: 0,
        staff: [],
        lastIntakeYear: 0,
      },
    });
    let world = MockFactory.createWorld({
      seed: "academy-id",
      year: 2026,
      heyas: new Map([["h-academy", heya]]),
    });
    world = resolveImpacts(world, [generateYearlyIntake(world, "h-academy")]);
    const prospect = world.heyas.get("h-academy")?.youthAcademy?.prospects[0];
    expect(prospect?.personId).toBeTruthy();
    const person = world.personIdentities?.get(prospect!.personId!);
    expect(person?.birthDate.year).toBe(2026 - prospect!.age);
    world = resolveImpacts(world, [promoteIntake(world, "h-academy", prospect!.id)]);
    const rikishi = world.rikishi.get(prospect!.id);
    expect(rikishi?.personId).toBe(prospect!.personId);
    expect(rikishi?.birthYear).toBe(person?.birthDate.year);
    expect(rikishi?.birthMonth).toBe(person?.birthDate.month);
    expect(rikishi?.birthDay).toBe(person?.birthDate.day);
    expect(rikishi?.origin).toBe(prospect?.region);
  });
});
