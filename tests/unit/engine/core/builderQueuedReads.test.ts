/**
 * ImpactBuilder queued-read introspection API — §3 frozen-base extinction (test-first RED).
 *
 * The frozen-base defect class: batch loops read pre-impact base state while
 * their own earlier writes sit queued in the builder, producing stale-baseline
 * writes. ~9 hand-rolled `builder.build().entities?.heyaUpdates?.get(id)?.funds
 * ?? heya.funds` sites exist today (governanceReview, ScandalService, heirLoans,
 * history, rikishi_agency). This API makes the correct read the EASY read:
 *
 * - `builder.queuedHeya(id)` / `queuedRikishi` / `queuedStaff` / `queuedOyakata`
 *   return the queued patch for one entity (undefined when nothing is queued).
 * - `builder.isQueuedForDeletion(kind, id)` covers the deletedEntities channel.
 * - `builder.effectiveHeya(world, id)` returns the base entity deep-merged with
 *   its queued patch — the read correct sequencing actually wants.
 *
 * COMPILE-RED BY DESIGN: these methods do not exist until slice 5 — this file
 * is the single sanctioned compile-red artifact of the test-first wave
 * (validation T-INV-04), never merged in that state.
 */
import { describe, expect, it } from "vitest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";

describe("ImpactBuilder queued-read introspection", () => {
  it("queuedHeya returns the queued patch for one entity", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { funds: 5000, reputation: 40 });
    builder.updateHeya("h1", { welfareState: { welfareRisk: 20 } });

    const queued = builder.queuedHeya("h1");
    expect(queued).toMatchObject({ funds: 5000, reputation: 40 });
  });

  it("queuedHeya composes repeated writes — the introspected patch is the folded one", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { funds: 5000 });
    builder.updateHeya("h1", { funds: 4500 });

    expect(builder.queuedHeya("h1")).toMatchObject({ funds: 4500 });
  });

  it("queuedHeya returns undefined when nothing is queued for the entity", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { funds: 5000 });

    expect(builder.queuedHeya("h2")).toBeUndefined();
  });

  it("queuedRikishi and queuedStaff mirror the heya channel", () => {
    const builder = createImpactBuilder("t");
    builder.updateRikishi("r1", { motivation: 90 });
    builder.updateStaff("s1", { fatigue: 10 });

    expect(builder.queuedRikishi("r1")).toMatchObject({ motivation: 90 });
    expect(builder.queuedStaff("s1")).toMatchObject({ fatigue: 10 });
    expect(builder.queuedOyakata("o1")).toBeUndefined();
  });

  it("isQueuedForDeletion reflects deleteHeya / removeRikishi", () => {
    const builder = createImpactBuilder("t");
    builder.deleteHeya("h-doomed");
    builder.removeRikishi("r-doomed");

    expect(builder.isQueuedForDeletion("heya", "h-doomed")).toBe(true);
    expect(builder.isQueuedForDeletion("heya", "h-safe")).toBe(false);
    expect(builder.isQueuedForDeletion("rikishi", "r-doomed")).toBe(true);
    expect(builder.isQueuedForDeletion("oyakata", "h-doomed")).toBe(false);
  });

  it("isQueuedForDeletion tracks deletions arriving via merge()", () => {
    const inner = createImpactBuilder("inner");
    inner.deleteHeya("h-merged");
    const outer = createImpactBuilder("outer");
    outer.merge(inner.build());

    expect(outer.isQueuedForDeletion("heya", "h-merged")).toBe(true);
  });

  it("effectiveHeya deep-merges the base entity with its queued patch — the sequencing-correct read", () => {
    const heya = mockHeya("h1", { funds: 1000, reputation: 30 });
    const world = MockFactory.createWorld();
    world.heyas.set(heya.id, heya);

    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { funds: 4500 });

    const effective = builder.effectiveHeya(world, "h1");
    expect(effective?.funds).toBe(4500);
    // Untouched base fields survive — the effective view is a whole entity.
    expect(effective?.reputation).toBe(30);
    expect(effective?.id).toBe("h1");
  });

  it("effectiveHeya falls back to the base entity when nothing is queued", () => {
    const heya = mockHeya("h1", { funds: 1000 });
    const world = MockFactory.createWorld();
    world.heyas.set(heya.id, heya);

    const builder = createImpactBuilder("t");
    expect(builder.effectiveHeya(world, "h1")?.funds).toBe(1000);
  });

  it("effectiveRikishi composes nested patches — governanceReview funds-shaped read", () => {
    // The canonical hand-rolled shape being replaced:
    //   builder.build().entities?.heyaUpdates?.get(id)?.funds ?? heya.funds
    // Effective reads compose nested objects too, not just scalars.
    const r = mockRikishi("r1", {
      economics: {
        cash: 1000,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 5000,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const world = MockFactory.createWorld();
    world.rikishi.set(r.id, r);

    const builder = createImpactBuilder("t");
    builder.updateRikishi("r1", { economics: { cash: 1300 } });

    const effective = builder.effectiveRikishi(world, "r1");
    expect(effective?.economics?.cash).toBe(1300);
    expect(effective?.economics?.totalEarnings).toBe(5000);
  });

  it("effective reads return undefined for entities absent from the world", () => {
    const world = MockFactory.createWorld();
    const builder = createImpactBuilder("t");
    expect(builder.effectiveHeya(world, "ghost")).toBeUndefined();
  });
});
