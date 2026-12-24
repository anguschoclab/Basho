/**
 * Unit tests for buildBoutDayContext — the per-day derived context shared
 * across a day's bout-narrative beats.
 *
 * Written BEFORE the beat rewiring (test-first gate of the perf campaign):
 * the module is additive — nothing consumes it until the rewiring lands —
 * and these tests pin both correctness against naive reimplementation and
 * exact behavioral equivalence with the forward-scan shapes it replaces.
 */
import { primitiveText } from "@/engine/utils/formatters";
import { describe, it, expect } from "vitest";
import { buildBoutDayContext } from "@/engine/bout/narrative/dayContext";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";

function worldWith(...rikishi: ReturnType<typeof createRikishiFixture>[]): WorldState {
  return createWorldFixture({
    rikishi: new Map(rikishi.map((r) => [r.id, r])),
  });
}

function sanshoEvent(
  rikishiId: string,
  condition: string,
  day = 15,
  extra: Record<string, unknown> = {}
): EngineEvent {
  return {
    id: `ev-${rikishiId}-${condition}-${primitiveText(extra.prize) || "x"}`,
    type: "SANSHO_CONDITIONAL",
    year: 2026,
    week: 46,
    day,
    phase: "basho" as EngineEvent["phase"],
    category: "banzuke_committee",
    importance: "minor",
    scope: "rikishi",
    rikishiId,
    title: "t",
    summary: "s",
    data: {
      status: "sansho_conditional",
      condition,
      rikishiId,
      day,
      ...extra,
    },
  };
}

function unrelatedEvent(): EngineEvent {
  return {
    id: "ev-other",
    type: "SANSHO_CONDITIONAL",
    year: 2026,
    week: 46,
    day: 15,
    phase: "basho" as EngineEvent["phase"],
    category: "banzuke_committee",
    importance: "major",
    scope: "rikishi",
    title: "t",
    summary: "s",
    data: { status: "injured" },
  };
}

function worldWithEvents(events: EngineEvent[]): WorldState {
  return createWorldFixture({
    events: { version: "1.0.0", log: events, dedupe: {} },
  });
}

describe("makuuchiMaegashiraFloor", () => {
  it("computes the max rankNumber among makuuchi maegashira", () => {
    const world = worldWith(
      createRikishiFixture("m5", { division: "makuuchi", rank: "maegashira", rankNumber: 5 }),
      createRikishiFixture("m17", { division: "makuuchi", rank: "maegashira", rankNumber: 17 }),
      createRikishiFixture("m12", { division: "makuuchi", rank: "maegashira", rankNumber: 12 }),
      createRikishiFixture("yoko", { division: "makuuchi", rank: "yokozuna", rankNumber: 1 }),
      createRikishiFixture("juryo20", { division: "juryo", rank: "maegashira", rankNumber: 20 })
    );
    expect(buildBoutDayContext(world).makuuchiMaegashiraFloor).toBe(17);
  });

  it("ignores non-maegashira and non-makuuchi regardless of rankNumber", () => {
    const world = worldWith(
      createRikishiFixture("oz", { division: "makuuchi", rank: "ozeki", rankNumber: 99 }),
      createRikishiFixture("ms", { division: "makushita", rank: "maegashira", rankNumber: 50 })
    );
    expect(buildBoutDayContext(world).makuuchiMaegashiraFloor).toBe(0);
  });

  it("returns 0 for an empty world", () => {
    expect(buildBoutDayContext(worldWith()).makuuchiMaegashiraFloor).toBe(0);
  });

  it("matches the naive per-bout scan the beat performs today", () => {
    const world = worldWith(
      createRikishiFixture("a", { division: "makuuchi", rank: "maegashira", rankNumber: 3 }),
      createRikishiFixture("b", { division: "makuuchi", rank: "maegashira", rankNumber: 16 }),
      createRikishiFixture("c", { division: "makuuchi", rank: "sekiwake", rankNumber: 2 })
    );
    let naive = 0;
    for (const other of world.rikishi.values()) {
      if (other.division !== "makuuchi" || other.rank !== "maegashira") continue;
      if ((other.rankNumber ?? 0) > naive) naive = other.rankNumber ?? 0;
    }
    expect(buildBoutDayContext(world).makuuchiMaegashiraFloor).toBe(naive);
  });
});

describe("sanshoConditionalByRikishi", () => {
  it("indexes only sansho_conditional events, grouped by rikishi in log order", () => {
    const events = [
      sanshoEvent("r1", "secured", 15, { prize: "Shukun-sho" }),
      unrelatedEvent(),
      sanshoEvent("r1", "secured", 15, { prize: "Kanto-sho" }),
      sanshoEvent("r2", "needs_win", 15, { prize: "Gino-sho" }),
    ];
    const index = buildBoutDayContext(worldWithEvents(events)).sanshoConditionalByRikishi;
    expect(index.get("r1")?.map((e) => e.data?.prize)).toEqual(["Shukun-sho", "Kanto-sho"]);
    expect(index.get("r2")).toHaveLength(1);
    expect(index.size).toBe(2);
  });

  it("preserves multiple events per rikishi in original log order", () => {
    const events = [
      sanshoEvent("r1", "secured", 15, { prize: "Shukun-sho" }),
      sanshoEvent("r1", "secured", 15, { prize: "Kanto-sho" }),
      sanshoEvent("r1", "secured", 15, { prize: "Gino-sho" }),
    ];
    const index = buildBoutDayContext(worldWithEvents(events)).sanshoConditionalByRikishi;
    expect(index.get("r1")?.map((e) => e.id)).toEqual(events.map((e) => e.id));
  });

  it("returns an empty index when the log is empty or missing", () => {
    expect(
      buildBoutDayContext(worldWithEvents([])).sanshoConditionalByRikishi.size
    ).toBe(0);
    expect(
      buildBoutDayContext(createWorldFixture({})).sanshoConditionalByRikishi.size
    ).toBe(0);
  });

  it("lookup-then-filter equals the forward find for hit and miss cases", () => {
    // The beats' exact original shape: forward .find() over the full log
    // with status + rikishiId + day (and sometimes condition) predicates.
    const events = [
      unrelatedEvent(),
      sanshoEvent("r1", "secured", 15, { prize: "Shukun-sho" }),
      sanshoEvent("r2", "needs_win", 14, { prize: "Gino-sho" }),
      sanshoEvent("r2", "needs_win", 15, { prize: "Gino-sho" }),
    ];
    const log = events;
    const ctx = buildBoutDayContext(worldWithEvents(events));

    for (const probe of ["r1", "r2", "r-absent"]) {
      // beatSanshoStakes shape: status + rikishiId + day
      const naiveStakes = log.find(
        (e) => e.data?.status === "sansho_conditional" && e.data?.rikishiId === probe && e.day === 15
      );
      const viaIndex = (ctx.sanshoConditionalByRikishi.get(probe) ?? []).find((e) => e.day === 15);
      expect(viaIndex).toBe(naiveStakes);

      // beatSanshoOutcome / interview shape: + needs_win condition
      const naiveOutcome = log.find(
        (e) =>
          e.data?.status === "sansho_conditional" &&
          e.data?.rikishiId === probe &&
          e.data?.condition === "needs_win" &&
          e.day === 15
      );
      const viaIndexOutcome = (ctx.sanshoConditionalByRikishi.get(probe) ?? []).find(
        (e) => e.data?.condition === "needs_win" && e.day === 15
      );
      expect(viaIndexOutcome).toBe(naiveOutcome);
    }
  });
});

describe("sanyakuAllHealthy", () => {
  it("true when no sanyaku rikishi is kyujo or injured", () => {
    const world = worldWith(
      createRikishiFixture("y", { division: "makuuchi", rank: "yokozuna", injured: false }),
      createRikishiFixture("o", { division: "makuuchi", rank: "ozeki", isKyujo: false }),
      createRikishiFixture("m", { division: "makuuchi", rank: "maegashira", injured: true })
    );
    expect(buildBoutDayContext(world).sanyakuAllHealthy).toBe(true);
  });

  it("false when any sanyaku rikishi is kyujo or injured", () => {
    for (const rank of ["yokozuna", "ozeki", "sekiwake", "komusubi"] as const) {
      const world = worldWith(
        createRikishiFixture("s", { division: "makuuchi", rank, injured: true })
      );
      expect(buildBoutDayContext(world).sanyakuAllHealthy).toBe(false);
    }
    const kyujo = worldWith(
      createRikishiFixture("s", { division: "makuuchi", rank: "sekiwake", isKyujo: true })
    );
    expect(buildBoutDayContext(kyujo).sanyakuAllHealthy).toBe(false);
  });

  it("ignores injured sanyaku-ranked rikishi outside makuuchi", () => {
    // rank/division combinations are fixed at the basho, but the scan's
    // division guard must hold regardless of fixture shape.
    const world = worldWith(
      createRikishiFixture("s", { division: "juryo", rank: "sekiwake", injured: true })
    );
    expect(buildBoutDayContext(world).sanyakuAllHealthy).toBe(true);
  });

  it("true for an empty world", () => {
    expect(buildBoutDayContext(worldWith()).sanyakuAllHealthy).toBe(true);
  });
});

describe("lazy evaluation", () => {
  it("repeated access returns the same memoized value object", () => {
    const events = [sanshoEvent("r1", "secured")];
    const ctx = buildBoutDayContext(worldWithEvents(events));
    expect(ctx.sanshoConditionalByRikishi).toBe(ctx.sanshoConditionalByRikishi);
  });
});
