/**
 * Wave 6 architecture pins — impact merge semantics.
 *
 * These pins document the merge contract. Any hardening that alters merge
 * behavior must update these pins explicitly in the same slice — silent
 * semantic drift is the failure mode they prevent.
 *
 * CONTRACT (revised in the §3 defect-class extinction wave — the revision
 * is deliberate and documented here as that instruction requires):
 * - Entity updates merge DEEPLY at batch-composition time: two impacts
 *   writing disjoint subfields of the same nested object in one batch
 *   COMPOSE them. Previously the fold was shallow and the first write
 *   vanished wholesale (the pinned hazard below — now the fixed class).
 * - Apply-time resolution remains REPLACEMENT for nested objects: writers
 *   carry complete nested snapshots (spread-discipline), and deletion-
 *   by-omission (e.g. boutTactics filtered rebuilds) keeps working.
 * - Arrays are wholesale-replaced in batch merges (never concatenated).
 *   Non-prefix array collisions are the residual lossy class — detected
 *   by the array-collision warning.
 * - Maps/Sets/class instances are never deep-merged — replaced wholesale.
 * - Same-leaf scalar conflicts remain last-write-wins (inherent; correct
 *   progressive sequencing produces superset-shaped writes where union
 *   is identical to latest).
 * - add/delete reconciliation is order-dependent with explicit
 *   supersession: a later add supersedes an earlier delete of the same
 *   entity; a later delete supersedes an earlier add.
 * - historicalRikishi updates are full replacements, never merges.
 */
import { describe, expect, it, vi } from "vitest";
import { logger } from "@/engine/utils/Logger";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";

describe("impact merge semantics — Wave 6 contract pins", () => {
  it("entity updates compose — disjoint top-level fields compose", () => {
    const world = createWorldFixture();
    const r = createRikishiFixture("default_id", { shikona: "Mergema" });
    const withR = { ...world, rikishi: new Map([[r.id, r]]) };

    const i1 = createImpactBuilder("t1").updateRikishi(r.id, { injured: true }).build();
    const i2 = createImpactBuilder("t2")
      .updateRikishi(r.id, { motivation: 99 })
      .build();
    const out = resolveImpacts(withR, [i1, i2]);
    const merged = out.rikishi.get(r.id)!;
    expect(merged.injured).toBe(true);
    expect(merged.motivation).toBe(99);
  });

  it("FIXED CLASS: disjoint nested-object subfields compose across impacts — batch merge is deep union", () => {
    // Two impacts write DIFFERENT subfields of the same nested object.
    // Before the §3 extinction wave, the shallow fold let the second
    // impact's nested object REPLACE the first — power was silently lost
    // (the old PINNED HAZARD test documented exactly that). Batch
    // composition is now deep union: both subfields survive in the merged
    // patch. Apply-time remains replacement-with-complete-snapshots, so
    // deletion-by-omission at resolution is unaffected.
    const i1 = createImpactBuilder("t1").updateRikishi("r-merge", { stats: { power: 80 } }).build();
    const i2 = createImpactBuilder("t2").updateRikishi("r-merge", { stats: { speed: 70 } }).build();
    const merged = mergeImpacts([i1, i2]);
    const statsUpdate = merged.entities?.rikishiUpdates?.get("r-merge") as { stats?: object };
    expect(statsUpdate.stats).toEqual({ power: 80, speed: 70 });
  });

  it("same-leaf nested conflicts remain last-write-wins — correct sequencing is indistinguishable and wins by order", () => {
    // When both writers carry the same leaf, deep merge cannot and should
    // not arbitrate: progressive sequencing legitimately produces differing
    // leaf values where the later write is authoritative, so order decides.
    const i1 = createImpactBuilder("t1").updateRikishi("r1", { stats: { power: 80 } }).build();
    const i2 = createImpactBuilder("t2").updateRikishi("r1", { stats: { power: 85 } }).build();
    const merged = mergeImpacts([i1, i2]);
    const statsUpdate = merged.entities?.rikishiUpdates?.get("r1") as {
      stats?: { power?: number };
    };
    expect(statsUpdate.stats?.power).toBe(85);
  });

  it("runtimeUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    // The segmentation-critical guarantee: runtime subfields were independent
    // top-level world fields before the move; the runtimeUpdates channel must
    // preserve exactly that composability or the migration is not behavior-
    // preserving. A whole-object worldFields.runtime write would clobber
    // siblings — which is why `runtime` is excluded from WritableWorldFields.
    const i1 = createImpactBuilder("t1").updateRuntime({ interimDaysRemaining: 30 }).build();
    const i2 = createImpactBuilder("t2").updateRuntime({ postBashoDays: 7 }).build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.runtimeUpdates?.interimDaysRemaining).toBe(30);
    expect(merged.runtimeUpdates?.postBashoDays).toBe(7);
  });

  it("runtimeUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.runtime.interimDaysRemaining = 41;
    world.runtime.populationTarget = 585;

    const i1 = createImpactBuilder("t1").updateRuntime({ interimDaysRemaining: 40 }).build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.runtime.interimDaysRemaining).toBe(40);
    expect(out.runtime.populationTarget).toBe(585);
  });

  it("runtimeUpdates last-write-wins per key across a batch", () => {
    const world = createWorldFixture();
    const i1 = createImpactBuilder("t1").updateRuntime({ interimDaysRemaining: 30 }).build();
    const i2 = createImpactBuilder("t2").updateRuntime({ interimDaysRemaining: 29 }).build();
    const out = resolveImpacts(world, [i1, i2]);
    expect(out.runtime.interimDaysRemaining).toBe(29);
  });

  it("recruitmentUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    // Same segmentation-critical guarantee as runtimeUpdates: the eight
    // recruitment fields were independent top-level world fields before the
    // move; granular merging preserves exactly that composability.
    const i1 = createImpactBuilder("t1")
      .updateRecruitment({ npcBidPolicies: { h1: { shouldBid: true, maxBid: 500000, bidStrategy: "moderate" } } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRecruitment({ activeScoutMissions: [] })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.recruitmentUpdates?.npcBidPolicies?.h1?.maxBid).toBe(500000);
    expect(merged.recruitmentUpdates?.activeScoutMissions).toEqual([]);
  });

  it("recruitmentUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.recruitment.npcBidPolicies = { h1: { shouldBid: true, maxBid: 300000, bidStrategy: "moderate" } };
    world.recruitment.playerKnowledge = { scouting: {}, bookmarks: [] };

    const i1 = createImpactBuilder("t1")
      .updateRecruitment({ npcBidPolicies: { h1: { shouldBid: true, maxBid: 800000, bidStrategy: "aggressive" } } })
      .build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.recruitment.npcBidPolicies?.h1?.maxBid).toBe(800000);
    expect(out.recruitment.playerKnowledge).toEqual({ scouting: {}, bookmarks: [] });
  });

  it("recruitmentUpdates last-write-wins per key across a batch", () => {
    const world = createWorldFixture();
    const i1 = createImpactBuilder("t1")
      .updateRecruitment({ npcBidPolicies: { h1: { shouldBid: true, maxBid: 500000, bidStrategy: "moderate" } } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRecruitment({ npcBidPolicies: { h1: { shouldBid: false, maxBid: 0, bidStrategy: "conservative" } } })
      .build();
    const out = resolveImpacts(world, [i1, i2]);
    expect(out.recruitment.npcBidPolicies?.h1?.shouldBid).toBe(false);
  });

  it("economyUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    // Same segmentation-critical guarantee as the prior channels: the nine
    // economy fields were independent top-level world fields before the
    // move; granular merging preserves exactly that composability.
    const i1 = createImpactBuilder("t1")
      .updateEconomy({ encouragementLog: [{ from: "a", to: "b", basho: "2026-1" }] })
      .build();
    const i2 = createImpactBuilder("t2").updateEconomy({ governanceLog: [] }).build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.economyUpdates?.encouragementLog).toEqual([{ from: "a", to: "b", basho: "2026-1" }]);
    expect(merged.economyUpdates?.governanceLog).toEqual([]);
  });

  it("economyUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.economy.governanceLog = [];
    world.economy.encouragementLog = [{ from: "a", to: "b", basho: "x" }];

    const i1 = createImpactBuilder("t1")
      .updateEconomy({ encouragementLog: [{ from: "c", to: "d", basho: "y" }] })
      .build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.economy.encouragementLog).toEqual([{ from: "c", to: "d", basho: "y" }]);
    expect(out.economy.governanceLog).toEqual([]);
  });

  it("economyUpdates last-write-wins per key across a batch", () => {
    const world = createWorldFixture();
    const i1 = createImpactBuilder("t1").updateEconomy({ encouragementLog: [] }).build();
    const i2 = createImpactBuilder("t2")
      .updateEconomy({ encouragementLog: [{ from: "a", to: "b", basho: "x" }] })
      .build();
    const out = resolveImpacts(world, [i1, i2]);
    expect(out.economy.encouragementLog).toHaveLength(1);
  });

  it("historyUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    // Same segmentation-critical guarantee as the prior channels: the ten
    // history fields were independent top-level world fields before the
    // move; granular merging preserves exactly that composability.
    const i1 = createImpactBuilder("t1")
      .updateHistory({ allTimeKimariteStats: { yorikiri: 1 } })
      .build();
    const i2 = createImpactBuilder("t2").updateHistory({ awardLog: [] }).build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.historyUpdates?.allTimeKimariteStats).toEqual({ yorikiri: 1 });
    expect(merged.historyUpdates?.awardLog).toEqual([]);
  });

  it("historyUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.history.awardLog = [];
    world.history.allTimeKimariteStats = { yorikiri: 4 };

    const i1 = createImpactBuilder("t1").updateHistory({ globalKimariteStats: { yorikiri: 2 } }).build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.history.globalKimariteStats).toEqual({ yorikiri: 2 });
    expect(out.history.allTimeKimariteStats).toEqual({ yorikiri: 4 });
  });

  it("historyUpdates last-write-wins per key across a batch", () => {
    const world = createWorldFixture();
    const i1 = createImpactBuilder("t1")
      .updateHistory({ globalKimariteStats: { yorikiri: 1 } })
      .build();
    const i2 = createImpactBuilder("t2").updateHistory({ globalKimariteStats: {} }).build();
    const out = resolveImpacts(world, [i1, i2]);
    expect(out.history.globalKimariteStats).toEqual({});
  });

  it("a later collection add supersedes an earlier delete of the same entity", () => {
    const del = createImpactBuilder("t1").deleteHeya("h1").build();
    const add = createImpactBuilder("t2")
      .addHeya(createHeyaFixture("h1"))
      .build();
    const merged = mergeImpacts([del, add]);
    // Delete was superseded — the add survives, the delete is dropped.
    const deletes = (merged.deletedEntities as Record<string, string[]> | undefined)?.heyaIds ?? [];
    expect(deletes).not.toContain("h1");
  });

  it("a later delete supersedes an earlier collection add of the same entity", () => {
    const add = createImpactBuilder("t1")
      .addHeya(createHeyaFixture("h1"))
      .build();
    const del = createImpactBuilder("t2").deleteHeya("h1").build();
    const merged = mergeImpacts([add, del]);
    const adds = (merged.collections as Record<string, unknown[]> | undefined)?.heyaToAdd ?? [];
    expect(adds).toHaveLength(0);
    const deletes = (merged.deletedEntities as Record<string, string[]> | undefined)?.heyaIds ?? [];
    expect(deletes).toContain("h1");
  });

  it("historicalRikishi updates are full replacement — last writer wins wholesale", () => {
    const first = createRikishiFixture("r1", { shikona: "First" });
    const second = createRikishiFixture("r1", { shikona: "Second" });
    const i1 = createImpactBuilder("t1")
      .updateHistoricalRikishi("r1", first)
      .build();
    const i2 = createImpactBuilder("t2")
      .updateHistoricalRikishi("r1", second)
      .build();
    const merged = mergeImpacts([i1, i2]);
    // No merge of the two entities — the second replaces the first entirely.
    expect(merged.entities?.historicalRikishiUpdates?.get("r1")).toBe(second);
  });

  it("culture record patches merge key-by-key instead of discarding sibling receipts", () => {
    const date = { year: 2026, month: 1, day: 2 };
    const i1 = createImpactBuilder("t1")
      .patchHeyaCulture("h", {
        receipts: {
          first: {
            actionKey: "first",
            heyaId: "h",
            targetPersonId: "p",
            date,
            kind: "ritual",
            resultBand: "accepted",
          },
        },
      })
      .build();
    const i2 = createImpactBuilder("t2")
      .patchHeyaCulture("h", {
        receipts: {
          second: {
            actionKey: "second",
            heyaId: "h",
            targetPersonId: "p",
            date,
            kind: "birthday",
            resultBand: "completed",
          },
        },
      })
      .build();
    const merged = mergeImpacts([i1, i2]);
    const receipts = merged.culturePatches?.get("h")?.receipts ?? {};
    expect(Object.keys(receipts).sort()).toEqual(["first", "second"]);
  });

  it("resolves interactionFamiliarity key-by-key without wiping untouched pair familiarity", () => {
    const world = createWorldFixture();
    world.narrative.culture = {
      version: 1,
      heyas: {
        h: {
          interactionFamiliarity: { "untouched|pair": 5 },
        },
      },
    };
    const impact = createImpactBuilder("familiarity")
      .patchHeyaCulture("h", { interactionFamiliarity: { "touched|pair": 2 } })
      .build();
    const out = resolveImpacts(world, [impact]);
    expect(out.narrative.culture?.heyas.h.interactionFamiliarity).toEqual({
      "untouched|pair": 5,
      "touched|pair": 2,
    });
    expect(world.narrative.culture?.heyas.h.interactionFamiliarity).toEqual({
      "untouched|pair": 5,
    });
  });

  it("resolveImpacts never mutates the input world — results are new object graphs", () => {
    const world = createWorldFixture();
    const r = createRikishiFixture("r-merge");
    const withR = { ...world, rikishi: new Map([[r.id, r]]) };
    const before = withR.rikishi.get(r.id);
    const i1 = createImpactBuilder("t1").updateRikishi(r.id, { injured: true }).build();
    const out = resolveImpacts(withR, [i1]);
    expect(out).not.toBe(withR);
    expect(withR.rikishi.get(r.id)).toBe(before);
    expect(before!.injured).not.toBe(true);
  });
});

describe("array-collision warning — the residual lossy class (repurposed in the §3 extinction wave)", () => {
  // Before the wave, the warning fired on disjoint nested-object writes —
  // those now compose by deep union, so nothing is lost and nothing warns.
  // The residual unmergeable collision is array-valued entity fields: arrays
  // wholesale-replace by design, so two writers pushing different arrays to
  // the same key in one batch still lose the first write. Prefix-shaped
  // arrays (progressive snapshots extending the earlier write) and identical
  // content stay silent — correct sequencing must not cry wolf.
  it("warns when two impacts write non-prefix arrays to the same entity key in one batch", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateHeya("h1", { rikishiIds: ["r1", "r2"] }).build();
    const i2 = createImpactBuilder("t2").updateHeya("h1", { rikishiIds: ["r3"] }).build();
    mergeImpacts([i1, i2]);
    expect(
      warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy array write")),
      "expected a lossy array-write warning — the first write's entries vanish"
    ).toBe(true);
    warnSpy.mockRestore();
  });

  it("stays silent when the later array is a prefix-extension of the earlier (progressive snapshot)", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateHeya("h1", { rikishiIds: ["r1", "r2"] }).build();
    const i2 = createImpactBuilder("t2")
      .updateHeya("h1", { rikishiIds: ["r1", "r2", "r3"] })
      .build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy array write"))).toBe(false);
    warnSpy.mockRestore();
  });

  it("stays silent for identical array content — replacement loses nothing", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateHeya("h1", { rikishiIds: ["r1", "r2"] }).build();
    const i2 = createImpactBuilder("t2").updateHeya("h1", { rikishiIds: ["r1", "r2"] }).build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy array write"))).toBe(false);
    warnSpy.mockRestore();
  });

  it("does not warn for disjoint nested-object writes — they compose by deep union now", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateRikishi("r1", { stats: { power: 80 } }).build();
    const i2 = createImpactBuilder("t2").updateRikishi("r1", { stats: { speed: 70 } }).build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy"))).toBe(false);
    warnSpy.mockRestore();
  });

  it("does not warn for disjoint top-level writes on the same entity", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateRikishi("r1", { injured: true }).build();
    const i2 = createImpactBuilder("t2")
      .updateRikishi("r1", { motivation: 9 })
      .build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy"))).toBe(false);
    warnSpy.mockRestore();
  });
});

describe("batch union for segment channels — deep merge of plain-object values (§3 extinction wave)", () => {
  it("composes disjoint rows when two impacts write the same object-valued segment key", () => {
    // The latent collision class one level down: both writers snapshot the
    // whole segment object off the same base. Union merges the rows; before
    // the wave the second write discarded the first wholesale.
    const i1 = createImpactBuilder("t1")
      .updateRecruitment({
        npcBidPolicies: { h1: { shouldBid: true, maxBid: 100, bidStrategy: "moderate" } },
      })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRecruitment({
        npcBidPolicies: { h2: { shouldBid: false, maxBid: 0, bidStrategy: "conservative" } },
      })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.recruitmentUpdates?.npcBidPolicies?.h1?.maxBid).toBe(100);
    expect(merged.recruitmentUpdates?.npcBidPolicies?.h2?.bidStrategy).toBe("conservative");
  });

  it("an empty object is a no-op in batch merge — resetting requires sole-writer resolution, not batch composition", () => {
    // Deliberate semantic documentation: batch composition is union, so
    // `{}` merges nothing into an earlier write. Sole-writer resolution
    // still replaces wholesale at apply time (see the resolution pin
    // above), which is what reset-shaped writers like the era-stat reset
    // rely on — they never share a batch with row writers.
    const i1 = createImpactBuilder("t1")
      .updateHistory({ globalKimariteStats: { yorikiri: 1 } })
      .build();
    const i2 = createImpactBuilder("t2").updateHistory({ globalKimariteStats: {} }).build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.historyUpdates?.globalKimariteStats).toEqual({ yorikiri: 1 });
  });

  it("nested Maps inside segment values are replaced wholesale, never corrupted", () => {
    // Both writers carry a basho object with a Map-valued standings field.
    // Deep union recurses into the basho plain object but must REPLACE the
    // nested Map — naive object-spread recursion would corrupt it into {}.
    const b1 = createBashoFixture({
      day: 5,
      standings: new Map([["r1", { wins: 1, losses: 0 }]]),
    });
    const b2 = createBashoFixture({
      day: 6,
      standings: new Map([["r2", { wins: 2, losses: 0 }]]),
    });
    const i1 = createImpactBuilder("t1").updateCompetition({ basho: b1 }).build();
    const i2 = createImpactBuilder("t2").updateCompetition({ basho: b2 }).build();
    const merged = mergeImpacts([i1, i2]);
    const mergedBasho = merged.competitionUpdates?.basho;
    expect(mergedBasho?.standings).toBeInstanceOf(Map);
    // Replacement, not corruption and not union — the winner's Map wholesale.
    expect(mergedBasho?.standings?.get("r2")).toEqual({ wins: 2, losses: 0 });
    expect(mergedBasho?.standings?.has("r1")).toBe(false);
    expect(mergedBasho?.day).toBe(6);
  });
});

describe("competitionUpdates segment channel — migration infrastructure", () => {
  it("competitionUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    const i1 = createImpactBuilder("c1").updateCompetition({ yokozunaVacancyStreak: 2 }).build();
    const i2 = createImpactBuilder("c2")
      .updateCompetition({ boutTactics: { r1: "defensive" } })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.competitionUpdates?.yokozunaVacancyStreak).toBe(2);
    expect(merged.competitionUpdates?.boutTactics).toEqual({ r1: "defensive" });
  });

  it("competitionUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.competition = {
      bashoName: "hatsu",
      yokozunaVacancyStreak: 3,
      boutTactics: { r1: "defensive" },
    };
    const i1 = createImpactBuilder("c1").updateCompetition({ yokozunaVacancyStreak: 4 }).build();
    const out = resolveImpacts(world, [i1]);
    expect(out.competition?.yokozunaVacancyStreak).toBe(4);
    expect(out.competition?.bashoName).toBe("hatsu");
    expect(out.competition?.boutTactics).toEqual({ r1: "defensive" });
  });

  it("competitionUpdates never mutate the input world", () => {
    const world = createWorldFixture();
    world.competition = { bashoName: "haru", yokozunaVacancyStreak: 1 };
    const before = world.competition;
    const i1 = createImpactBuilder("c1").updateCompetition({ yokozunaVacancyStreak: 9 }).build();
    const out = resolveImpacts(world, [i1]);
    expect(world.competition).toBe(before);
    expect(world.competition?.yokozunaVacancyStreak).toBe(1);
    expect(out.competition?.yokozunaVacancyStreak).toBe(9);
  });
});

describe("decisionsUpdates segment channel — migration infrastructure", () => {
  it("decisionsUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    const i1 = createImpactBuilder("d1")
      .updateDecisions({ resolvedDecisionIds: ["a"] })
      .build();
    const i2 = createImpactBuilder("d2").updateDecisions({ pendingDecisions: [] }).build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.decisionsUpdates?.resolvedDecisionIds).toEqual(["a"]);
    expect(merged.decisionsUpdates?.pendingDecisions).toEqual([]);
  });

  it("decisionsUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    (world as { decisions?: object }).decisions = {
      resolvedDecisionIds: ["x"],
      pendingDegeikoInvites: [],
    };
    const i1 = createImpactBuilder("d1")
      .updateDecisions({ resolvedDecisionIds: ["y"] })
      .build();
    const out = resolveImpacts(world, [i1]);
    expect(out.decisions?.resolvedDecisionIds).toEqual(["y"]);
    expect(out.decisions?.pendingDegeikoInvites).toEqual([]);
  });

  it("narrativeUpdates merge key-by-key — two impacts compose without clobbering", () => {
    const i1 = createImpactBuilder("n1")
      .updateNarrative({ chainCooldowns: { c1: 5 } })
      .build();
    const i2 = createImpactBuilder("n2")
      .updateNarrative({ rivalriesState: { version: "1.0.0" as const, pairs: {} } })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.narrativeUpdates?.chainCooldowns).toEqual({ c1: 5 });
    expect(merged.narrativeUpdates?.rivalriesState).toEqual({ version: "1.0.0", pairs: {} });
  });

  it("narrativeUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    (world as { narrative?: object }).narrative = {
      events: { version: "1.0.0", log: [], dedupe: {} },
      chainCooldowns: { c1: 5 },
      activeChains: {},
    };
    const i1 = createImpactBuilder("n1")
      .updateNarrative({ chainCooldowns: { c2: 7 } })
      .build();
    const out = resolveImpacts(world, [i1]);
    expect(out.narrative?.chainCooldowns).toEqual({ c2: 7 });
    expect(out.narrative?.activeChains).toEqual({});
  });

  it("resolution does not mutate the input world", () => {
    const world = createWorldFixture();
    (world as { decisions?: object }).decisions = { resolvedDecisionIds: ["x"] };
    const before = JSON.stringify((world as { decisions?: object }).decisions);
    const i1 = createImpactBuilder("d1").updateDecisions({ pendingDecisions: [] }).build();
    resolveImpacts(world, [i1]);
    expect(JSON.stringify((world as { decisions?: object }).decisions)).toBe(before);
  });
});

describe("trainingUpdates segment channel — migration infrastructure", () => {
  it("trainingUpdates merge key-level — disjoint subfield writes compose without clobbering", () => {
    const i1 = createImpactBuilder("t1")
      .updateTraining({ bashoNpcPosture: { h1: "standard" } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateTraining({ customKeshoConfigs: { r1: {} } })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.trainingUpdates?.bashoNpcPosture).toEqual({ h1: "standard" });
    expect(merged.trainingUpdates?.customKeshoConfigs).toEqual({ r1: {} });
  });

  it("trainingUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = createWorldFixture();
    world.training = {
      bashoNpcPosture: { h1: "aggressive" },
      sparringPairs: new Map([["h1", { heyaId: "h1", pairs: {} }]]),
    };
    const i1 = createImpactBuilder("t1").updateTraining({ bashoNpcPosture: {} }).build();
    const out = resolveImpacts(world, [i1]);
    expect(out.training?.bashoNpcPosture).toEqual({});
    expect(out.training?.sparringPairs?.get("h1")?.heyaId).toBe("h1");
  });
});
