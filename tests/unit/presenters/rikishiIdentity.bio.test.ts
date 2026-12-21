import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { toIdentityDTO } from "@/presenters/rikishi/transformers/identity";

describe("rikishi identity bio projection", () => {
  it("surfaces canonical birthdate and public birthplace facts without calculation-only data", () => {
    const person = createPersonIdentity({ id: "p-1", seed: "bio", birthYear: 1998 });
    const withPlace = {
      ...person,
      birthDate: { year: 1998, month: 7, day: 14 },
      birthPlace: {
        country: "United States",
        region: "Hawaii",
        city: "Honolulu",
        latitude: 21.3099,
        longitude: -157.8581,
        timeZoneOffsetMinutes: -600,
        precision: "city" as const,
      },
    };
    const rikishi = mockRikishi("r-1", { personId: "p-1", origin: "United States" });
    const world = MockFactory.createWorld({
      rikishi: new Map([["r-1", rikishi]]),
      personIdentities: new Map([["p-1", withPlace]]),
    });
    const dto = toIdentityDTO(rikishi, world);
    expect(dto.birthDateLabel).toBe("1998-07-14");
    expect(dto.birthplaceLabel).toBe("Honolulu, Hawaii, United States");
    expect(dto.birthplacePrecision).toBe("city");
    expect(JSON.stringify(dto)).not.toContain("timeZoneOffsetMinutes");
    expect(JSON.stringify(dto)).not.toContain("latitude");
    expect(JSON.stringify(dto)).not.toContain("birthTime");
  });

  it("falls back to legacy birth fields and public origin when no canonical person exists", () => {
    const rikishi = mockRikishi("r-legacy", {
      origin: "Aomori",
      birthYear: 1990,
      birthMonth: 2,
      birthDay: 3,
    });
    const world = MockFactory.createWorld({ rikishi: new Map([["r-legacy", rikishi]]) });
    const dto = toIdentityDTO(rikishi, world);
    expect(dto.birthDateLabel).toBe("1990-02-03");
    expect(dto.birthplaceLabel).toBe("Aomori");
  });
});
