/**
 * Intra-builder deep-merge pins — §3 defect-class extinction (test-first RED).
 *
 * One ImpactBuilder folding two writes to the SAME entity must compose
 * disjoint nested subfields instead of wholesale-replacing the first write's
 * nested object. `updateRikishi`/`updateTrainingState` already deep-merge;
 * these tests pin the unified contract for EVERY entity channel.
 *
 * Contract being pinned:
 * - Same entity + same nested object key + disjoint leaf subfields → union.
 * - Same leaf subfield written twice → last-write-wins (documented, inherent).
 * - Arrays inside a nested object replace wholesale (never concat).
 */
import { describe, expect, it } from "vitest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";

describe("ImpactBuilder intra-builder deep merge — unified entity channels", () => {
  it("updateHeya composes disjoint welfareState subfields instead of discarding the first write", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { welfareState: { welfareRisk: 40 } });
    builder.updateHeya("h1", { welfareState: { activeDiet: "chanko" } });

    const update = builder.build().entities?.heyaUpdates?.get("h1") as
      | { welfareState?: Record<string, unknown> }
      | undefined;
    expect(update?.welfareState).toEqual({ welfareRisk: 40, activeDiet: "chanko" });
  });

  it("updateHeya still composes disjoint top-level fields (no regression)", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { funds: 1000 });
    builder.updateHeya("h1", { reputation: 50 });

    const update = builder.build().entities?.heyaUpdates?.get("h1");
    expect(update).toMatchObject({ funds: 1000, reputation: 50 });
  });

  it("updateStaff composes disjoint competenceBands subfields", () => {
    const builder = createImpactBuilder("t");
    builder.updateStaff("s1", { competenceBands: { primary: "strong" } });
    builder.updateStaff("s1", { competenceBands: { secondary: "serviceable" } });

    const update = builder.build().entities?.staffUpdates?.get("s1") as
      | { competenceBands?: Record<string, unknown> }
      | undefined;
    expect(update?.competenceBands).toEqual({ primary: "strong", secondary: "serviceable" });
  });

  it("updateOyakata composes disjoint memory subfields", () => {
    const builder = createImpactBuilder("t");
    builder.updateOyakata("o1", { memory: { lastExecutedAt: { finance: 10 } } });
    builder.updateOyakata("o1", { memory: { lastExecutedAt: { recruitment: 11 } } });

    const update = builder.build().entities?.oyakataUpdates?.get("o1") as
      | { memory?: { lastExecutedAt?: Record<string, number> } }
      | undefined;
    expect(update?.memory?.lastExecutedAt).toEqual({ finance: 10, recruitment: 11 });
  });

  it("updateSponsor composes disjoint nested subfields", () => {
    const builder = createImpactBuilder("t");
    builder.updateSponsor("sp1", { terms: { monthlyStipend: 500 } });
    builder.updateSponsor("sp1", { terms: { bonusPerWin: 20 } });

    const update = builder.build().entities?.sponsorUpdates?.get("sp1") as
      | { terms?: Record<string, unknown> }
      | undefined;
    expect(update?.terms).toEqual({ monthlyStipend: 500, bonusPerWin: 20 });
  });

  it("updateMyosekiStock composes disjoint nested subfields", () => {
    const builder = createImpactBuilder("t");
    builder.updateMyosekiStock("m1", { styleBonus: { power: 3 } });
    builder.updateMyosekiStock("m1", { styleBonus: { technique: 2 } });

    const update = builder.build().entities?.myosekiUpdates?.get("m1") as
      | { styleBonus?: Record<string, unknown> }
      | undefined;
    expect(update?.styleBonus).toEqual({ power: 3, technique: 2 });
  });

  it("same-leaf writes remain last-write-wins (documented inherent semantics)", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { welfareState: { welfareRisk: 40 } });
    builder.updateHeya("h1", { welfareState: { welfareRisk: 55 } });

    const update = builder.build().entities?.heyaUpdates?.get("h1") as
      | { welfareState?: { welfareRisk?: number } }
      | undefined;
    expect(update?.welfareState?.welfareRisk).toBe(55);
  });

  it("arrays inside nested objects replace wholesale — never concat", () => {
    const builder = createImpactBuilder("t");
    builder.updateHeya("h1", { activeLoans: [{ id: "l1" }] });
    builder.updateHeya("h1", { activeLoans: [{ id: "l2" }] });

    const update = builder.build().entities?.heyaUpdates?.get("h1") as
      | { activeLoans?: Array<{ id: string }> }
      | undefined;
    expect(update?.activeLoans).toEqual([{ id: "l2" }]);
  });

  it("builder.merge inherits deep composition — two merged impacts' disjoint nested writes compose", () => {
    const inner = createImpactBuilder("inner");
    inner.updateHeya("h1", { welfareState: { welfareRisk: 40 } });
    const outer = createImpactBuilder("outer");
    outer.merge(inner.build());
    outer.updateHeya("h1", { welfareState: { activeDiet: "chanko" } });

    const update = outer.build().entities?.heyaUpdates?.get("h1") as
      | { welfareState?: Record<string, unknown> }
      | undefined;
    expect(update?.welfareState).toEqual({ welfareRisk: 40, activeDiet: "chanko" });
  });

  it("builder.merge composes disjoint nested writes that both arrive via merge()", () => {
    const a = createImpactBuilder("a");
    a.updateHeya("h1", { welfareState: { welfareRisk: 40 } });
    const b = createImpactBuilder("b");
    b.updateHeya("h1", { welfareState: { activeDiet: "chanko" } });
    const outer = createImpactBuilder("outer");
    outer.merge(a.build());
    outer.merge(b.build());

    const update = outer.build().entities?.heyaUpdates?.get("h1") as
      | { welfareState?: Record<string, unknown> }
      | undefined;
    expect(update?.welfareState).toEqual({ welfareRisk: 40, activeDiet: "chanko" });
  });

  it("segment channels compose disjoint nested plain-object values intra-builder", () => {
    const builder = createImpactBuilder("t");
    builder.updateRecruitment({
      playerKnowledge: { scouting: { r1: { scoutingLevel: 10 } } },
    });
    builder.updateRecruitment({
      playerKnowledge: { scouting: { r2: { scoutingLevel: 20 } } },
    });

    const knowledge = builder.build().recruitmentUpdates?.playerKnowledge as
      | { scouting?: Record<string, { scoutingLevel: number }> }
      | undefined;
    expect(knowledge?.scouting?.r1).toEqual({ scoutingLevel: 10 });
    expect(knowledge?.scouting?.r2).toEqual({ scoutingLevel: 20 });
  });
});
