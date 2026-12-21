import { describe, it, expect } from "vitest";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { MyosekiTransaction } from "@/engine/types/myoseki";
import type { GovernanceRuling } from "@/engine/types/economy";
import type { MatchSchedule } from "@/engine/types/basho";
import { assertDefined } from "@tests/helpers/assertions";

function ruling(id: string, date: string): GovernanceRuling {
  return {
    id,
    date,
    heyaId: "h1",
    type: "warning",
    severity: "low",
    reason: "r",
    effects: {},
  };
}

function matchSchedule(boutId: string): MatchSchedule {
  return {
    boutId,
    day: 1,
    eastRikishiId: "east-1",
    westRikishiId: "west-1",
  };
}

describe("Bug S: myosekiMarket.history uses append order (consistent with other arrays)", () => {
  it("appends new items to the end of history (not prepend)", () => {
    const existingTx: MyosekiTransaction = {
      id: "tx-old",
      date: "2025-W1",
      myosekiId: "m1",
      type: "sale",
      fromId: "elder-1",
      toId: "h1",
      amount: 100_000,
    };
    const newTx: MyosekiTransaction = {
      id: "tx-new",
      date: "2025-W2",
      myosekiId: "m1",
      type: "sale",
      fromId: "h1",
      toId: "h2",
      amount: 120_000,
    };
    const world = makeMockWorld({
      economy: {
        myosekiMarket: {
          stocks: {},
          history: [existingTx],
        },
      },
    });
    const builder = createImpactBuilder("test");
    builder.appendToWorldArray("myosekiMarket.history", [newTx]);
    const nextWorld = resolveImpacts(world, [builder.build()]);
    const history = nextWorld.economy.myosekiMarket?.history;
    expect(history).toHaveLength(2);
    // New item should be at the END (append), not the beginning (prepend)
    expect(assertDefined(history)[0].id).toBe("tx-old");
    expect(assertDefined(history)[1].id).toBe("tx-new");
  });
});

describe("applyArrayAppends — id collision dedupe", () => {
  it("remints a colliding appended .id with a deterministic suffix", () => {
    const world = makeMockWorld({
      economy: {
        governanceLog: [ruling("GR-AAAA", "Y1")],
      },
    });
    const builder = createImpactBuilder("test");
    // Two rulings minted the same GR id (same heya/day/reason batch).
    builder.appendToWorldArray("governanceLog", [
      ruling("GR-AAAA", "Y2"),
      ruling("GR-AAAA", "Y3"),
    ]);
    const next = resolveImpacts(world, [builder.build()]);
    const ids = (next.economy.governanceLog ?? []).map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toBe("GR-AAAA");
    expect(ids[1]).not.toBe("GR-AAAA");
    expect(ids[2]).not.toBe("GR-AAAA");
    expect(ids[1]).not.toBe(ids[2]);
  });

  it("leaves unique appends untouched", () => {
    const world = makeMockWorld({ economy: { governanceLog: [] } });
    const builder = createImpactBuilder("test");
    builder.appendToWorldArray("governanceLog", [ruling("GR-1", "Y1"), ruling("GR-2", "Y1")]);
    const next = resolveImpacts(world, [builder.build()]);
    expect((next.economy.governanceLog ?? []).map((g) => g.id)).toEqual(["GR-1", "GR-2"]);
  });

  it("still remints intra-batch duplicate .id values when existing is empty", () => {
    // Edge the appendDeduped fast-path must preserve: dedupe runs even with an
    // empty existing array — two appended items sharing an id must not both land.
    const world = makeMockWorld({ economy: { governanceLog: [] } });
    const builder = createImpactBuilder("test");
    builder.appendToWorldArray("governanceLog", [
      ruling("GR-DUP", "Y1"),
      ruling("GR-DUP", "Y2"),
      ruling("GR-OTHER", "Y3"),
    ]);
    const next = resolveImpacts(world, [builder.build()]);
    const ids = (next.economy.governanceLog ?? []).map((g) => g.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe("GR-DUP");
    expect(ids[2]).toBe("GR-OTHER");
  });

  it("appends items without an .id verbatim, preserving order", () => {
    // MatchSchedule items (keyed by boutId, no .id) must not be touched —
    // the dedupe pass is unreachable for them by construction. Uses the
    // legitimate basho.matches channel rather than foreign shapes in the log.
    const world = makeMockWorld({ currentBasho: makeMockBasho({ matches: [] }) });
    const builder = createImpactBuilder("test");
    builder.appendToWorldArray("basho.matches", [
      matchSchedule("b1"),
      matchSchedule("b2"),
      matchSchedule("b3"),
    ]);
    const next = resolveImpacts(world, [builder.build()]);
    const items = next.competition.basho?.matches ?? [];
    expect(items).toHaveLength(3);
    expect(items.map((m) => m.boutId)).toEqual(["b1", "b2", "b3"]);
  });
});
