/**
 * Sanyo advisory-path verification pins (Commit 10).
 *
 * Real JSA rule: a stockholding (full-toshiyori) master retiring at the
 * mandatory 65 may serve the JSA as a sanyo (consultant) until 70; a
 * jun-toshiyori master CANNOT — borrowed stock carries no advisory seat.
 * The audit flagged the sanyo system as "appears unused" — these pins
 * fix the unit-level contract so the in-vivo measurement (jun/full
 * distribution of retiring masters) can distinguish a machinery bug from
 * correct rarity under the stock-market structure.
 */
import { describe, it, expect } from "vitest";
import { triggerSuccession } from "@/engine/legacy/successionExecution";
import { expireSanyoAdvisors } from "@/engine/legacy/successionAging";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function mustOya(world: WorldState, id: string) {
  const o = world.oyakata.get(id);
  if (!o) throw new Error(`fixture missing oyakata ${id}`);
  return o;
}

function successionWorld(elderStatus: "toshiyori" | "jun_toshiyori", age: number) {
  const world = makeMockWorld({ year: 2030 });
  const heya = makeMockHeya("h1", { oyakataId: "oya-old" });
  heya.dynasty = [];
  world.heyas.set("h1", heya);
  const oya = mockOyakata("oya-old", {
    heyaId: "h1",
    age,
    elderStatus,
    tenure: {
      startedYear: 2015,
      bashoServed: 90,
      championships: 0,
      sekitoriProduced: 0,
      sanyakuProduced: 0,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
  });
  world.oyakata.set("oya-old", oya);
  const successor = mockRikishi("r-succ", { heyaId: "h1", division: "makuuchi" });
  world.rikishi.set("r-succ", successor);
  return world;
}

describe("triggerSuccession — sanyo advisory entry", () => {
  it("a full-toshiyori master retiring at 65 enters sanyo with expiry at his 70th year", () => {
    const world = successionWorld("toshiyori", 65);
    const next = resolveImpacts(world, [triggerSuccession(world, "h1", "r-succ")]);

    const emeritus = mustOya(next, "oya-old");
    expect(emeritus.elderStatus).toBe("sanyo");
    expect(emeritus.isEmeritus).toBe(true);
    // 2030 + (70 - 65) = 2035 — five advisory years, lapsing at 70.
    expect(emeritus.sanyoExpiryYear).toBe(2035);
  });

  it("a jun-toshiyori master retiring at 65 does NOT enter sanyo — he leaves the registry", () => {
    const world = successionWorld("jun_toshiyori", 65);
    const next = resolveImpacts(world, [triggerSuccession(world, "h1", "r-succ")]);

    expect(next.oyakata.has("oya-old")).toBe(false);
  });

  it("a full-toshiyori master retiring BEFORE 65 does not enter sanyo — advisory is for the mandatory-exit window", () => {
    const world = successionWorld("toshiyori", 62);
    const next = resolveImpacts(world, [triggerSuccession(world, "h1", "r-succ")]);

    expect(next.oyakata.has("oya-old")).toBe(false);
  });
});

describe("expireSanyoAdvisors — advisory sweep", () => {
  it("stamps retirementYear on a sanyo whose term has lapsed, leaves one still in term active", () => {
    // Registry semantic (elections.ts): retired elders REMAIN in the registry
    // as advisory history — expiry is retirementYear-stamped exclusion from
    // all active processing (caucus votes, succession checks, loan pools),
    // not entity removal. Non-sanyo retirees leave outright because they
    // never take the emeritus path at all.
    const world = makeMockWorld({ year: 2036 });
    const lapsed = mockOyakata("oya-lapsed", {
      age: 71,
      elderStatus: "sanyo",
      isEmeritus: true,
      sanyoExpiryYear: 2035,
    });
    const inTerm = mockOyakata("oya-in-term", {
      age: 67,
      elderStatus: "sanyo",
      isEmeritus: true,
      sanyoExpiryYear: 2038,
    });
    world.oyakata.set("oya-lapsed", lapsed);
    world.oyakata.set("oya-in-term", inTerm);

    const builder = createImpactBuilder("test");
    expireSanyoAdvisors(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(mustOya(next, "oya-lapsed").retirementYear).toBe(2036);
    expect(mustOya(next, "oya-in-term").retirementYear).toBeUndefined();
  });

  it("does not re-stamp an already-retired sanyo — the sweep is idempotent", () => {
    const world = makeMockWorld({ year: 2037 });
    const alreadyOut = mockOyakata("oya-done", {
      age: 72,
      elderStatus: "sanyo",
      isEmeritus: true,
      sanyoExpiryYear: 2035,
      retirementYear: 2036,
    });
    world.oyakata.set("oya-done", alreadyOut);

    const builder = createImpactBuilder("test");
    expireSanyoAdvisors(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(mustOya(next, "oya-done").retirementYear).toBe(2036);
  });
});
