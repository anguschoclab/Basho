import { describe, it, expect } from "vitest";
import { toCareerDataDTO } from "@/presenters/rikishi/transformers/lineage";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

describe("Rikishi DTO Projection — weightJourney and oversleptBasho", () => {
  const world = makeMockWorld();

  it("projects weightJourney when present on rikishi", () => {
    const r = mockRikishi("r-wj", {
      weightJourney: {
        targetKg: 130,
        progressKg: 45,
        stalled: false,
        phases: ["bulking"],
      },
    });

    const dto = toCareerDataDTO(r, world);
    expect(assertDefined(dto.weightJourney).targetKg).toBe(130);
    expect(assertDefined(dto.weightJourney).progressKg).toBe(45);
    expect(assertDefined(dto.weightJourney).stalled).toBe(false);
    expect(assertDefined(dto.weightJourney).phases).toContain("bulking");
  });

  it("projects oversleptBasho when present on rikishi", () => {
    const r = mockRikishi("r-os", {
      oversleptBasho: {
        bashoName: "hatsu",
        day: 5,
        year: 2025,
      },
    });

    const dto = toCareerDataDTO(r, world);
    expect(assertDefined(dto.oversleptBasho).bashoName).toBe("hatsu");
    expect(assertDefined(dto.oversleptBasho).day).toBe(5);
    expect(assertDefined(dto.oversleptBasho).year).toBe(2025);
  });

  it("returns undefined for weightJourney and null for oversleptBasho when absent", () => {
    const r = mockRikishi("r-empty");

    const dto = toCareerDataDTO(r, world);
    expect(dto.weightJourney).toBeUndefined();
    expect(dto.oversleptBasho).toBeNull();
  });

  it("projects stalled weight journey correctly", () => {
    const r = mockRikishi("r-stalled", {
      weightJourney: {
        targetKg: 130,
        progressKg: 10,
        stalled: true,
        phases: ["bulking"],
      },
    });

    const dto = toCareerDataDTO(r, world);
    expect(assertDefined(dto.weightJourney).stalled).toBe(true);
  });
});
