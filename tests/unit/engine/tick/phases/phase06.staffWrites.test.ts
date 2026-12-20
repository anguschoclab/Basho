/**
 * phase06 yearly-boundary staff writes — granular per-entity extinction (test-first RED).
 *
 * T-06 + T-11 of the §3 wave. ageStaff currently writes the WHOLE staff map
 * through `worldFields.staff` — last-write-wins across the batch, so any
 * same-batch per-staff writer (contract progression, wage reviews, staff
 * events) is clobbered or clobbers. The extinction: per-entity
 * `updateStaff(id, { age, yearsAtBeya, careerPhase })` writes that compose
 * under deep batch union.
 */
import { describe, expect, it } from "vitest";
import { phase06_yearly_boundary } from "@/engine/tick/phases/phase06_yearly_boundary";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { WorldState } from "@/engine/types/world";

function yearBoundaryWorld(seed: string): WorldState {
  const world = generateInitialWorld(seed);
  const heyaId = [...world.heyas.keys()][0] ?? "heya-1";
  const staff = new Map(world.staff ?? []);
  staff.set("staff-alpha", MockFactory.createStaff("staff-alpha", { heyaId, age: 31, yearsAtBeya: 4 }));
  staff.set("staff-beta", MockFactory.createStaff("staff-beta", { heyaId, age: 46, yearsAtBeya: 9 }));
  return {
    ...world,
    staff,
    transientContext: {
      ...world.transientContext,
      boundaries: { monthBoundary: true, yearBoundary: true },
      pendingMonthBoundary: true,
      pendingYearBoundary: true,
    },
  } as WorldState;
}

describe("phase06 staff aging — per-entity writes (T-11 integration pin)", () => {
  it("the phase impact carries staffUpdates entity entries, not a worldFields.staff whole-map write", () => {
    const world = yearBoundaryWorld("staff-granular-seed-001");
    const impact = phase06_yearly_boundary(world);

    expect(
      Object.keys(impact.worldFields ?? {}),
      "whole-collection staff worldField writes are extinct — use per-entity staffUpdates"
    ).not.toContain("staff");
    expect(impact.entities?.staffUpdates?.size).toBeGreaterThan(0);
  });

  it("staff entity updates carry the aged values", () => {
    const world = yearBoundaryWorld("staff-granular-seed-002");
    const [firstId, before] = [...(world.staff ?? new Map()).entries()][0] ?? [];
    if (!firstId || !before) throw new Error("fixture seeds two staff members");

    const impact = phase06_yearly_boundary(world);
    const patch = impact.entities?.staffUpdates?.get(firstId) as
      | { age?: number; yearsAtBeya?: number }
      | undefined;
    expect(patch?.age).toBe(before.age + 1);
    expect(patch?.yearsAtBeya).toBe(before.yearsAtBeya + 1);
  });
});

describe("phase06 staff aging composes with same-batch staff writers (T-06 regression pin)", () => {
  it("a second updateStaff writer (contract progression shape) composes with aging after merge+resolve", () => {
    const world = yearBoundaryWorld("staff-granular-seed-003");
    const [firstId, before] = [...(world.staff ?? new Map()).entries()][0] ?? [];
    if (!firstId || !before) throw new Error("fixture seeds two staff members");

    const agingImpact = phase06_yearly_boundary(world);
    // A hypothetical same-batch staff writer — contract/wage progression —
    // writing a different leaf of the same staff entity. Before extinction,
    // the whole-map aging write and this entity write collide in resolution
    // order; after extinction both compose under deep batch union.
    const contractImpact = createImpactBuilder("contractProgression-shaped")
      .updateStaff(firstId, { wageYen: 999999 })
      .build();

    const merged = mergeImpacts([agingImpact, contractImpact]);
    const resolved = resolveImpacts(world, [merged]);
    const staff = resolved.staff?.get(firstId);
    expect(staff?.age).toBe(before.age + 1);
    expect(staff?.wageYen).toBe(999999);
  });
});
