import { describe, expect, it } from "vitest";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { projectPersonUranai } from "@/presenters/projections/uranaiProjections";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

describe("canonical person sex for calendar traditions", () => {
  it("marks rikishi-generation identities male and leaves domestic personnel unspecified unless explicit", () => {
    expect(
      createPersonIdentity({
        id: "p-r",
        seed: "s",
        birthYear: 1990,
        birthplaceContext: "active_rikishi",
      }).sex
    ).toBe("male");
    expect(
      createPersonIdentity({
        id: "p-s",
        seed: "s",
        birthYear: 1970,
        birthplaceContext: "japan_domestic",
      }).sex
    ).toBe("unspecified");
    expect(createPersonIdentity({ id: "p-f", seed: "s", birthYear: 1970, sex: "female" }).sex).toBe(
      "female"
    );
  });

  it("projects a real yakudoshi band instead of always unknown for a rikishi person", () => {
    // Counted age 42 in 2026 for a man born in 1985: a major male yakudoshi year.
    const person = createPersonIdentity({
      id: "p-yaku",
      seed: "s",
      birthYear: 1985,
      birthDate: { year: 1985, month: 4, day: 10 },
      birthplaceContext: "active_rikishi",
    });
    const world = makeMockWorld({
      year: 2026,
      personIdentities: new Map([[person.id, person]]),
    });
    expect(projectPersonUranai(world, person.id).yakudoshiBand).toBe("main");
  });
});
