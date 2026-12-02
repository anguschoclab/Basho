import { describe, expect, it } from "vitest";
import { projectPersonUranai } from "@/presenters/projections/uranaiProjections";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

describe("uranai presenter privacy", () => {
  it("exposes attributed chart labels and banded beliefs but never raw hidden values", () => {
    const world = MockFactory.createWorld({ seed: "present-culture" });
    const person = createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 });
    world.personIdentities = new Map([["p", person]]);
    const dto = projectPersonUranai(world, "p", "h");
    expect(dto.birthDate).toEqual(person.birthDate);
    expect(dto.bloodTypeVisibility).toBeDefined();
    expect(dto.beliefBand).toMatch(/skeptical|casual|observant|devout|unknown/);
    expect(JSON.stringify(dto)).not.toContain(String(person.culturalProfile.ritualAffinity));
    expect(dto).not.toHaveProperty("culturalProfile");
  });
});
