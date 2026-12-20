/**
 * impactComposition.test.ts — §3 defect-class extinction regression pins.
 *
 * Consolidated regression coverage for the batch-composition semantics
 * hardening. Each test isolates one clause of the contract:
 *
 *  (a) frozen-base composition: two producers writing disjoint subfields of
 *      the same nested object off the SAME base world — the V22-24 shape
 *      WITHOUT the progressive-sequencing workaround — must both land.
 *      Before the wave, mergeImpacts' shallow entity fold discarded the
 *      first write wholesale; sequenceImpacts was the only correct
 *      composition. Deep batch union makes the naive shape correct.
 *  (b) segment-channel union: two writers hitting the same object-valued
 *      segment key (the scoutingStore playerKnowledge shape — a latent
 *      collision, per validation C-01 never live) compose row-wise.
 *  (c) negative pin: apply-time resolution still REPLACES nested objects,
 *      so deletion-by-omission keeps working — the boutTactics filtered-
 *      rebuild shape must delete consumed keys after resolution.
 *  (d) sequenceImpacts composition is unchanged: superset-shaped absolute
 *      snapshots still resolve to the latest writer's values.
 */
import { describe, expect, it } from "vitest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { mergeImpacts, sequenceImpacts } from "@/engine/core/impactMerge";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";

describe("frozen-base batch composition — the V22-24 shape without sequencing", () => {
  it("two producers writing disjoint economics subfields (minimal patches) off the same base both land", () => {
    // payBashoTeate/applyBashoPatronage shape, written with the minimal-patch
    // discipline the wave makes safe: each producer writes ONLY the leaf it
    // modifies. Before the wave this shape was doubly broken — the shallow
    // batch fold discarded the first writer wholesale AND shallow apply
    // would have replaced the entity's economics object with the partial
    // patch. Deep batch union + deep entity apply compose both end-to-end.
    const r = MockFactory.createRikishi("r1", {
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

    const base = world.rikishi.get(r.id)!;
    const teateImpact = createImpactBuilder("teate")
      .updateRikishi(r.id, { economics: { cash: base.economics!.cash + 300 } })
      .build();
    const patronageImpact = createImpactBuilder("patronage")
      .updateRikishi(r.id, { economics: { retirementFund: 700 } })
      .build();

    const merged = mergeImpacts([teateImpact, patronageImpact]);
    const resolved = resolveImpacts(world, [merged]);
    const economics = resolved.rikishi.get(r.id)!.economics!;
    expect(economics.cash).toBe(1300);
    expect(economics.retirementFund).toBe(700);
    // Untouched base subfields survive — deep apply composes the patch
    // into the base entity instead of replacing the nested object.
    expect(economics.totalEarnings).toBe(5000);
    expect(economics.popularity).toBe(50);
  });

  it("DOCUMENTED INHERENT LIMIT: complete-snapshot writers off the same frozen base remain last-wins", () => {
    // When both writers carry EVERY leaf (spread-complete snapshots off the
    // same base), each leaf conflicts and no merge policy can arbitrate —
    // the information is genuinely ambiguous. This is why same-leaf
    // dependent computation still requires sequenceImpacts. Deep merge is
    // no worse than shallow here (both reduce to the second writer), and
    // correct progressive sequencing is unaffected because superset-shaped
    // successive snapshots make union identical to latest.
    const r = MockFactory.createRikishi("r1", {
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

    const base = world.rikishi.get(r.id)!;
    const teateImpact = createImpactBuilder("teate")
      .updateRikishi(r.id, { economics: { ...base.economics!, cash: 1300 } })
      .build();
    const patronageImpact = createImpactBuilder("patronage")
      .updateRikishi(r.id, { economics: { ...base.economics!, retirementFund: 700 } })
      .build();

    const merged = mergeImpacts([teateImpact, patronageImpact]);
    const resolved = resolveImpacts(world, [merged]);
    const economics = resolved.rikishi.get(r.id)!.economics!;
    // Both writers carry cash — last-wins, teate's +300 is lost. Inherent:
    // the fix for THIS shape is progressive sequencing, not merge policy.
    expect(economics.cash).toBe(1000);
    expect(economics.retirementFund).toBe(700);
  });

  it("heya welfareState disjoint writes off a frozen base compose (heya channels are equally covered)", () => {
    const heya = MockFactory.createHeya("h1");
    const world = MockFactory.createWorld();
    world.heyas.set(heya.id, heya);

    const dietWriter = createImpactBuilder("diet")
      .updateHeya("h1", { welfareState: { activeDiet: "chanko" } })
      .build();
    const riskWriter = createImpactBuilder("risk")
      .updateHeya("h1", { welfareState: { welfareRisk: 42 } })
      .build();

    const merged = mergeImpacts([dietWriter, riskWriter]);
    const resolved = resolveImpacts(world, [merged]);
    const ws = resolved.heyas.get("h1")!.welfareState as Record<string, unknown>;
    expect(ws.activeDiet).toBe("chanko");
    expect(ws.welfareRisk).toBe(42);
  });
});

describe("entity apply-time deep merge — resolution-level pins", () => {
  it("a sole minimal nested patch composes into the base entity instead of replacing the nested object", () => {
    // Isolates apply semantics from batch semantics: even with no merging
    // involved, resolution must deep-merge entity patches — otherwise the
    // minimal-patch discipline would corrupt entities wholesale.
    const r = MockFactory.createRikishi("r1", {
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

    const impact = createImpactBuilder("sole")
      .updateRikishi(r.id, { economics: { cash: 1300 } })
      .build();
    const resolved = resolveImpacts(world, [impact]);
    const economics = resolved.rikishi.get(r.id)!.economics!;
    expect(economics.cash).toBe(1300);
    expect(economics.totalEarnings).toBe(5000);
    expect(economics.popularity).toBe(50);
  });

  it("explicit-undefined still clears a nested leaf at apply time", () => {
    // The deliberate-clearing idiom must survive deep apply: writers that
    // mean "remove this value" write undefined explicitly.
    const r = MockFactory.createRikishi("r1", {
      economics: {
        cash: 1000,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 5000,
        currentBashoEarnings: 200,
        popularity: 50,
      },
    });
    const world = MockFactory.createWorld();
    world.rikishi.set(r.id, r);

    const impact = createImpactBuilder("reset")
      .updateRikishi(r.id, { economics: { currentBashoEarnings: undefined } })
      .build();
    const resolved = resolveImpacts(world, [impact]);
    const economics = resolved.rikishi.get(r.id)!.economics!;
    expect(economics.currentBashoEarnings).toBeUndefined();
    expect(economics.cash).toBe(1000);
  });

  it("arrays inside entity nested objects still replace wholesale at apply time", () => {
    const heya = MockFactory.createHeya("h1");
    const world = MockFactory.createWorld();
    world.heyas.set(heya.id, heya);

    const impact = createImpactBuilder("arr")
      .updateHeya("h1", { rikishiIds: ["only-r1"] })
      .build();
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.heyas.get("h1")!.rikishiIds).toEqual(["only-r1"]);
  });
});

describe("segment-channel batch union — the playerKnowledge shape", () => {
  it("decay-shaped whole-table write composes with a row-shaped write off the same base", () => {
    // Synthetic version of the latent scouting collision (validation C-01:
    // never live because no current mission writer hits playerKnowledge,
    // but the class must be extinct): writer A rebuilds the whole scouting
    // table with decay applied; writer B adds one row. Both derive from the
    // same base table. Union preserves the decayed rows AND lands the new row.
    const decayed = {
      r1: { scoutingLevel: 48, lastObservedWeek: 3 },
      r2: { scoutingLevel: 57, lastObservedWeek: 3 },
    };
    const decayImpact = createImpactBuilder("decay")
      .updateRecruitment({ playerKnowledge: { scouting: decayed, bookmarks: [] } })
      .build();
    // The row writer uses the minimal-patch discipline: only the row it
    // adds. Spreading the stale base table would re-introduce the frozen-
    // base ambiguity (stale r1/r2 rows conflicting with the decayed ones),
    // which no merge policy can arbitrate — see the DOCUMENTED INHERENT
    // LIMIT pin above.
    const rowImpact = createImpactBuilder("mission")
      .updateRecruitment({
        playerKnowledge: {
          scouting: { r3: { scoutingLevel: 15, lastObservedWeek: 4 } },
          bookmarks: [],
        },
      })
      .build();

    const merged = mergeImpacts([decayImpact, rowImpact]);
    const scouting = (
      merged.recruitmentUpdates?.playerKnowledge as {
        scouting?: Record<string, { scoutingLevel: number }>;
      }
    )?.scouting;
    // The decay write's rows survive (not clobbered by the row writer's
    // stale-baseline table) and the new row lands.
    expect(scouting?.r1?.scoutingLevel).toBe(48);
    expect(scouting?.r2?.scoutingLevel).toBe(57);
    expect(scouting?.r3?.scoutingLevel).toBe(15);
  });
});

describe("apply-time replacement — deletion-by-omission negative pin", () => {
  it("a filtered rebuild still deletes consumed keys after resolution (boutTactics shape)", () => {
    // advanceBashoDay deletes consumed tactics by writing a filtered-down
    // object. Resolution applies segment values wholesale — batch union
    // must not change that, or consumed tactics would resurrect.
    const world = MockFactory.createWorld();
    world.competition = {
      ...(world.competition ?? {}),
      boutTactics: { consumed1: "aggressive", future1: "defensive" },
    } as WorldState["competition"];

    const preserved = Object.fromEntries(
      Object.entries(world.competition.boutTactics ?? {}).filter(([id]) => id === "future1")
    );
    const impact = createImpactBuilder("advanceBashoDay-shaped")
      .updateCompetition({ boutTactics: preserved })
      .build();
    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.competition.boutTactics).toEqual({ future1: "defensive" });
  });

  it("batch union does not resurrect keys across impacts when the LATER writer filtered deliberately and the earlier never had the key", () => {
    // Boundary documentation: union operates over the batch's patches.
    // A key that appears in NO patch but exists in the base entity is
    // unaffected by batch composition entirely — apply-time replacement
    // governs it. Pin the interaction explicitly so the contract is
    // unambiguous: a single filtered write in the batch deletes at apply.
    const world = MockFactory.createWorld();
    world.competition = {
      ...(world.competition ?? {}),
      boutTactics: { consumed1: "aggressive", future1: "defensive" },
    } as WorldState["competition"];

    const noopImpact = createImpactBuilder("noop").updateCompetition({ yokozunaVacancyStreak: 1 }).build();
    const filterImpact = createImpactBuilder("filter")
      .updateCompetition({ boutTactics: { future1: "defensive" } })
      .build();
    const merged = mergeImpacts([noopImpact, filterImpact]);
    const resolved = resolveImpacts(world, [merged]);
    expect(resolved.competition.boutTactics).toEqual({ future1: "defensive" });
  });
});

describe("sequenceImpacts — correct sequencing unchanged by deep batch union", () => {
  it("superset-shaped absolute snapshots still resolve to the latest writer", () => {
    // The canonical correct-composition pattern: each producer computes a
    // complete nested snapshot off the progressively-resolved world, so
    // union ≡ latest. Deep merge must be outcome-identical here.
    const r = MockFactory.createRikishi("r1", {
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

    const credit = (amount: number) => (w: WorldState): StateImpact => {
      const cur = w.rikishi.get(r.id)!.economics!;
      return createImpactBuilder(`credit-${amount}`)
        .updateRikishi(r.id, { economics: { ...cur, cash: cur.cash + amount } })
        .build();
    };

    const { impacts } = sequenceImpacts(world, [credit(100), credit(50)]);
    const merged = mergeImpacts(impacts);
    const resolved = resolveImpacts(world, [merged]);
    // 1000 + 100 + 50 — the second producer computed against the resolved
    // first write; last-wins and deep union agree exactly.
    expect(resolved.rikishi.get(r.id)!.economics!.cash).toBe(1150);
  });
});
