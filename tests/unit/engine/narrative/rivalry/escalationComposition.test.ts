import { describe, it, expect } from "vitest";
import {
  composeRivalriesStatePatch,
  computeRivalryEscalationPatch,
  validateRivalryTarget,
} from "@/engine/narrative/rivalry/targets";
import type { RivalriesState } from "@/constants/engine/rivalry";
import { createWorldFixture, createHeyaFixture, createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * L8 regression pin — sparse escalation patches must compose over the base
 * registry key-by-key, in BOTH the batch-end materialization and the
 * intra-phase overlay absorption. A shallow spread of the sparse patch
 * clobbered the overlay registry to just the patched keys: validation then
 * read a near-empty registry and silently rejected legitimate escalations
 * (measured: ~483 rejected escalations in a single year vs zero pre-patch).
 */
describe("composeRivalriesStatePatch", () => {
  const pair = (heat: number) => ({
    key: "r1|r2",
    aId: "r1",
    bId: "r2",
    heat,
    closeness: 50,
    spite: 10,
    meetings: 3,
    lastMetWeek: 5,
    aWins: 2,
    bWins: 1,
    triggers: {},
    sameHeya: false,
    tone: "competitive" as const,
  });
  const heyaPair = (a: string, b: string, heat: number) => ({
    id: [a, b].sort().join("|"),
    heyaAId: a,
    heyaBId: b,
    heat,
    aWins: 3,
    bWins: 2,
  });

  it("preserves every unpatched pair when the patch is sparse", () => {
    const base = {
      version: "1.0.0",
      pairs: { P1: pair(50), P2: pair(60), P3: pair(30) },
      heyaRivalryPairs: {
        "h1|h2": heyaPair("h1", "h2", 45),
      },
    } as unknown as RivalriesState;
    const patch = { pairs: { P1: pair(70) } } as unknown as Partial<RivalriesState>;
    const out = composeRivalriesStatePatch(base, patch);
    expect(Object.keys(out.pairs).sort()).toEqual(["P1", "P2", "P3"]);
    expect(out.pairs.P1.heat).toBe(70);
    expect(out.pairs.P2.heat).toBe(60);
    expect(Object.keys(out.heyaRivalryPairs ?? {})).toEqual(["h1|h2"]);
  });

  it("composes disjoint heya-pair patches cumulatively — the multi-escalation case", () => {
    const base = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": heyaPair("h1", "h2", 45),
        "h3|h4": heyaPair("h3", "h4", 50),
      },
    } as unknown as RivalriesState;
    const p1 = { heyaRivalryPairs: { "h1|h2": heyaPair("h1", "h2", 55) } };
    const p2 = { heyaRivalryPairs: { "h3|h4": heyaPair("h3", "h4", 60) } };
    const afterFirst = composeRivalriesStatePatch(base, p1 as Partial<RivalriesState>);
    const afterSecond = composeRivalriesStatePatch(afterFirst, p2 as Partial<RivalriesState>);
    // The decisive invariant: after the second sparse patch, the first
    // patched entry AND both base entries remain visible — a shallow spread
    // would have collapsed the registry to just h3|h4.
    expect(Object.keys(afterSecond.heyaRivalryPairs ?? {}).sort()).toEqual(["h1|h2", "h3|h4"]);
    expect(afterSecond.heyaRivalryPairs?.["h1|h2"].heat).toBe(55);
    expect(afterSecond.heyaRivalryPairs?.["h3|h4"].heat).toBe(60);
  });

  it("validation still passes against the composed state for pre-existing entries", () => {
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const other = createHeyaFixture("h2", { rikishiIds: ["r2"] });
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { heyaId: "h2" });
    const base = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": heyaPair("h1", "h2", 45),
      },
    } as unknown as RivalriesState;
    // a sparse patch from an unrelated escalation elsewhere in the registry
    const unrelated = { heyaRivalryPairs: { "h3|h4": heyaPair("h3", "h4", 60) } };
    const composed = composeRivalriesStatePatch(base, unrelated as Partial<RivalriesState>);
    const world = createWorldFixture({
      heyas: new Map([["h1", heya], ["h2", other]]),
      rikishi: new Map([["r1", r1], ["r2", r2]]),
      rivalriesState: composed,
    });
    expect(validateRivalryTarget(world, "h1", { kind: "heya", heyaId: "h2" })).toBe(true);
  });

  it("heya-kind escalation patch carries the institutional entry so composition keeps it", () => {
    const base = {
      version: "1.0.0",
      pairs: {},
      heyaRivalryPairs: {
        "h1|h2": heyaPair("h1", "h2", 45),
      },
    } as unknown as RivalriesState;
    const patch = computeRivalryEscalationPatch(base, "h1", { kind: "heya", heyaId: "h2" }, 6);
    expect(patch).toBeDefined();
    const out = composeRivalriesStatePatch(base, patch!);
    expect(out.heyaRivalryPairs?.["h1|h2"].heat).toBe(51);
  });
});
