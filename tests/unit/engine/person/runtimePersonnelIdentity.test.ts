import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { refreshStaffCandidatePool, hireStaffCandidate } from "@/engine/economy/staffPosts";
import { hireAcademyStaff } from "@/engine/recruitment/YouthAcademyService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

describe("runtime personnel person identity", () => {
  it("mints identities for monthly staff candidates and preserves them when hired", () => {
    let world = MockFactory.createWorld({ seed: "staff-identity", year: 2026 });
    const heya = MockFactory.createHeya("h-staff", { funds: 10_000_000 });
    world.heyas.set("h-staff", heya);
    world = resolveImpacts(world, [refreshStaffCandidatePool(world)]);
    const candidate = world.recruitment.staffCandidatePool?.[0];
    expect(candidate?.personId).toBeTruthy();
    expect(world.personIdentities?.has(candidate!.personId!)).toBe(true);

    world = resolveImpacts(world, [hireStaffCandidate(world, "h-staff", candidate!.id)]);
    const hired = Array.from(world.staff.values()).find((s) => s.name === candidate!.name);
    expect(hired).toBeDefined();
    expect(hired?.personId).toBe(candidate!.personId);
    expect(world.personIdentities?.get(candidate!.personId!)?.birthDate.year).toBe(
      2026 - candidate!.age
    );
  });

  it("mints canonical identity when hiring a named academy coach", () => {
    const heya = MockFactory.createHeya("h-academy-staff", {
      funds: 10_000_000,
      youthAcademy: {
        level: 2,
        prospects: [],
        totalGraduated: 0,
        budget: 0,
        staff: [],
        lastIntakeYear: 0,
      },
    });
    let world = MockFactory.createWorld({
      seed: "academy-staff-id",
      heyas: new Map([["h-academy-staff", heya]]),
    });
    world = resolveImpacts(world, [hireAcademyStaff(world, "h-academy-staff", "technique")]);
    const coach = world.heyas.get("h-academy-staff")?.youthAcademy?.staff[0];
    expect(coach?.personId).toBeTruthy();
    const person = world.personIdentities?.get(coach!.personId!);
    expect(person).toBeDefined();
    expect(person?.birthDate.year).toBe(world.year - coach!.age!);
    expect(person?.birthPlace.country).toBe("Japan");
  });
});
