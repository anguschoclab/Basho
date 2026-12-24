/**
 * D23 Lever 1a — agency memory forgiveness.
 *
 * The sanction-trap anatomy (docs/audit, probe-sanction-attribution) showed
 * the ratchet engine: `deniedCount` was cumulative-permanent, so restlessness
 * kept a floor of denied × 12 forever and the transfer-request denial loop
 * self-sustained independent of current behavior — remediation was never
 * rewarded. These pins define the forgiveness semantics:
 *
 * - a week with no fresh denial decays deniedCount by one;
 * - a granted request actively makes amends (deniedCount −1);
 * - fresh denials interrupt nothing permanent — memory reflects RECENT
 *   treatment, so a stable that reforms sees the incident machine starve,
 *   while ongoing denial keeps it fed through the stress coupling.
 */

import { describe, it, expect } from "vitest";
import { deriveDisposition } from "@/engine/npc/agency/RikishiAgencyService";
import { applyRequestOutcome } from "@/engine/npc/agency/requests";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { rikishiCodec } from "@/engine/persistence/codec/rikishiCodec";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RikishiRequest } from "@/engine/npc/agency/types";

function worldWithRikishi(r: Rikishi, week = 20): WorldState {
  const world = createWorldFixture({ cyclePhase: "interim", week });
  world.rikishi = new Map([[r.id, r]]);
  world.heyas.set("h-npc", createHeyaFixture("h-npc", { rikishiIds: [r.id] }));
  return world;
}

function deniedRikishi(deniedCount: number, lastDeniedWeek?: number): Rikishi {
  return createRikishiFixture("r1", {
    id: "r1",
    heyaId: "h-npc",
    agency: {
      satisfaction: 30,
      restlessness: 80,
      loyaltyBand: "restless",
      deniedCount,
      grantedCount: 0,
      ...(lastDeniedWeek !== undefined ? { lastDeniedWeek } : {}),
    },
  });
}

describe("deriveDisposition — denial memory decay", () => {
  it("decays deniedCount by one when no denial occurred in the prior week", () => {
    const r = deniedRikishi(3, 10); // last denied week 10; now week 20
    const world = worldWithRikishi(r, 20);
    const d = deriveDisposition(world, world.rikishi.get("r1")!);
    expect(d.deniedCount).toBe(2);
  });

  it("decays one step per weekly evaluation regardless of elapsed time", () => {
    // The phase evaluates every rikishi every week, so per-evaluation single
    // step IS per-week decay in production — no catch-up compounding.
    const r = deniedRikishi(4, 17);
    const world = worldWithRikishi(r, 20);
    const d = deriveDisposition(world, world.rikishi.get("r1")!);
    expect(d.deniedCount).toBe(3);
  });

  it("does not decay below zero", () => {
    const r = deniedRikishi(1, 5);
    const world = worldWithRikishi(r, 20);
    const d = deriveDisposition(world, world.rikishi.get("r1")!);
    expect(d.deniedCount).toBe(0);
  });

  it("does not decay in the same week as a fresh denial", () => {
    const r = deniedRikishi(3, 20); // denied THIS week
    const world = worldWithRikishi(r, 20);
    const d = deriveDisposition(world, world.rikishi.get("r1")!);
    expect(d.deniedCount).toBe(3);
  });

  it("treats legacy state without lastDeniedWeek as long-past — decay applies", () => {
    const r = deniedRikishi(3); // no lastDeniedWeek at all
    const world = worldWithRikishi(r, 20);
    const d = deriveDisposition(world, world.rikishi.get("r1")!);
    expect(d.deniedCount).toBe(2);
  });

  it("restlessness floor falls as the memory decays", () => {
    const fresh = deniedRikishi(4, 20);
    const healed = deniedRikishi(0, 5);
    const world = worldWithRikishi(fresh, 20);
    const dFresh = deriveDisposition(world, fresh);
    const dHealed = deriveDisposition(world, healed);
    // denied × 12 is the permanent floor term — four remembered denials must
    // produce materially more restlessness than a fully forgiven record.
    expect(dFresh.restlessness - dHealed.restlessness).toBeGreaterThanOrEqual(36);
  });
});

describe("applyRequestOutcome — grant amends", () => {
  const GRANT_REQ: RikishiRequest = {
    id: "req-rest-1",
    rikishiId: "r1",
    heyaId: "h-npc",
    type: "request_rest",
    createdWeek: 20,
    reason: "fatigue",
  };

  it("a granted request reduces deniedCount by one (making amends)", () => {
    const world = worldWithRikishi(deniedRikishi(3, 12), 20);
    const builder = createImpactBuilder("test");
    applyRequestOutcome(world, builder, GRANT_REQ, true);
    const next = resolveImpacts(world, [builder.build()]);
    expect(next.rikishi.get("r1")!.agency?.deniedCount).toBe(2);
    expect(next.rikishi.get("r1")!.agency?.grantedCount).toBe(1);
  });

  it("grant amends never drive deniedCount negative", () => {
    const world = worldWithRikishi(deniedRikishi(0, 12), 20);
    const builder = createImpactBuilder("test");
    applyRequestOutcome(world, builder, GRANT_REQ, true);
    const next = resolveImpacts(world, [builder.build()]);
    expect(next.rikishi.get("r1")!.agency?.deniedCount).toBe(0);
  });

  it("a denial records lastDeniedWeek for the decay bookkeeping", () => {
    const world = worldWithRikishi(deniedRikishi(1, 5), 20);
    const builder = createImpactBuilder("test");
    applyRequestOutcome(world, builder, GRANT_REQ, false);
    const next = resolveImpacts(world, [builder.build()]);
    expect(next.rikishi.get("r1")!.agency?.lastDeniedWeek).toBe(20);
    expect(next.rikishi.get("r1")!.agency?.deniedCount).toBe(2);
  });
  it("lastDeniedWeek round-trips through the save codec", () => {
    const r = deniedRikishi(2, 5);
    r.agency!.lastDeniedWeek = 17;
    const decoded = rikishiCodec.decode(rikishiCodec.encode(r, "r"), "r");
    expect(decoded.agency?.lastDeniedWeek).toBe(17);
    expect(decoded.agency?.deniedCount).toBe(2);
  });
});
