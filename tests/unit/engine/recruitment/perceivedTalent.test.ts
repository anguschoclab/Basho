import { describe, it, expect } from "vitest";
import { perceivedTalentSeed, scoutingNoiseSpread } from "@/engine/recruitment/perceivedTalent";
import { createHeyaFixture, createWorldFixture, createCandidate } from "@tests/helpers/utils/factoryCore";
import { toKeyedMap } from "@/engine/utils/index";
import {
  PERCEPTION_NOISE_BASE,
  PERCEPTION_NOISE_FLOOR,
} from "@/constants/engine/scoutingPerception";
import type { TalentCandidate } from "@/engine/types/talent";

const candidate = (id: string, talentSeed: number) =>
  createCandidate(id, { talentSeed });

function worldWith(heyaIds: string[]) {
  const heyas = toKeyedMap(
    heyaIds,
    (id) => id,
    (id) => createHeyaFixture(id, { rikishiIds: [] })
  );
  return createWorldFixture({ heyas, rikishi: new Map() });
}

describe("perceivedTalentSeed", () => {
  it("is deterministic: same stable + candidate always yields the same estimate", () => {
    const world = worldWith(["h1"]);
    const c = candidate("c1", 80);
    expect(perceivedTalentSeed(world, "h1", c)).toBe(perceivedTalentSeed(world, "h1", c));
  });

  it("different stables get different estimates of the same candidate", () => {
    const world = worldWith(["h1", "h2", "h3", "h4", "h5", "h6"]);
    const c = candidate("c1", 80);
    const estimates = ["h1", "h2", "h3", "h4", "h5", "h6"].map((h) =>
      perceivedTalentSeed(world, h, c)
    );
    expect(new Set(estimates).size).toBeGreaterThan(1);
  });

  it("estimates stay within the noise spread of true talent and inside [0, 100]", () => {
    const world = worldWith(["h1"]);
    for (let t = 10; t <= 95; t += 5) {
      const est = perceivedTalentSeed(world, "h1", candidate(`c${t}`, t));
      expect(Math.abs(est - t)).toBeLessThanOrEqual(PERCEPTION_NOISE_BASE);
      expect(est).toBeGreaterThanOrEqual(0);
      expect(est).toBeLessThanOrEqual(100);
    }
  });

  it("scouting quality tightens the spread but never reaches zero", () => {
    expect(scoutingNoiseSpread(0, false)).toBe(PERCEPTION_NOISE_BASE);
    expect(scoutingNoiseSpread(3, true)).toBeLessThan(scoutingNoiseSpread(0, false));
    expect(scoutingNoiseSpread(99, true)).toBeGreaterThanOrEqual(PERCEPTION_NOISE_FLOOR);
  });

  it("scouting office reduces spread beyond scouts alone", () => {
    expect(scoutingNoiseSpread(2, true)).toBeLessThan(scoutingNoiseSpread(2, false));
  });

  it("extreme talent values (0, 100) produce estimates within [0, 100]", () => {
    const world = worldWith(["h1"]);
    const est0 = perceivedTalentSeed(world, "h1", candidate("c0", 0));
    const est100 = perceivedTalentSeed(world, "h1", candidate("c100", 100));
    expect(est0).toBeGreaterThanOrEqual(0);
    expect(est0).toBeLessThanOrEqual(100);
    expect(est100).toBeGreaterThanOrEqual(0);
    expect(est100).toBeLessThanOrEqual(100);
  });

  it("scoutingNoiseSpread floor is enforced even with many scouts + office", () => {
    expect(scoutingNoiseSpread(50, true)).toBeGreaterThanOrEqual(PERCEPTION_NOISE_FLOOR);
  });
});

describe("perceivedTalentSeed derivation memo", () => {
  it("serves identical values on repeat calls within a spread epoch", () => {
    const world = worldWith(["h1"]);
    const c = candidate("c-memo", 72);
    const first = perceivedTalentSeed(world, "h1", c, 10);
    for (let i = 0; i < 20; i++) {
      expect(perceivedTalentSeed(world, "h1", c, 10)).toBe(first);
    }
  });

  it("recomputes when the spread changes — stale memo values must never survive a scouting-investment shift", () => {
    const world = worldWith(["h1"]);
    const c = candidate("c-memo2", 72);
    const wideSpread = perceivedTalentSeed(world, "h1", c, 20);
    const narrowSpread = perceivedTalentSeed(world, "h1", c, 4);
    // The memo keys on spread: the narrow-spread read must not serve the
    // wide-spread value. Values may coincide by chance with probability
    // spread/100 — pin the structural relationship instead: noise magnitude
    // is bounded by the active spread, so the narrow read sits within ±4 of
    // truth while the memo for ±20 is a distinct epoch.
    expect(Math.abs(narrowSpread - 72)).toBeLessThanOrEqual(4);
    expect(Math.abs(wideSpread - 72)).toBeLessThanOrEqual(20);
    // …and a repeat of the original spread returns its own epoch's value.
    expect(perceivedTalentSeed(world, "h1", c, 20)).toBe(wideSpread);
  });

  it("memoization is content-transparent — a structurally identical candidate object computes the same value", () => {
    const world = worldWith(["h1"]);
    const c1 = candidate("c-memo3", 65);
    const c2 = candidate("c-memo3", 65);
    // Different object identity → independent memo entries — but the pure
    // function of contents must agree. This is the property that makes the
    // memo safe across world-clone boundaries.
    expect(perceivedTalentSeed(world, "h1", c1, 10)).toBe(perceivedTalentSeed(world, "h1", c2, 10));
  });
});
