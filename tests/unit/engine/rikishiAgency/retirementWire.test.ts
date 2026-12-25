/**
 * retirementWire.test.ts
 * ======================
 * Failing-first pins for W3 — wiring granted retirement considerations into
 * actual retirement.
 *
 * Pre-fix state: a granted `retirement_consideration` request wrote
 * `retirementPlanned: true` — a dead write, read nowhere in the engine. The
 * honored request evaporated: the rikishi who won their oyakata's blessing
 * to retire simply kept fighting. The canonical retirement-intent channel
 * already exists — `pendingIntaiReason` is codec-persisted and honored
 * unconditionally by the processAllRetirements basho-end batch — so the wire
 * is a one-line semantic: grant writes the intent channel.
 *
 * Design decisions pinned here:
 *  - The grant sets `pendingIntaiReason` ONLY — no kyujo coupling even
 *    mid-basho. A retirement consideration is a private conversation, not a
 *    public intai announcement; the announcement/media machinery belongs to
 *    the basho-end processing that honors the flag. (The mid-basho intai
 *    gate's immediate withdrawal is for public announcements.)
 *  - The reason string is deliberately distinct for measurement bucketing:
 *    probe-attrition decomposes retirements by exact reason string.
 *  - The dead `retirementPlanned` field is removed outright (zero save
 *    compatibility constraints) — the codec round-trip pins its absence.
 */

import { describe, it, expect } from "vitest";
import { applyRequestOutcome } from "@/engine/npc/agency/requests";
import { generateRequests } from "@/engine/npc/agency/RikishiAgencyService";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  detectDueDecisions,
  resolveLoopDecision,
} from "@/engine/npc/decision/LoopDecisionEngine";
import { processAllRetirements } from "@/engine/lifecycle/processRetirements";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import { rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";
import type { WorldState } from "@/engine/types/world";
import type { RikishiRequest } from "@/engine/npc/agency/types";
import { assertDefined } from "@tests/helpers/assertions";

const RETIRE_REQ: RikishiRequest = {
  id: "req-ret-1",
  rikishiId: "r1",
  heyaId: "h1",
  type: "retirement_consideration",
  createdWeek: 10,
  reason: "age_satisfaction",
};

function grantWorld(opts: { cyclePhase?: WorldState["cyclePhase"] } = {}): WorldState {
  const world = createWorldFixture({ cyclePhase: opts.cyclePhase ?? "interim", week: 10 });
  const r = createRikishiFixture("r1", {
    id: "r1",
    heyaId: "h1",
    birthYear: 1990,
    division: "makuuchi",
    rank: "maegashira",
  });
  world.rikishi = new Map([[r.id, r]]);
  world.activeRikishiIds = new Set(["r1"]);
  world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["r1"] }));
  world.playerHeyaId = "h1";
  world.decisions.pendingRikishiRequests = [RETIRE_REQ];
  return world;
}

function applyOutcome(world: WorldState, granted: boolean) {
  const builder = createImpactBuilder("test");
  applyRequestOutcome(world, builder, RETIRE_REQ, granted);
  return resolveImpacts(world, [builder.build()]);
}

function rikishiOf(world: WorldState, id = "r1") {
  return assertDefined(world.rikishi.get(id), `rikishi ${id} exists in fixture`);
}

describe("retirement_consideration generation — the channel must actually fire", () => {
  /**
   * Pin for the canonical-age conversion: the generation rule read the
   * derived `r.age` artifact — populated at genesis/intake and mirrored
   * annually, but unreliable for mid-year construction paths and stale up
   * to a year intra-year. Engine-wide age truth is world.year - birthYear,
   * computed at point of use; the artifact itself is extinct.
   */
  it("a 35-year-old discontented rikishi generates the consideration", () => {
    const world = grantWorld();
    const r = rikishiOf(world);
    r.birthYear = (world.year ?? 2050) - 35;
    const disposition = {
      satisfaction: 25,
      restlessness: 60,
      loyaltyBand: "restless" as const,
      deniedCount: 1,
      grantedCount: 0,
    };
    const out = generateRequests(world, r, disposition, new Set());
    expect(out.some((q) => q.type === "retirement_consideration")).toBe(true);
  });

  it("a 30-year-old discontented rikishi does not — age gate intact", () => {
    const world = grantWorld();
    const r = rikishiOf(world);
    r.birthYear = (world.year ?? 2050) - 30;
    const disposition = {
      satisfaction: 25,
      restlessness: 60,
      loyaltyBand: "restless" as const,
      deniedCount: 1,
      grantedCount: 0,
    };
    const out = generateRequests(world, r, disposition, new Set());
    expect(out.some((q) => q.type === "retirement_consideration")).toBe(false);
  });
});

describe("retirement_consideration grant — the wire (W3)", () => {
  it("grant sets pendingIntaiReason with the honored-request reason", () => {
    const next = applyOutcome(grantWorld(), true);
    expect(rikishiOf(next).pendingIntaiReason).toBe("Honored retirement request");
  });

  it("deny sets no retirement intent", () => {
    const next = applyOutcome(grantWorld(), false);
    expect(rikishiOf(next).pendingIntaiReason).toBeUndefined();
  });

  it("grant does not kyujo-withdraw even mid-basho — private consideration, not announcement", () => {
    const world = grantWorld({ cyclePhase: "active_basho" });
    const next = applyOutcome(world, true);
    const r = rikishiOf(next);
    expect(r.pendingIntaiReason).toBe("Honored retirement request");
    expect(r.isKyujo).not.toBe(true);
    expect(r.kyujoReason).not.toBe("intai");
  });

  it("the basho-end batch retires the flagged rikishi with full bookkeeping", () => {
    const granted = applyOutcome(grantWorld(), true);
    // Control: the wire actually fired.
    expect(rikishiOf(granted).pendingIntaiReason).toBe("Honored retirement request");

    const { impact, vacanciesByHeyaId } = processAllRetirements(granted);
    const next = resolveImpacts(granted, [impact]);

    // Full retirement bookkeeping: parked in historicalRikishi, dropped from
    // the active set, and the vacancy counted for roster refill.
    expect(next.activeRikishiIds.has("r1")).toBe(false);
    expect(next.historicalRikishi.has("r1")).toBe(true);
    expect(vacanciesByHeyaId?.["h1"]).toBe(1);
    const summary = next.historicalRikishi.get("r1") as { retirementReason?: string };
    expect(summary?.retirementReason).toBe("Honored retirement request");
  });

  it("player-path grant produces the identical wire — parity by construction", () => {
    const world = grantWorld();
    const due = detectDueDecisions(world);
    const d = assertDefined(due.find((x) => x.type === "rikishi_request"));
    world.decisions.pendingDecisions = due;
    const next = resolveImpacts(world, [resolveLoopDecision(world, d.id, "grant")]);
    expect(rikishiOf(next).pendingIntaiReason).toBe("Honored retirement request");
  });

  it("pendingIntaiReason survives the codec round-trip; retirementPlanned is gone", () => {
    const next = applyOutcome(grantWorld(), true);
    const r = rikishiOf(next);
    const roundTripped = rikishiCodec.decode(rikishiCodec.encode(r, "r"), "r");
    expect(roundTripped.pendingIntaiReason).toBe("Honored retirement request");
    expect("retirementPlanned" in roundTripped).toBe(false);
  });
});
