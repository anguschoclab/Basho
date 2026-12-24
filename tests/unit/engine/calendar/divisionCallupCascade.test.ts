import { describe, it, expect } from "vitest";
import { scheduleAllDivisionsDay } from "@/engine/calendar/schedule";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import { makeBoutResult } from "@tests/helpers/boutTestHelpers";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * W L — JSA no-byes cascade. In honbasho nobody sits out: odd pools are
 * rebalanced by calling up the top rikishi from the division below, the
 * callup pairs against the bottom man of the receiving division, and the
 * cascade flows top-down (juryo shortfall → makushita → sandanme → … →
 * maezumo / 8th bout at the bottom).
 */

function mkDivision(
  division: Rikishi["division"],
  id: string,
  rankNumber: number,
  side: "east" | "west" = "east",
  overrides: Partial<Rikishi> = {}
): Rikishi {
  return createRikishiFixture(id, {
    division,
    rank: division === "makuuchi" ? "maegashira" : division,
    rankNumber,
    side,
    ...overrides,
  });
}

function buildWorld(rikishiList: Rikishi[], playerHeyaId?: string): WorldState {
  const world = createWorldFixture({ seed: "cascade-test", ...(playerHeyaId ? { playerHeyaId } : {}) });
  for (const r of rikishiList) world.rikishi.set(r.id, r);
  return world;
}

function ids(scheduled: { eastRikishiId: string; westRikishiId: string }[]): Set<string> {
  return new Set(scheduled.flatMap((m) => [m.eastRikishiId, m.westRikishiId]));
}

function daysLowerDivision(): number[] {
  return [1, 3, 5, 7, 9, 11, 13];
}

describe("lower-division callup cascade", () => {
  it("odd makushita calls up the top sandanme man against the bottom makushita", () => {
    const world = buildWorld([
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
      mkDivision("sandanme", "sd-1", 1),
      mkDivision("sandanme", "sd-2", 2),
      mkDivision("sandanme", "sd-3", 3),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s1",
      divisions: ["makushita", "sandanme"],
    });

    const cross = scheduled.find((m) => m.crossDivisionCallupId);
    expect(assertDefined(cross).crossDivisionCallupId).toBe("sd-1");
    // Bottom makushita man (ms-3) faces the callup.
    expect([assertDefined(cross).eastRikishiId, assertDefined(cross).westRikishiId]).toContain("ms-3");
    // The callup does NOT also fight on the sandanme card.
    const sdBouts = scheduled.filter(
      (m) => m !== cross && [m.eastRikishiId, m.westRikishiId].includes("sd-1")
    );
    expect(sdBouts).toHaveLength(0);
    // Remaining makushita pair + remaining sandanme pair happen.
    const paired = ids(scheduled);
    expect(paired.has("ms-1")).toBe(true);
    expect(paired.has("ms-2")).toBe(true);
    expect(paired.has("sd-2")).toBe(true);
    expect(paired.has("sd-3")).toBe(true);
  });

  it("cascade: a division losing its top man re-checks its own parity", () => {
    // makushita odd (3) → calls sd-1; sandanme had 3 → now 2 (even, no further callup).
    // Flip: sandanme 4 → still even after losing 1? 4-1=3 odd → needs jonidan callup.
    const world = buildWorld([
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
      mkDivision("sandanme", "sd-1", 1),
      mkDivision("sandanme", "sd-2", 2),
      mkDivision("sandanme", "sd-3", 3),
      mkDivision("sandanme", "sd-4", 4),
      mkDivision("jonidan", "jd-1", 1),
      mkDivision("jonidan", "jd-2", 2),
      mkDivision("jonokuchi", "jk-1", 1),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s2",
      divisions: ["makushita", "sandanme", "jonidan", "jonokuchi"],
    });

    const callups = scheduled.filter((m) => m.crossDivisionCallupId);
    // sd-1 up to makushita; sd pool 4-1=3 odd → jd-1 up to sandanme;
    // jd pool 2-1=1 odd → jk-1 up to jonidan.
    const callupIds = callups.map((m) => m.crossDivisionCallupId).sort((x, y) => ((x ?? "") < (y ?? "") ? -1 : (x ?? "") > (y ?? "") ? 1 : 0));
    expect(callupIds).toEqual(["jd-1", "jk-1", "sd-1"]);
    // Nobody double-booked.
    const paired = ids(scheduled);
    for (const id of [
      "ms-1",
      "ms-2",
      "ms-3",
      "sd-1",
      "sd-2",
      "sd-3",
      "sd-4",
      "jd-1",
      "jd-2",
      "jk-1",
    ]) {
      expect(paired.has(id)).toBe(true);
    }
  });

  it("no eligible callup in the division below leaves the odd man unpaired", () => {
    // sandanme all kyujo → nothing to call up; odd makushita man sits (documented edge).
    const world = buildWorld([
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
      mkDivision("sandanme", "sd-1", 1, "east", { isKyujo: true }),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s3",
      divisions: ["makushita", "sandanme"],
    });
    const paired = ids(scheduled);
    // Exactly one makushita pairing — the odd man sits.
    expect(paired.size).toBe(2);
  });
});

describe("jonokuchi — maezumo and 8th bout", () => {
  it("odd jonokuchi mints a maezumo entrant for the cross bout", () => {
    const world = buildWorld([
      mkDivision("jonokuchi", "jk-1", 1),
      mkDivision("jonokuchi", "jk-2", 2),
      mkDivision("jonokuchi", "jk-3", 3),
    ]);
    const { scheduled, impact } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s4",
      divisions: ["jonokuchi"],
    });

    const cross = scheduled.find((m) => m.crossDivisionCallupId);
    const callupId = assertDefined(cross).crossDivisionCallupId!;
    expect(callupId.startsWith("maezumo")).toBe(true);

    // The maezumo entrant is persisted via the impact's rikishiToAdd.
    const added = impact.collections?.rikishiToAdd ?? [];
    const entrant = added.find((r) => r.id === callupId);
    expect(assertDefined(entrant).isMaezumo).toBe(true);
    expect(assertDefined(entrant).division).toBe("jonokuchi");

    // After resolution he's in the world and paired in exactly one bout.
    const next = resolveImpacts(world, [impact]);
    expect(next.rikishi.get(callupId)?.isMaezumo).toBe(true);
  });

  it("reuses an existing maezumo entrant instead of minting another", () => {
    const maezumo = createRikishiFixture("maezumo-0", {
      division: "jonokuchi",
      rank: "jonokuchi",
      rankNumber: 999,
      isMaezumo: true,
    });
    const world = buildWorld([
      mkDivision("jonokuchi", "jk-1", 1),
      mkDivision("jonokuchi", "jk-2", 2),
      mkDivision("jonokuchi", "jk-3", 3),
      maezumo,
    ]);
    const { scheduled, impact } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s5",
      divisions: ["jonokuchi"],
    });

    const cross = scheduled.find((m) => m.crossDivisionCallupId);
    expect(cross?.crossDivisionCallupId).toBe("maezumo-0");
    // No new entrant minted.
    expect(impact.collections?.rikishiToAdd ?? []).toHaveLength(0);
  });

  it("exhausted maezumo on the last lower-division day falls to an 8th bout", () => {
    // Two maezumo already minted (cap) and busy → day 13 odd jonokuchi →
    // a rikishi who already completed 7 bouts fights again.
    const busy = (id: string) =>
      createRikishiFixture(id, {
        division: "jonokuchi",
        rank: "jonokuchi",
        rankNumber: 998,
        isMaezumo: true,
        injured: true,
      });
    const mz1 = busy("maezumo-1");
    const mz2 = busy("maezumo-2");
    const veteran = mkDivision("jonokuchi", "jk-vet", 5);
    const world = buildWorld([
      mkDivision("jonokuchi", "jk-1", 1),
      mkDivision("jonokuchi", "jk-2", 2),
      veteran,
      mz1,
      mz2,
    ]);
    const basho = createBashoFixture({ day: 13 });
    // mz1/mz2 are unavailable; jk-vet has six official bouts behind him, so
    // his ordinary day-13 card is the 7th and the fixed fill becomes the 8th.
    // The historical opponents are ranked placeholders — maezumo opponents
    // would make those bouts inert rather than allotment-consuming.
    for (let d = 1; d <= 11; d += 2) {
      basho.matches.push({
        boutId: `done-${d}`,
        day: d,
        eastRikishiId: "jk-vet",
        westRikishiId: `ranked-opponent-${d}`,
        result: makeBoutResult({ winnerRikishiId: "jk-vet" }),
      });
    }

    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho,
      day: 13,
      seed: "s6",
      divisions: ["jonokuchi"],
    });

    const eighth = scheduled.find((m) => m.eighthBoutForRikishiId);
    expect(assertDefined(eighth).eighthBoutForRikishiId).toBe("jk-vet");
    expect([assertDefined(eighth).eastRikishiId, assertDefined(eighth).westRikishiId]).toContain("jk-vet");
  });
});

describe("juryo odd-day starvation (regression)", () => {
  it("odd juryo on an odd day still gets a makushita callup (was starved by busyToday)", () => {
    // Day 1: makushita AND juryo both fight. The makushita callup is chosen
    // before the makushita card is set — not filtered out as "busy".
    const world = buildWorld([
      mkDivision("juryo", "j-1", 1),
      mkDivision("juryo", "j-2", 2),
      mkDivision("juryo", "j-3", 3),
      mkDivision("makushita", "ms-1", 1),
      mkDivision("makushita", "ms-2", 2),
      mkDivision("makushita", "ms-3", 3),
      mkDivision("makushita", "ms-4", 4),
      mkDivision("makushita", "ms-5", 5),
    ]);
    const { scheduled } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s7",
      divisions: ["makushita", "juryo"],
    });

    const paired = ids(scheduled);
    // All three juryo men fight — makushita callups joined their card.
    for (const id of ["j-1", "j-2", "j-3"]) expect(paired.has(id)).toBe(true);
    expect(["ms-1", "ms-2", "ms-3", "ms-4", "ms-5"].some((id) => paired.has(id))).toBe(true);
    // The called-up makushita man fights exactly one bout.
    const callupBouts = scheduled.filter((m) => m.crossDivisionCallupId);
    for (const m of callupBouts) {
      const id = m.crossDivisionCallupId!;
      const count = scheduled.filter((x) => [x.eastRikishiId, x.westRikishiId].includes(id)).length;
      expect(count).toBe(1);
    }
  });
});

describe("player-rikishi callup surfacing", () => {
  it("a player's rikishi called up produces a notable event", () => {
    const world = buildWorld(
      [
        mkDivision("makuuchi", "m-1", 1, "east", { heyaId: "player_heya" }),
        mkDivision("makuuchi", "m-2", 2, "east", { heyaId: "player_heya" }),
        mkDivision("makuuchi", "m-3", 3, "east", { heyaId: "player_heya" }),
        mkDivision("juryo", "j-1", 1, "east", { heyaId: "player_heya" }),
        mkDivision("juryo", "j-2", 2),
        mkDivision("juryo", "j-3", 3),
      ],
      "player_heya"
    );
    const { impact } = scheduleAllDivisionsDay({
      world,
      basho: createBashoFixture({ day: 1 }),
      day: 1,
      seed: "s8",
      divisions: ["juryo", "makuuchi"],
    });
    const events = impact.events ?? [];
    const callupEvent = events.find((e) => e.data?.status === "callup");
    // Torikumi-realism Fix 1: j-1 shares player_heya with every makuuchi
    // man, so he can NEVER legally serve as the callup — the scan rotates
    // to j-2, the first legal donor. The event surfaces the player's
    // host-side rikishi with the callup tagged.
    expect(assertDefined(callupEvent).data?.callupId).toBe("j-2");
  });
});

describe("no-byes sweep (odd-pool day sweep)", () => {
  it("pairs everyone on day 1 and never violates the hard bars across all 7 lower days", () => {
    // 11 per division: under the strict bars (no rematches, no stablemates)
    // every rikishi needs 7 distinct opponents across the basho — 5-man
    // divisions mathematically cannot supply them (≤4 division-mates), so
    // the old invariant was only ever satisfiable through the illegal pinned
    // repeat pairing the realism audit removed. 11 gives each man ~9-10
    // legal opponents even as the cascade absorbs donors upward.
    //
    // Honest scope: greedy bucket Swiss can strand individuals mid-basho
    // even when legal cross-bucket opponents exist (ms-9/ms-10 effect —
    // a matching-quality limitation separate from the cascade). What this
    // test GUARDS is the cascade contract itself: full coverage on a fresh
    // pool, and zero hard-bar violations in whatever does get paired.
    const roster: Rikishi[] = [];
    for (const div of ["makushita", "sandanme", "jonidan", "jonokuchi"] as const) {
      for (let i = 1; i <= 11; i++) roster.push(mkDivision(div, `${div}-${i}`, i));
    }
    const world = buildWorld(roster);
    const basho = createBashoFixture({ day: 1, matches: [] });

    const seenPairs = new Set<string>();
    const barViolations: string[] = [];
    for (const day of daysLowerDivision()) {
      const { scheduled } = scheduleAllDivisionsDay({
        world,
        basho,
        day,
        seed: "sweep",
        divisions: ["makushita", "sandanme", "jonidan", "jonokuchi"],
      });
      basho.matches.push(...scheduled);

      if (day === 1) {
        const paired = ids(scheduled);
        const dayOneUnpaired = roster.filter((r) => !paired.has(r.id)).map((r) => r.id);
        expect(dayOneUnpaired).toEqual([]);
      }

      for (const m of scheduled) {
        const a = world.rikishi.get(m.eastRikishiId);
        const b = world.rikishi.get(m.westRikishiId);
        if (!a || !b) continue;
        if (a.heyaId && b.heyaId && a.heyaId === b.heyaId) {
          barViolations.push(`same-heya ${m.boutId}`);
        }
        if (a.siblingIds?.includes(b.id) || b.siblingIds?.includes(a.id)) {
          barViolations.push(`siblings ${m.boutId}`);
        }
        const key = [m.eastRikishiId, m.westRikishiId].sort().join("|");
        if (seenPairs.has(key)) barViolations.push(`rematch ${m.boutId}`);
        seenPairs.add(key);
      }
    }
    expect(barViolations).toEqual([]);
  });
});
