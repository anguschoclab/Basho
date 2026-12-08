/**
 * Wave 6 pre-written architecture pins — impact merge semantics.
 *
 * These characterization pins document the CURRENT merge contract that
 * Wave 6 hardening must preserve or deliberately change. Any hardening
 * that alters merge behavior must update these pins explicitly in the
 * same slice — silent semantic drift is the failure mode they prevent.
 *
 * Pinned facts about the current system:
 * - Entity updates merge SHALLOWLY (`{...existing, ...update}`): nested
 *   objects are REPLACED, not deep-merged. Two impacts writing different
 *   subfields of the same nested object in one batch lose the first
 *   write — the conflicting-nested-write hazard the wave must address.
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
import { MockFactory } from "@tests/helpers/utils/MockFactory";

describe("impact merge semantics — Wave 6 contract pins", () => {
  it("entity updates merge shallowly — disjoint top-level fields compose", () => {
    const world = MockFactory.createWorld();
    const r = MockFactory.createRikishi({ shikona: "Mergema" });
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

  it("PINNED HAZARD: nested-object writes are replacement, not deep-merge — the second writer wins the whole object", () => {
    // Two impacts write DIFFERENT subfields of the same nested object.
    // Shallow merge means the second impact's nested object REPLACES the
    // first — the first writer's subfield is silently lost. Wave 6 item 2
    // ("prevent or loudly reject conflicting nested writes") exists because
    // of exactly this behavior; until hardening lands, this pin documents it.
    const world = MockFactory.createWorld();
    const r = MockFactory.createRikishi("r-merge");
    const withR = { ...world, rikishi: new Map([[r.id, r]]) };

    const statsA = { power: 80 };
    const statsB = { speed: 70 };
    const i1 = createImpactBuilder("t1").updateRikishi(r.id, { stats: statsA }).build();
    const i2 = createImpactBuilder("t2").updateRikishi(r.id, { stats: statsB }).build();
    const merged = mergeImpacts([i1, i2]);
    const statsUpdate = merged.entities?.rikishiUpdates?.get(r.id) as { stats?: object };
    // The merged impact carries only the SECOND stats object — power is gone.
    expect(statsUpdate.stats).toEqual({ speed: 70 });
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
    const world = MockFactory.createWorld();
    world.runtime.interimDaysRemaining = 41;
    world.runtime.populationTarget = 585;

    const i1 = createImpactBuilder("t1").updateRuntime({ interimDaysRemaining: 40 }).build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.runtime.interimDaysRemaining).toBe(40);
    expect(out.runtime.populationTarget).toBe(585);
  });

  it("runtimeUpdates last-write-wins per key across a batch", () => {
    const world = MockFactory.createWorld();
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
      .updateRecruitment({ npcScoutingPriorities: { h1: "active" } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRecruitment({ activeScoutMissions: [] })
      .build();
    const merged = mergeImpacts([i1, i2]);
    expect(merged.recruitmentUpdates?.npcScoutingPriorities?.h1).toBe("active");
    expect(merged.recruitmentUpdates?.activeScoutMissions).toEqual([]);
  });

  it("recruitmentUpdates resolve granularly — sibling subfields survive disjoint writes", () => {
    const world = MockFactory.createWorld();
    world.recruitment.npcScoutingPriorities = { h1: "passive" };
    world.recruitment.playerKnowledge = { scouting: {}, bookmarks: [] };

    const i1 = createImpactBuilder("t1")
      .updateRecruitment({ npcScoutingPriorities: { h1: "aggressive" } })
      .build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.recruitment.npcScoutingPriorities?.h1).toBe("aggressive");
    expect(out.recruitment.playerKnowledge).toEqual({ scouting: {}, bookmarks: [] });
  });

  it("recruitmentUpdates last-write-wins per key across a batch", () => {
    const world = MockFactory.createWorld();
    const i1 = createImpactBuilder("t1")
      .updateRecruitment({ npcScoutingPriorities: { h1: "active" } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRecruitment({ npcScoutingPriorities: { h1: "none" } })
      .build();
    const out = resolveImpacts(world, [i1, i2]);
    expect(out.recruitment.npcScoutingPriorities?.h1).toBe("none");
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
    world.history.awardLog = [];
    world.history.allTimeKimariteStats = { yorikiri: 4 };

    const i1 = createImpactBuilder("t1").updateHistory({ globalKimariteStats: { yorikiri: 2 } }).build();
    const out = resolveImpacts(world, [i1]);
    // The written subfield updates; the untouched sibling survives.
    expect(out.history.globalKimariteStats).toEqual({ yorikiri: 2 });
    expect(out.history.allTimeKimariteStats).toEqual({ yorikiri: 4 });
  });

  it("historyUpdates last-write-wins per key across a batch", () => {
    const world = MockFactory.createWorld();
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
      .addHeya(MockFactory.createHeya("h1"))
      .build();
    const merged = mergeImpacts([del, add]);
    // Delete was superseded — the add survives, the delete is dropped.
    const deletes = (merged.deletedEntities as Record<string, string[]> | undefined)?.heyaIds ?? [];
    expect(deletes).not.toContain("h1");
  });

  it("a later delete supersedes an earlier collection add of the same entity", () => {
    const add = createImpactBuilder("t1")
      .addHeya(MockFactory.createHeya("h1"))
      .build();
    const del = createImpactBuilder("t2").deleteHeya("h1").build();
    const merged = mergeImpacts([add, del]);
    const adds = (merged.collections as Record<string, unknown[]> | undefined)?.heyaToAdd ?? [];
    expect(adds).toHaveLength(0);
    const deletes = (merged.deletedEntities as Record<string, string[]> | undefined)?.heyaIds ?? [];
    expect(deletes).toContain("h1");
  });

  it("historicalRikishi updates are full replacement — last writer wins wholesale", () => {
    const first = MockFactory.createRikishi("r1", { shikona: "First" });
    const second = MockFactory.createRikishi("r1", { shikona: "Second" });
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
    const r = MockFactory.createRikishi("r-merge");
    const withR = { ...world, rikishi: new Map([[r.id, r]]) };
    const before = withR.rikishi.get(r.id);
    const i1 = createImpactBuilder("t1").updateRikishi(r.id, { injured: true }).build();
    const out = resolveImpacts(withR, [i1]);
    expect(out).not.toBe(withR);
    expect(withR.rikishi.get(r.id)).toBe(before);
    expect(before!.injured).not.toBe(true);
  });
});

describe("conflicting nested writes — loud rejection (Wave 6 item 2)", () => {
  it("warns when two impacts in one batch write the same nested object key on the same entity", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1")
      .updateRikishi("r1", { stats: { power: 80 } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRikishi("r1", { stats: { speed: 70 } })
      .build();
    mergeImpacts([i1, i2]);
    expect(
      warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy nested write")),
      "expected a lossy-write warning — the first write's power key vanishes"
    ).toBe(true);
    warnSpy.mockRestore();
  });

  it("does not warn for disjoint writes on the same entity", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const i1 = createImpactBuilder("t1").updateRikishi("r1", { injured: true }).build();
    const i2 = createImpactBuilder("t2")
      .updateRikishi("r1", { motivation: 9 })
      .build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy nested write"))).toBe(false);
    warnSpy.mockRestore();
  });

  it("does not warn when the same nested object identity is written twice (shared reference, no information loss)", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const shared = { power: 80 };
    const i1 = createImpactBuilder("t1").updateRikishi("r1", { stats: shared }).build();
    const i2 = createImpactBuilder("t2").updateRikishi("r1", { stats: shared }).build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy nested write"))).toBe(false);
    warnSpy.mockRestore();
  });
});

describe("lossy-write discrimination — ambiguous superset replacement does not warn", () => {
  it("stays silent when the replacing object carries every key the discarded object had", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    // Winner is a superset-shaped snapshot: both writes carry power+speed —
    // replacement loses no keys, and merge-time analysis cannot distinguish
    // correct sequencing from stale baselines, so it must not warn.
    const i1 = createImpactBuilder("t1")
      .updateRikishi("r1", { stats: { power: 80, speed: 50 } })
      .build();
    const i2 = createImpactBuilder("t2")
      .updateRikishi("r1", { stats: { power: 81, speed: 50 } })
      .build();
    mergeImpacts([i1, i2]);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("lossy nested write"))).toBe(false);
    warnSpy.mockRestore();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
    const world = MockFactory.createWorld();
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
