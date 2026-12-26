/**
 * Heir-loan guardrail pins (Commit 8).
 *
 * planHeirLoans is the league's only mechanism for redistributing the
 * eligible-heir bench to heirless stables before the succession gate fires.
 * These pins lock the current funnel contract — trigger windows, donor
 * gates, viability bar — so the funnel repair can be measured against
 * deliberate behavior change rather than drift.
 */

import { describe, it, expect } from "vitest";
import { planHeirLoans } from "@/engine/legacy/heirLoans";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { IchimonName } from "@/engine/types/economy";

/** Test-fixture accessors — fail loudly instead of non-null asserting. */
function mustHeya(world: WorldState, id: string) {
  const h = world.heyas.get(id);
  if (!h) throw new Error(`fixture missing heya ${id}`);
  return h;
}
function mustOya(world: WorldState, id: string) {
  const o = world.oyakata.get(id);
  if (!o) throw new Error(`fixture missing oyakata ${id}`);
  return o;
}
/** Tenure accessor for fixture mutation — masters built by masterOyakata always carry one. */
function mustOyaTenure(o: Oyakata) {
  if (!o.tenure) throw new Error("fixture oyakata missing tenure");
  return o.tenure;
}
/** Arrange a heya's roster in one call — the fixture write idiom. */
function setRoster(world: WorldState, heyaId: string, ids: string[]): void {
  mustHeya(world, heyaId).rikishiIds = ids;
}

const TRAITS = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function masterOyakata(id: string, heyaId: string, age: number, extra: Partial<Oyakata> = {}): Oyakata {
  return createOyakataFixture(id, {
    heyaId,
    age,
    yearsInCharge: 10,
    tenure: {
      startedYear: 1,
      bashoServed: 20,
      championships: 0,
      sekitoriProduced: 0,
      sanyakuProduced: 0,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
    ...extra,
  });
}

/** Jonidan roster filler — counts toward roster size, never heir/donor material. */
function addFiller(world: WorldState, heyaId: string, count: number, tag: string): string[] {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = `${heyaId}-${tag}${i}`;
    const r = createRikishiFixture(id, { heyaId, division: "jonidan" });
    world.rikishi.set(id, r);
    world.activeRikishiIds.add(id);
    ids.push(id);
  }
  return ids;
}

/** A domestic inherit-bar veteran: 12+ makuuchi basho, Japanese, sekitori. */
function donorRikishi(
  world: WorldState,
  id: string,
  heyaId: string,
  overrides: Partial<Rikishi> = {}
): Rikishi {
  const r = createRikishiFixture(id, {
    heyaId,
    division: "makuuchi",
    birthYear: 10 - 34,
    nationality: "Japan",
    makuuchiBashoCount: 14,
    sekitoriBashoCount: 20,
    ...overrides,
  });
  world.rikishi.set(id, r);
  world.activeRikishiIds.add(id);
  return r;
}

interface Rig {
  world: WorldState;
  receiverId: string;
  donorHeyaId: string;
}

/**
 * Two-heya rig: receiver master at `receiverMasterAge` with a roster of
 * `receiverRoster` fillers (viability bar via rosterTarget 20 → bar 8),
 * donor heya master 45 (decade-plus runway → depth check auto-passes).
 */
function buildRig(opts: {
  receiverMasterAge?: number;
  receiverMasterExtra?: Partial<Oyakata>;
  receiverRoster?: number;
  receiverRosterTarget?: number;
  donorMasterAge?: number;
  receiverIchimon?: IchimonName;
  donorIchimon?: IchimonName;
}): Rig {
  const world = createWorldFixture({ week: 10, year: 10 });
  const receiverId = "h-receiver";
  const donorHeyaId = "h-donor";

  const receiverMaster = masterOyakata(
    "o-receiver",
    receiverId,
    opts.receiverMasterAge ?? 64,
    opts.receiverMasterExtra
  );
  world.oyakata.set(receiverMaster.id, receiverMaster);
  const receiverFillers = addFiller(world, receiverId, opts.receiverRoster ?? 10, "f");
  world.heyas.set(
    receiverId,
    createHeyaFixture(receiverId, {
      oyakataId: receiverMaster.id,
      rikishiIds: receiverFillers,
      rosterTarget: opts.receiverRosterTarget ?? 20,
      ichimon: opts.receiverIchimon,
    })
  );

  const donorMaster = masterOyakata("o-donor", donorHeyaId, opts.donorMasterAge ?? 45);
  world.oyakata.set(donorMaster.id, donorMaster);
  world.heyas.set(
    donorHeyaId,
    createHeyaFixture(donorHeyaId, {
      oyakataId: donorMaster.id,
      rikishiIds: [],
      ichimon: opts.donorIchimon,
    })
  );

  return { world, receiverId, donorHeyaId };
}

function applyLoans(world: WorldState): WorldState {
  return resolveImpacts(world, [planHeirLoans(world)]);
}

function donorHeyaRoster(world: WorldState, heyaId: string): string[] {
  return (world.heyas.get(heyaId)?.rikishiIds ?? []);
}

describe("heir loans — trigger guardrails", () => {
  it("fires at the age-64 cliff: heirless viable stable receives the donor", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
    expect(donorHeyaRoster(next, donorHeyaId)).not.toContain(donor.id);
    expect(next.rikishi.get(donor.id)?.heyaId).toBe(receiverId);
  });

  it("does not fire below the cliff: master 63 keeps his roster untouched", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverMasterAge: 63 });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
    expect(donorHeyaRoster(next, donorHeyaId)).toContain(donor.id);
  });

  it("fires on jun-toshiyori expiry even below the age cliff", () => {
    const { world, receiverId, donorHeyaId } = buildRig({
      receiverMasterAge: 55,
      receiverMasterExtra: { elderStatus: "jun_toshiyori", elderExpiryYear: 10 },
    });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });

  it("does not fire for jun-toshiyori before expiry", () => {
    const { world, receiverId, donorHeyaId } = buildRig({
      receiverMasterAge: 55,
      receiverMasterExtra: { elderStatus: "jun_toshiyori", elderExpiryYear: 11 },
    });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });

  it("does not fire when the stable has a qualified heir already", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    // Internal heir: member + sekitori + meets the inherit bar.
    donorRikishi(world, "internal-heir", receiverId);
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });

  it("never touches the player heya", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    world.playerHeyaId = receiverId;
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });
});

describe("heir loans — donor gates", () => {
  it("excludes foreign donors", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const foreign = donorRikishi(world, "cand-f", donorHeyaId, {
      nationality: "Mongolia",
    });
    setRoster(world, donorHeyaId, [foreign.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(foreign.id);
  });

  it("admits naturalized citizens (citizenshipStatus dual/native)", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const nat = donorRikishi(world, "cand-n", donorHeyaId, {
      nationality: "Mongolia",
      citizenshipStatus: "native",
    });
    setRoster(world, donorHeyaId, [nat.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(nat.id);
  });

  it("excludes donors below 26", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const young = donorRikishi(world, "cand-y", donorHeyaId, { birthYear: 10 - 25 });
    setRoster(world, donorHeyaId, [young.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(young.id);
  });

  it("excludes donors at the retirement cliff themselves (58+)", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const old = donorRikishi(world, "cand-o", donorHeyaId, { birthYear: 10 - 58 });
    setRoster(world, donorHeyaId, [old.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(old.id);
  });

  it("excludes candidates below the inherit bar", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const thin = donorRikishi(world, "cand-t", donorHeyaId, {
      makuuchiBashoCount: 5,
      sekitoriBashoCount: 8,
    });
    setRoster(world, donorHeyaId, [thin.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(thin.id);
  });

  it("depth protection: donor heya master at the cliff with no other heir keeps his man", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ donorMasterAge: 63 });
    const only = donorRikishi(world, "cand-only", donorHeyaId);
    setRoster(world, donorHeyaId, [only.id]);

    const next = applyLoans(world);
    // Donor heya master is 63 (>= trigger-2) with no OTHER qualified heir —
    // lending the only candidate would leave that stable heirless itself.
    expect(donorHeyaRoster(next, donorHeyaId)).toContain(only.id);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(only.id);
  });

  it("depth protection: donor heya facing its own board exit keeps its only heir", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ donorMasterAge: 50 });
    // Donor master is young (no age pressure) but scandal-imminent.
    const donorMaster = mustOya(world, "o-donor");
    donorMaster.tenure = { ...mustOyaTenure(donorMaster), majorScandals: 2 };
    const only = donorRikishi(world, "cand-only", donorHeyaId);
    setRoster(world, donorHeyaId, [only.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, donorHeyaId)).toContain(only.id);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(only.id);
  });

  it("depth passes when the donor heya has a second qualified heir", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ donorMasterAge: 63 });
    const spare = donorRikishi(world, "cand-spare", donorHeyaId);
    const loaned = donorRikishi(world, "cand-loaned", donorHeyaId, { birthYear: 10 - 30 });
    setRoster(world, donorHeyaId, [spare.id, loaned.id]);

    const next = applyLoans(world);
    const receiverRoster = donorHeyaRoster(next, receiverId);
    // One of the two moves; the donor stable keeps the other.
    const moved = [spare.id, loaned.id].filter((id) => receiverRoster.includes(id));
    expect(moved.length).toBe(1);
  });

  it("ichimon preference: same-ichimon donor wins over a prime-age outsider", () => {
    const { world, receiverId, donorHeyaId } = buildRig({
      receiverIchimon: "Dewanoumi",
      donorIchimon: "Dewanoumi",
    });
    // Same-ichimon donor off-prime (age 44) vs would-be prime-age outsider —
    // single donor heya here, so the outsider lives in a third heya.
    const clan = donorRikishi(world, "cand-clan", donorHeyaId, { birthYear: 10 - 44 });
    setRoster(world, donorHeyaId, [clan.id]);

    const thirdId = "h-third";
    const thirdMaster = masterOyakata("o-third", thirdId, 45);
    world.oyakata.set(thirdMaster.id, thirdMaster);
    world.heyas.set(
      thirdId,
      createHeyaFixture(thirdId, {
        oyakataId: thirdMaster.id,
        rikishiIds: [],
        ichimon: "Tokitsukaze",
      })
    );
    const outsider = donorRikishi(world, "cand-out", thirdId, { birthYear: 10 - 36 });
    setRoster(world, thirdId, [outsider.id]);

    const next = applyLoans(world);
    const receiverRoster = donorHeyaRoster(next, receiverId);
    expect(receiverRoster).toContain(clan.id);
    expect(receiverRoster).not.toContain(outsider.id);
  });

  it("prime-age proximity breaks ties within the same ichimon status", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    const prime = donorRikishi(world, "cand-prime", donorHeyaId, { birthYear: 10 - 36 });
    const offprime = donorRikishi(world, "cand-off", donorHeyaId, { birthYear: 10 - 50 });
    setRoster(world, donorHeyaId, [prime.id, offprime.id]);

    const next = applyLoans(world);
    const receiverRoster = donorHeyaRoster(next, receiverId);
    expect(receiverRoster).toContain(prime.id);
    expect(receiverRoster).not.toContain(offprime.id);
  });

  it("never loans a rikishi back to a heya he already belongs to or came from", () => {
    const { world, receiverId, donorHeyaId } = buildRig({});
    // Alumnus of the receiver: heyaHistory includes the receiver — excluded.
    const alumnus = donorRikishi(world, "cand-alum", donorHeyaId, {
      heyaHistory: [{ heyaId: receiverId, joinWeek: 1, leaveWeek: 5 }],
    });
    setRoster(world, donorHeyaId, [alumnus.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(alumnus.id);
  });
});

describe("heir loans — viability bar", () => {
  it("excludes stables at/below the closure bar (roster <= min(8, target/2))", () => {
    // rosterTarget 20 → bar 8. Roster exactly 8 → NOT viable.
    const { world, receiverId, donorHeyaId } = buildRig({ receiverRoster: 8 });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });

  it("admits stables one above the bar", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverRoster: 9 });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });

  it("small-target stables use the relative bar (target 10 → bar 5)", () => {
    const { world, receiverId, donorHeyaId } = buildRig({
      receiverRoster: 6,
      receiverRosterTarget: 10,
    });
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    // roster 6 > min(8, 5) = 5 → viable.
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });

  it("excludes persistently sanctioned stables regardless of roster", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverRoster: 12 });
    const heya = mustHeya(world, receiverId);
    heya.welfareState = {
      welfareRisk: 90,
      activeDiet: "maintenance",
      complianceState: "sanctioned",
      weeksInState: 30,
      lastReviewedWeek: 0,
    };
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });
});

describe("heir loans — board-forced succession engagement (Commit 8 repair)", () => {
  /**
   * Autopsy measurement (probe-closure-autopsy, 10yr diagnostic seed): every
   * one of 13 closures was a forced-early exit — the age-cliff loan funnel
   * works, but masters forced out by the board (repeated insolvency while
   * still drowning, scandal accumulation, chronic underperformance) never
   * see a rescue window because the loan trigger is age-gated at 64+. Real
   * ichimon arrange successors for viable stables before the axe — the
   * clan's collective interest. The loan trigger must cover imminent board
   * triggers, not just the age cliff.
   */
  function insolventMasterRig(): Rig {
    const rig = buildRig({ receiverMasterAge: 55 });
    const master = mustOya(rig.world, "o-receiver");
    master.tenure = { ...mustOyaTenure(master), insolvencyEvents: 3 };
    const heya = mustHeya(rig.world, rig.receiverId);
    heya.funds = -10_000_000; // below LOAN_ISSUANCE_THRESHOLD — still drowning
    return rig;
  }

  it("fires when the master faces a board-mandated insolvency exit below the age cliff", () => {
    const { world, receiverId, donorHeyaId } = insolventMasterRig();
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });

  it("does not fire for insolvency events when the stable has recovered", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverMasterAge: 55 });
    const master = mustOya(world, "o-receiver");
    master.tenure = { ...mustOyaTenure(master), insolvencyEvents: 3 };
    mustHeya(world, receiverId).funds = 5_000_000; // recovered — board has no case
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });

  it("does not fire below the insolvency-events threshold even while drowning", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverMasterAge: 55 });
    const master = mustOya(world, "o-receiver");
    master.tenure = { ...mustOyaTenure(master), insolvencyEvents: 2 };
    mustHeya(world, receiverId).funds = -10_000_000;
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).not.toContain(donor.id);
  });

  it("fires for scandal-mandated exits below the age cliff", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverMasterAge: 50 });
    const master = mustOya(world, "o-receiver");
    master.tenure = { ...mustOyaTenure(master), majorScandals: 2 };
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });

  it("fires for chronic-underperformance exits below the age cliff", () => {
    const { world, receiverId, donorHeyaId } = buildRig({ receiverMasterAge: 50 });
    mustHeya(world, receiverId).consecutiveUnderperformanceBasho = 24;
    const donor = donorRikishi(world, "cand-1", donorHeyaId);
    setRoster(world, donorHeyaId, [donor.id]);

    const next = applyLoans(world);
    expect(donorHeyaRoster(next, receiverId)).toContain(donor.id);
  });
});
