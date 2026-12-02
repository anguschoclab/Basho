import { describe, expect, it } from "vitest";
import {
  activeRikishiBirthplaceTable,
  legacyPersonnelForeignWeights,
  totalActiveJapaneseWeight,
  totalActiveForeignWeight,
} from "@/engine/generation/birthplaceDistribution";

describe("real-world sumo birthplace distribution data", () => {
  it("matches the 2026 active all-division census totals", () => {
    expect(totalActiveJapaneseWeight()).toBe(575);
    expect(totalActiveForeignWeight()).toBe(28);
    expect(activeRikishiBirthplaceTable.filter((x) => x.country === "Japan")).toHaveLength(47);
    expect(activeRikishiBirthplaceTable.find((x) => x.region === "Tokyo")?.weight).toBe(48);
    expect(activeRikishiBirthplaceTable.find((x) => x.region === "Fukui")?.weight).toBe(1);
    expect(activeRikishiBirthplaceTable.find((x) => x.country === "Mongolia")?.weight).toBe(21);
    expect(activeRikishiBirthplaceTable.find((x) => x.country === "Ukraine")?.weight).toBe(2);
  });

  it("preserves Hawaii as an explicit legacy pipeline rather than generic United States noise", () => {
    const hawaii = legacyPersonnelForeignWeights().find((x) => x.region === "Hawaii");
    expect(hawaii).toBeDefined();
    expect(hawaii?.city).toBe("Honolulu");
    expect((hawaii?.weight ?? 0)).toBeGreaterThanOrEqual(25);
  });
});
