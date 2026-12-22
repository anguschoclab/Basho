/**
 * Genesis kyodai (D7): the initial worldgen roster seeds established-career
 * brother pairs through the canonical family-network contract — symmetric
 * siblingIds/siblingPersonIds, shared surname, shared origin prefecture and
 * canonical birthplace, age-bounded, domestic-only — so the torikumi sibling
 * constraint and the shared-parent family graph operate on day zero rather
 * than only on intake-minted pairs.
 */
import { describe, expect, it } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { GENESIS_KYODAI_PAIR_TARGET, SIBLING_MAX_AGE_GAP } from "@/constants/engine/generation";
import { assertDefined } from "@tests/helpers/assertions";

function kyodaiPairs(world: ReturnType<typeof generateInitialWorld>): [string, string][] {
  const seen = new Set<string>();
  const pairs: [string, string][] = [];
  for (const r of world.rikishi.values()) {
    for (const sibId of r.siblingIds ?? []) {
      const key = [r.id, sibId].sort().join("+");
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push([r.id, sibId]);
    }
  }
  return pairs;
}

describe("genesis kyodai seeding", () => {
  const world = generateInitialWorld("genesis-kyodai-probe");
  const pairs = kyodaiPairs(world);

  it("seeds the design-target number of brother pairs", () => {
    expect(pairs.length).toBe(GENESIS_KYODAI_PAIR_TARGET);
  });

  it("links both brothers symmetrically at rikishi and person level", () => {
    expect(pairs.length).toBeGreaterThan(0);
    for (const [aId, bId] of pairs) {
      const a = assertDefined(world.rikishi.get(aId), "brother a");
      const b = assertDefined(world.rikishi.get(bId), "brother b");
      expect(a.siblingIds).toContain(bId);
      expect(b.siblingIds).toContain(aId);
      const aPersonId = assertDefined(a.personId, "a personId");
      const bPersonId = assertDefined(b.personId, "b personId");
      expect(a.siblingPersonIds).toContain(bPersonId);
      expect(b.siblingPersonIds).toContain(aPersonId);
    }
  });

  it("brothers share one surname, origin prefecture, and canonical birthplace", () => {
    for (const [aId, bId] of pairs) {
      const a = assertDefined(world.rikishi.get(aId), "brother a");
      const b = assertDefined(world.rikishi.get(bId), "brother b");
      const aReal = assertDefined(a.realName, "a realName");
      const bReal = assertDefined(b.realName, "b realName");
      expect(aReal.split(" ").pop()).toBe(bReal.split(" ").pop());
      expect(a.origin).toBe(b.origin);
      const pa = assertDefined(world.personIdentities?.get(a.personId ?? ""), "a identity");
      const pb = assertDefined(world.personIdentities?.get(b.personId ?? ""), "b identity");
      expect(pa.birthPlace).toEqual(pb.birthPlace);
    }
  });

  it("brothers are domestic with a bounded age gap", () => {
    for (const [aId, bId] of pairs) {
      const a = assertDefined(world.rikishi.get(aId), "brother a");
      const b = assertDefined(world.rikishi.get(bId), "brother b");
      expect(a.citizenshipStatus ?? "domestic").not.toBe("foreign");
      expect(b.citizenshipStatus ?? "domestic").not.toBe("foreign");
      const gap = Math.abs(a.birthYear - b.birthYear);
      expect(gap).toBeGreaterThanOrEqual(1);
      expect(gap).toBeLessThanOrEqual(SIBLING_MAX_AGE_GAP);
    }
  });

  it("both brothers resolve byte-identical shared parent entities", () => {
    // Mother/father inclusion rolls off the shared unit-key rng, so both
    // brothers' builds produce identical parent SETS — the same person
    // entities, never parallel mints. A unit can legitimately roll no parents
    // at all (~16%), so coherence is asserted as set equality per pair plus
    // aggregate coverage across the population.
    let pairsWithParents = 0;
    for (const [aId, bId] of pairs) {
      const a = assertDefined(world.rikishi.get(aId), "brother a");
      const b = assertDefined(world.rikishi.get(bId), "brother b");
      const pa = assertDefined(world.personIdentities?.get(a.personId ?? ""), "a identity");
      const pb = assertDefined(world.personIdentities?.get(b.personId ?? ""), "b identity");
      const parentsOf = (p: typeof pa) =>
        (p.familyRelations ?? [])
          .filter((row) => row.relation === "mother" || row.relation === "father")
          .map((row) => row.personId)
          .sort();
      const aParents = parentsOf(pa);
      const bParents = parentsOf(pb);
      expect(aParents).toEqual(bParents);
      if (aParents.length > 0) pairsWithParents += 1;
      // Kyodai graph symmetry: each brother carries the sibling edge.
      const sibEdgesOf = (p: typeof pa) =>
        (p.familyRelations ?? []).filter((row) => row.relation === "sibling").length;
      expect(sibEdgesOf(pa)).toBeGreaterThanOrEqual(1);
      expect(sibEdgesOf(pb)).toBeGreaterThanOrEqual(1);
    }
    expect(pairsWithParents).toBeGreaterThanOrEqual(Math.floor(pairs.length / 2));
  });

  it("is deterministic per world seed", () => {
    const again = generateInitialWorld("genesis-kyodai-probe");
    expect(kyodaiPairs(again).map((p) => p.slice().sort().join("+")).sort()).toEqual(
      pairs.map((p) => p.slice().sort().join("+")).sort()
    );
  });
});
