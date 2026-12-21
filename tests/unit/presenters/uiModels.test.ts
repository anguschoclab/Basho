import { vi } from "vitest";
Object.assign(globalThis, { calculatePerceivedStats: vi.fn(() => ({ power: "Dominant" })) });
import { describe, it, expect } from "vitest";
import { projectHeya } from "@/presenters/projections/heyaUI";
import { projectRikishi } from "@/presenters/rikishi";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function makeMockWorld(seed: string): WorldState {
  const heyaId = "h1";
  const rikishiId = "r1";
  const rikishi = mockRikishi(rikishiId, { heyaId });
  const heya = mockHeya(heyaId, { rikishiIds: [rikishiId] });
  return MockFactory.createWorld({
    seed,
    playerHeyaId: heyaId,
    rikishi: new Map([[rikishiId, rikishi]]),
    heyas: new Map([[heyaId, heya]]),
  });
}

describe("UI Models Projections", () => {
  it("should project a Rikishi safely for the UI without leaking raw stats", () => {
    const world = makeMockWorld("test-uimodels");
    const rikishiId = Array.from(world.rikishi.keys())[0];
    const rikishi = world.rikishi.get(rikishiId);
    if (!rikishi) throw new Error("No rikishi found");

    // Mutate to set a specific raw value
    rikishi.stats.power = 85;

    const uiRikishi = projectRikishi(rikishi, world);

    // Verify raw power is NOT in the UI projection
    expect((uiRikishi as { power?: number }).power).toBeUndefined();

    // Verify it translates to a band correctly mapped in the struct —
    // power 85 lands in the "outstanding" band [75, 90)
    expect(uiRikishi.descriptor?.powerBand).toBe("outstanding");
    expect(uiRikishi.id).toBe(rikishiId);
    expect(uiRikishi.shikona).toBe(rikishi.shikona);
    // heyaName must resolve the rikishi's own heya, not just any string
    expect(uiRikishi.heyaName).toBe(world.heyas.get(rikishi.heyaId)?.name);
    expect(uiRikishi.rank).toBe(rikishi.rank);
  });

  it("should project a Heya safely for the UI", () => {
    const world = makeMockWorld("test-uimodels-heya");
    const heyaId = Array.from(world.heyas.keys())[0];
    const heya = world.heyas.get(heyaId);
    if (!heya) throw new Error("No heya found");

    const uiHeya = projectHeya(heya, world);

    expect(uiHeya.id).toBe(heyaId);
    expect(uiHeya.name).toBe(heya.name);
    expect(typeof uiHeya.oyakataName).toBe("string");
    expect(uiHeya.oyakataName.length).toBeGreaterThan(0);
    const expectedSize = Array.from(world.rikishi.values()).filter(
      (r) => r.heyaId === heyaId
    ).length;
    expect(uiHeya.rosterSize).toBe(expectedSize);
  });

  describe("Injury Modifiers", () => {
    it("should project injury modifiers when rikishi has a minor knee injury", () => {
      const world = makeMockWorld("test-inj-1");
      const rikishiId = Array.from(world.rikishi.keys())[0];
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) throw new Error("No rikishi found");

      rikishi.injured = true;
      rikishi.injuryStatus = {
        type: "sprain",
        severity: "minor",
        location: "knee",
        weeksRemaining: 1,
      };

      const uiRikishi = projectRikishi(rikishi, world);
      expect(uiRikishi.descriptor.injuryModifiers).toContain("taped_up");
    });

    it("should project injury modifiers when rikishi has a moderate back injury", () => {
      const world = makeMockWorld("test-inj-2");
      const rikishiId = Array.from(world.rikishi.keys())[0];
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) throw new Error("No rikishi found");

      rikishi.injured = true;
      rikishi.injuryStatus = {
        type: "strain",
        severity: "moderate",
        location: "back",
        weeksRemaining: 2,
      };

      const uiRikishi = projectRikishi(rikishi, world);
      expect(uiRikishi.descriptor.injuryModifiers).toContain("hampered");
    });

    it("should project taped_up modifier when severity is minor", () => {
      const world = makeMockWorld("test-inj-4");
      const rikishiId = Array.from(world.rikishi.keys())[0];
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) throw new Error("No rikishi found");

      rikishi.injured = true;
      rikishi.injuryStatus = {
        type: "sprain",
        severity: "minor",
        location: "ankle",
        weeksRemaining: 1,
      };

      const uiRikishi = projectRikishi(rikishi, world);
      expect(uiRikishi.descriptor.injuryModifiers).toContain("taped_up");
    });

    it("should project taped_up modifier when severity is minor (low end)", () => {
      const world = makeMockWorld("test-inj-5");
      const rikishiId = Array.from(world.rikishi.keys())[0];
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) throw new Error("No rikishi found");

      rikishi.injured = true;
      rikishi.injuryStatus = {
        type: "contusion",
        severity: "minor",
        location: "rib",
        weeksRemaining: 1,
      };

      const uiRikishi = projectRikishi(rikishi, world);
      expect(uiRikishi.descriptor.injuryModifiers).toContain("taped_up");
    });

    it("should not project injury modifiers when rikishi is healthy", () => {
      const world = makeMockWorld("test-inj-3");
      const rikishiId = Array.from(world.rikishi.keys())[0];
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) throw new Error("No rikishi found");

      rikishi.injured = false;
      rikishi.injuryStatus = undefined;

      const uiRikishi = projectRikishi(rikishi, world);
      expect(uiRikishi.descriptor.injuryModifiers).toEqual([]);
    });
  });
});
