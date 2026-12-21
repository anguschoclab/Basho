/**
 * useSponsorsDerived.test.tsx
 *
 * V22-20 — active/ended/departed sponsor derivation for SponsorsPanel.
 *
 * The hook must classify relationships by what they actually are: open-ended
 * and future-dated finite contracts are active; only expired finite contracts
 * are ended. Churned sponsors are surfaced through canonical departure
 * metadata even though churn removes the relationship itself. The kōenkai
 * must be found through the canonical key path (`heya.koenkaiId` → koenkais
 * map) — the map is keyed by kōenkai id, never by heya id.
 */

import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useSponsorsDerived } from "@/hooks/useSponsorsDerived";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Sponsor, SponsorRelationship, Koenkai } from "@/engine/types/sponsors";
import type { WorldState } from "@/engine/types/world";

const PLAYER_HEYA = "h1";
const WEEK = 20;

function rel(
  sponsorId: string,
  overrides: Partial<SponsorRelationship> = {}
): SponsorRelationship {
  return MockFactory.createSponsorRelationship(`rel_${sponsorId}`, {
    sponsorId,
    targetType: "heya",
    targetId: PLAYER_HEYA,
    strength: 3,
    startedAtTick: 2,
    ...overrides,
  });
}

function sponsor(id: string, relationships: SponsorRelationship[], overrides: Partial<Sponsor> = {}): Sponsor {
  return MockFactory.createSponsor(id, { relationships, ...overrides });
}

function worldWith(
  sponsors: Sponsor[],
  koenkai?: Koenkai
): WorldState {
  const heya = mockHeya(PLAYER_HEYA, {
    ...(koenkai ? { koenkaiId: koenkai.koenkaiId } : {}),
  });
  return makeMockWorld({
    playerHeyaId: PLAYER_HEYA,
    week: WEEK,
    heyas: new Map([[PLAYER_HEYA, heya]]),
    economy: {
      sponsorPool: {
        sponsors: new Map(sponsors.map((s) => [s.sponsorId, s])),
        koenkais: koenkai ? new Map([[koenkai.koenkaiId, koenkai]]) : new Map(),
      },
    },
  });
}

function derive(world: WorldState) {
  const { result } = renderHook(() => useSponsorsDerived(world, PLAYER_HEYA));
  return result.current;
}

describe("useSponsorsDerived — active/ended classification", () => {
  it("an open-ended heya relationship is active", () => {
    const world = worldWith([sponsor("s1", [rel("s1")])]);
    const out = derive(world);
    expect(out.activeSponsors.map((v) => v.sponsor.sponsorId)).toEqual(["s1"]);
    expect(out.churned).toHaveLength(0);
  });

  it("a finite contract whose end is still in the future is active (post-Renew regression)", () => {
    // renewSponsorContract writes endsAtTick = week + 52 — a future timestamp.
    // The renewed sponsor must not vanish from the active list.
    const world = worldWith([sponsor("s1", [rel("s1", { endsAtTick: WEEK + 52 })])]);
    const out = derive(world);
    expect(out.activeSponsors.map((v) => v.sponsor.sponsorId)).toEqual(["s1"]);
    expect(out.churned).toHaveLength(0);
  });

  it("a finite contract at or before the current week is ended, not active", () => {
    const world = worldWith([sponsor("s1", [rel("s1", { endsAtTick: WEEK })])]);
    const out = derive(world);
    expect(out.activeSponsors).toHaveLength(0);
  });

  it("an active relationship wins over an older expired one for the same sponsor", () => {
    const world = worldWith([
      sponsor("s1", [
        rel("s1", { endsAtTick: WEEK - 5 }),
        MockFactory.createSponsorRelationship("rel_s1_second", {
          sponsorId: "s1",
          targetType: "heya",
          targetId: PLAYER_HEYA,
          strength: 4,
          startedAtTick: 10,
        }),
      ]),
    ]);
    const out = derive(world);
    expect(out.activeSponsors.map((v) => v.sponsor.sponsorId)).toEqual(["s1"]);
    expect(out.activeSponsors[0].strength).toBe(4);
  });

  it("relationships targeting another heya or another targetType are ignored", () => {
    const world = worldWith([
      sponsor("s_other", [rel("s_other", { targetId: "h2" })]),
      sponsor("s_rk", [rel("s_rk", { targetType: "rikishi", targetId: PLAYER_HEYA })]),
    ]);
    const out = derive(world);
    expect(out.activeSponsors).toHaveLength(0);
    expect(out.churned).toHaveLength(0);
  });

  it("tier counts aggregate the active population", () => {
    const world = worldWith([
      sponsor("s_t2a", [rel("s_t2a")], { tier: "T2" }),
      sponsor("s_t2b", [rel("s_t2b")], { tier: "T2" }),
      sponsor("s_t5", [rel("s_t5")], { tier: "T5" }),
      sponsor("s_gone", [rel("s_gone", { targetId: "h2" })], { tier: "T4" }),
    ]);
    const out = derive(world);
    expect(out.tierSummary.T2).toBe(2);
    expect(out.tierSummary.T5).toBe(1);
    expect(out.tierSummary.T4).toBe(0);
    // Highest tier first in row ordering.
    expect(out.activeSponsors[0].sponsor.sponsorId).toBe("s_t5");
  });
});

describe("useSponsorsDerived — departed sponsor surfacing", () => {
  it("a churned sponsor is surfaced through canonical departed metadata after the relationship is gone", () => {
    // Churn removes the heya relationship entirely and records the departure
    // on the sponsor — the ended-relationship path never sees it.
    const churnedSponsor = sponsor("s_lost", [], {
      departedHeyaId: PLAYER_HEYA,
      departedAtTick: WEEK - 3,
    });
    const world = worldWith([churnedSponsor]);
    const out = derive(world);
    expect(out.activeSponsors).toHaveLength(0);
    expect(out.churned.map((s) => s.sponsorId)).toContain("s_lost");
  });

  it("a sponsor departed from a different heya is not surfaced for the player", () => {
    const otherDeparture = sponsor("s_other", [], {
      departedHeyaId: "h2",
      departedAtTick: WEEK - 3,
    });
    const world = worldWith([otherDeparture]);
    const out = derive(world);
    expect(out.churned).toHaveLength(0);
  });
});

describe("useSponsorsDerived — canonical kōenkai keying", () => {
  it("finds the kōenkai through heya.koenkaiId, not by the heya id itself", () => {
    // The koenkais map is keyed by koenkaiId (KN-* keyspace at worldgen) —
    // a HY-* heya id structurally cannot be a key. Build the canonical shape.
    const koenkai = MockFactory.createKoenkai("KN-TEST1", {
      heyaId: PLAYER_HEYA,
      members: [rel("s1")],
    });
    const world = worldWith([sponsor("s1", [rel("s1")])], koenkai);
    const out = derive(world);
    expect(out.koenkai?.koenkaiId).toBe("KN-TEST1");
  });

  it("does not surface a junk kōenkai entry that happens to be keyed by the heya id", () => {
    const canonical = MockFactory.createKoenkai("KN-REAL", {
      heyaId: PLAYER_HEYA,
      members: [rel("s1")],
    });
    const heya = mockHeya(PLAYER_HEYA, { koenkaiId: "KN-REAL" });
    const world = makeMockWorld({
      playerHeyaId: PLAYER_HEYA,
      week: WEEK,
      heyas: new Map([[PLAYER_HEYA, heya]]),
      economy: {
        sponsorPool: {
          sponsors: new Map(),
          koenkais: new Map([
            // Non-canonical junk entry — keyed by heya id, must be ignored.
            [PLAYER_HEYA, MockFactory.createKoenkai("KN-JUNK", { heyaId: PLAYER_HEYA })],
            ["KN-REAL", canonical],
          ]),
        },
      },
    });
    const out = derive(world);
    expect(out.koenkai?.koenkaiId).toBe("KN-REAL");
  });
});
