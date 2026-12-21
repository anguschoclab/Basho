import { describe, expect, it } from "vitest";
import { projectPersonUranai } from "@/presenters/projections/uranaiProjections";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

describe("uranai presenter privacy", () => {
  it("exposes attributed chart labels and banded beliefs but never raw hidden values", () => {
    const world = makeMockWorld({ seed: "present-culture" });
    const person = createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 });
    world.personIdentities = new Map([["p", person]]);
    const dto = projectPersonUranai(world, "p", "h");
    expect(dto.birthDate).toEqual(person.birthDate);
    expect(typeof dto.bloodTypeVisibility).toBe("string");
    expect(dto.beliefBand).toMatch(/skeptical|casual|observant|devout|unknown/);
    expect(JSON.stringify(dto)).not.toContain(String(person.culturalProfile.ritualAffinity));
    expect(dto).not.toHaveProperty("culturalProfile");
  });

  it("keeps exact birth-time knowledge consultation-gated and projects only observer-safe readings", () => {
    const world = makeMockWorld({ seed: "present-culture" });
    const person = createPersonIdentity({ id: "p", seed: "s", birthYear: 1990 });
    expect(typeof person.birthTime).toBe("object");
    world.personIdentities = new Map([["p", person]]);
    const date = { year: 2026, month: 1, day: 3 };
    world.narrative.culture = {
      version: 1,
      heyas: {
        h: {
          readings: {
            r1: {
              actionKey: "r1",
              personId: "p",
              date,
              kind: "ritual",
              ritual: "omikuji",
              fortune: "kichi",
              sentiment: "auspicious",
              headline: "Omikuji: kichi",
              detail: "Blessing: steady effort attracts help from an unexpected senior.",
              directional: {
                favorableDirections: ["west"],
                cautionDirections: ["south"],
                annualCenter: 1,
                monthlyCenter: 2,
                centralNatalStarAnnual: false,
                centralNatalStarMonthly: false,
                journeys: [
                  {
                    origin: "Tokyo",
                    destination: "Osaka",
                    bearingDegrees: 259,
                    direction: "west",
                    verdict: "favorable",
                    annualVerdict: "favorable",
                    monthlyVerdict: "favorable",
                    malefics: [],
                  },
                ],
              },
            },
          },
        },
      },
    };

    const hidden = projectPersonUranai(world, "p", "h");
    expect(hidden.chartAvailability.fourPillars).toBe("partial");
    expect(JSON.stringify(hidden)).not.toContain(`${person.birthTime?.hour}`);
    expect(hidden.recentReadings).toHaveLength(1);
    expect(hidden.recentReadings[0].headline).toBe("Omikuji: kichi");
    expect(hidden.recentReadings[0]).not.toHaveProperty("birthTime");
    expect(hidden.recentReadings[0].directional?.journeys[0]?.destination).toBe("Osaka");

    world.narrative.culture.heyas.h.knowledge = {
      p: {
        bloodTypeKnown: true,
        birthTimeKnown: true,
        beliefBand: "observant",
        lastConsultedOn: date,
      },
    };
    const consulted = projectPersonUranai(world, "p", "h");
    expect(consulted.chartAvailability.fourPillars).toBe("complete");
    expect(consulted.bloodType).toBe(person.bloodType);
  });
});
