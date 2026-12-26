/**
 * Closure-on-failed-succession (Miyagino precedent).
 *
 * When a master is forced out with no eligible heir, the JSA lets an
 * already-dying stable fold — roster disperses via merger, the stable
 * archives into closedHeyas, the master's elder stock returns to the JSA
 * pool. Viable stables still get the trustee caretaker fallback.
 */

import { describe, it, expect } from "vitest";
import { DynastyService } from "@/engine/legacy/DynastyService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Heya } from "@/engine/types/heya";
import { SUCCESSION_CLOSURE_SANCTION_WEEKS } from "@/constants/engine/succession";
import { HEYA_FLOOR, MERGER_THRESHOLD } from "@/constants/engine/economic";
import { assertDefined } from "@tests/helpers/assertions";

const TRAITS = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function agingOyakata(id: string, heyaId: string): Oyakata {
  return createOyakataFixture(id, {
    heyaId,
    archetype: "traditionalist",
    traits: { ...TRAITS },
    age: 66,
    yearsInCharge: 12,
    shikona: "OldMaster",
    name: "OldMaster",
    tenure: {
      startedYear: 2,
      bashoServed: 30,
      championships: 0,
      sekitoriProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
  });
}

/** Jonidan roster filler — counts toward roster size but never an eligible heir. */
function rosterFiller(world: WorldState, heyaId: string, count: number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = `${heyaId}-r${i}`;
    const r = createRikishiFixture(id, { heyaId, division: "jonidan" });
    world.rikishi.set(id, r);
    world.activeRikishiIds.add(id);
    ids.push(id);
  }
  return ids;
}

function buildWorld(opts: {
  dyingId: string;
  fillerCount?: number;
  rosterSize?: number;
  welfareState?: NonNullable<Heya["welfareState"]>;
  prestigeBand?: string;
  branchedFromHeyaId?: string;
  isPlayer?: boolean;
  withStock?: boolean;
}): { world: WorldState; oya: Oyakata } {
  const world = createWorldFixture({ week: 10, year: 10 });
  const { dyingId } = opts;

  const oya = agingOyakata(`o-${dyingId}`, dyingId);
  world.oyakata.set(oya.id, oya);

  const rosterIds = rosterFiller(world, dyingId, opts.rosterSize ?? 0);
  const heya = createHeyaFixture(dyingId, {
    oyakataId: oya.id,
    rikishiIds: rosterIds,
    welfareState: opts.welfareState,
    prestigeBand: opts.prestigeBand as Heya["prestigeBand"],
    branchedFromHeyaId: opts.branchedFromHeyaId,
  });
  world.heyas.set(dyingId, heya);
  if (opts.isPlayer) world.playerHeyaId = dyingId;

  // Filler heyas — viable merger candidates (respected prestige, empty rosters).
  const fillers = opts.fillerCount ?? HEYA_FLOOR + 1;
  for (let i = 0; i < fillers; i++) {
    const fid = `filler-${i}`;
    if (fid === dyingId) continue;
    world.heyas.set(fid, createHeyaFixture(fid, { oyakataId: `f-oy-${i}` }));
  }

  if (opts.withStock) {
    world.economy.myosekiMarket = {
      stocks: {
        "ms-held": {
          id: "ms-held",
          name: "HeldElderName",
          prestigeTier: "modest",
          ownerId: oya.id,
          holderId: oya.id,
          status: "held",
        },
      },
      history: [],
    };
  }

  return { world, oya };
}

const SANCTIONED = (weeks: number) => ({
  welfareRisk: 85,
  activeDiet: "maintenance" as const,
  complianceState: "sanctioned" as const,
  weeksInState: weeks,
  lastReviewedWeek: 0,
});

describe("succession closure — dying stable folds instead of trustee", () => {
  it("closes a critically thin stable (roster <= 8) with no heir at 65", () => {
    const { world, oya } = buildWorld({ dyingId: "h-dying", rosterSize: 3 });
    const before = world.heyas.size;

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-dying")).toBe(false);
    expect(next.heyas.size).toBe(before - 1);
    const closed = next.closedHeyas?.get("h-dying");
    expect(typeof closed?.mergedInto).toBe("string");
    expect(next.oyakata.has(oya.id)).toBe(false);
  });

  it("closes a persistently sanctioned stable even with a full roster", () => {
    const { world } = buildWorld({
      dyingId: "h-sanc",
      rosterSize: 20,
      welfareState: SANCTIONED(SUCCESSION_CLOSURE_SANCTION_WEEKS),
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-sanc")).toBe(false);
    expect(typeof next.closedHeyas?.get("h-sanc")).toBe("object");
  });

  it("keeps a transiently sanctioned stable alive under a trustee", () => {
    const { world } = buildWorld({
      dyingId: "h-temp",
      rosterSize: 20,
      welfareState: SANCTIONED(SUCCESSION_CLOSURE_SANCTION_WEEKS - 1),
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-temp")).toBe(true);
    expect(next.heyas.get("h-temp")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("closes a prestige-collapsed stable whose roster is too thin to sustain", () => {
    // Roster 10 against a 26-man target: 10 ≤ target/2 — genuinely thin, so
    // prestige collapse + thin roster compound into the fold.
    const { world } = buildWorld({
      dyingId: "h-collapsed",
      rosterSize: 10,
      prestigeBand: "struggling",
    });
    world.heyas.set("h-collapsed", { ...world.heyas.get("h-collapsed")!, rosterTarget: 26 });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-collapsed")).toBe(false);
  });

  it("keeps a healthy stable alive under a trustee when no heir exists", () => {
    const { world } = buildWorld({ dyingId: "h-healthy", rosterSize: 20 });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-healthy")).toBe(true);
    expect(next.heyas.get("h-healthy")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("resets the underperformance clock on succession — the firing offense was the predecessor's", () => {
    // A board-mandated succession replaces the master BECAUSE of the streak;
    // the incoming trustee must not inherit the counter that fired the old
    // master, or the heya churns a trustee every check until it folds.
    const { world } = buildWorld({ dyingId: "h-churn", rosterSize: 20 });
    world.heyas.get("h-churn")!.consecutiveUnderperformanceBasho = 30;

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.get("h-churn")?.oyakataId).toContain("oyakata_trustee_");
    expect(next.heyas.get("h-churn")!.consecutiveUnderperformanceBasho).toBe(0);
  });

  it("a struggling-but-viable stable takes a trustee — prestige collapse alone is not death", () => {
    // Real JSA: a functioning 20-man roster always attracts a caretaker elder;
    // only a thin roster actually folds for heirlessness (Takanohana→Chiganoura).
    const { world } = buildWorld({
      dyingId: "h-struggling",
      rosterSize: 20,
      prestigeBand: "struggling",
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-struggling")).toBe(true);
    expect(next.heyas.get("h-struggling")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("a struggling stable with a thin roster still folds", () => {
    // Roster 12 against a 26-man target: 12 ≤ target/2 — genuinely thin.
    const { world } = buildWorld({
      dyingId: "h-thin",
      rosterSize: 12,
      prestigeBand: "struggling",
    });
    world.heyas.set("h-thin", { ...world.heyas.get("h-thin")!, rosterTarget: 26 });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-thin")).toBe(false);
    expect(typeof next.closedHeyas?.get("h-thin")).toBe("object");
  });

  it("closes a terminally insolvent AND thin stable at 65 — debt compounds a failing operation", () => {
    // Roster 12 against a 26-man target sits inside the collapse bound:
    // insolvency + thin = dying. Same MERGER_THRESHOLD line as the
    // post-basho insolvency review.
    const { world } = buildWorld({ dyingId: "h-bankrupt", rosterSize: 12 });
    world.heyas.set("h-bankrupt", {
      ...world.heyas.get("h-bankrupt")!,
      rosterTarget: 26,
      funds: MERGER_THRESHOLD - 1,
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-bankrupt")).toBe(false);
    expect(typeof next.closedHeyas?.get("h-bankrupt")).toBe("object");
  });

  it("keeps a small stable at its design roster alive — viability is target-relative, not absolute", () => {
    // Regression pin (probe-attrition): HEYA_ROSTER_TARGETS seeds real
    // stables at 5-9 men by design. A 6-man stable at target=6 held the
    // absolute ≤8 fold bound and folded on its first oyakata loss — the
    // 45→10 league die-off that collapsed the demographic floor. At
    // ≥half its target it is a functioning room and gets a caretaker.
    const { world } = buildWorld({ dyingId: "h-small", rosterSize: 6 });
    world.heyas.set("h-small", { ...world.heyas.get("h-small")!, rosterTarget: 6 });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-small")).toBe(true);
    expect(next.heyas.get("h-small")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("keeps an insolvent-but-healthy stable alive under a trustee — debt alone is not death", () => {
    // Roster 20 clears every roster bound: a functioning stable gets a
    // caretaker; its pure-debt fate belongs to the post-basho insolvency
    // review, which evaluates terminal equity at any roster size.
    const { world } = buildWorld({ dyingId: "h-indebted", rosterSize: 20 });
    world.heyas.set("h-indebted", {
      ...world.heyas.get("h-indebted")!,
      funds: MERGER_THRESHOLD - 1,
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-indebted")).toBe(true);
    expect(next.heyas.get("h-indebted")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("keeps a merely-tight stable alive under a trustee — debt above the line is not death", () => {
    const { world } = buildWorld({ dyingId: "h-tight", rosterSize: 20 });
    world.heyas.set("h-tight", {
      ...world.heyas.get("h-tight")!,
      funds: MERGER_THRESHOLD + 1,
    });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-tight")).toBe(true);
    expect(next.heyas.get("h-tight")?.oyakataId).toContain("oyakata_trustee_");
  });

  it("never closes the player heya (dynasty frame)", () => {
    const { world } = buildWorld({ dyingId: "h-player", rosterSize: 2, isPlayer: true });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-player")).toBe(true);
  });

  it("folds a branch back into its parent stable when the parent has room", () => {
    const { world } = buildWorld({ dyingId: "h-branch", rosterSize: 2 });
    // Parent exists among fillers — retag one as the recorded mother stable.
    const parent = createHeyaFixture("h-mother", { oyakataId: "m-oy" });
    world.heyas.set("h-mother", parent);
    const branch = world.heyas.get("h-branch")!;
    world.heyas.set("h-branch", { ...branch, branchedFromHeyaId: "h-mother" });

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.closedHeyas?.get("h-branch")?.mergedInto).toBe("h-mother");
  });

  it("returns the master's held elder stock to the JSA pool on closure", () => {
    const { world, oya } = buildWorld({ dyingId: "h-stock", rosterSize: 2, withStock: true });
    expect(world.economy.myosekiMarket?.stocks["ms-held"].holderId).toBe(oya.id);

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    const stock = next.economy.myosekiMarket?.stocks["ms-held"];
    expect(stock?.status).toBe("available");
    expect(stock?.ownerId).toBe("JSA");
    expect(stock?.holderId).toBe("JSA");
  });

  it("keeps a dying stable alive at HEYA_FLOOR (runaway-collapse guard)", () => {
    const { world } = buildWorld({
      dyingId: "h-floor",
      rosterSize: 0,
      fillerCount: HEYA_FLOOR - 1,
    });
    expect(world.heyas.size).toBe(HEYA_FLOOR);

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    expect(next.heyas.has("h-floor")).toBe(true);
  });

  it("folds a full-roster closure wholesale into the merger target — no cap, no forced retirement", () => {
    const { world } = buildWorld({
      dyingId: "h-full",
      rosterSize: 30,
      fillerCount: HEYA_FLOOR,
      welfareState: SANCTIONED(SUCCESSION_CLOSURE_SANCTION_WEEKS),
    });
    // Real JSA has no roster cap: every rikishi in the closing stable moves
    // to the receiving heya regardless of its size.
    for (let i = 0; i < HEYA_FLOOR; i++) {
      const fid = `filler-${i}`;
      const ids = rosterFiller(world, fid, 30);
      world.heyas.set(fid, { ...world.heyas.get(fid)!, rikishiIds: ids });
    }
    const sourceIds = [...(world.heyas.get("h-full")!.rikishiIds ?? [])];
    expect(sourceIds.length).toBe(30);

    const next = resolveImpacts(world, [DynastyService.tickSuccessionCheck(world)]);

    // Stable still folded.
    expect(next.heyas.has("h-full")).toBe(false);
    const targetId = next.closedHeyas?.get("h-full")?.mergedInto;
    expect(typeof targetId).toBe("string");

    // Every former roster member transferred — nobody force-retired, nobody
    // hard-deleted.
    for (const id of sourceIds) {
      const active = next.rikishi.get(id);
      expect(assertDefined(active).heyaId).toBe(targetId);
      expect(next.activeRikishiIds.has(id)).toBe(true);
    }
  });
});
