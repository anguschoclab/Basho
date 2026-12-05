import { describe, it, expect } from "vitest";
import { buildActionQueue } from "@/presenters/projections/actionQueue";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { TrainingSummary } from "@/presenters/projections/trainingProjections";
import type { FinanceSummary } from "@/presenters/projections/financeProjections";

function makeWorld(overrides: Partial<WorldState> = {}): WorldState {
  return {
    competition: {},
    decisions: {},
    seed: "test",
    year: 1,
    week: 1,
    cyclePhase: "interim",
    heyas: new Map(),
    rikishi: new Map(),
    oyakata: new Map(),
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    ...overrides,
  } as WorldState;
}

function makeTraining(overrides: Partial<TrainingSummary> = {}): TrainingSummary {
  return {
    intensity: "normal",
    focus: "general",
    recovery: "normal",
    injuredCount: 0,
    avgFatigue: 30,
    avgFatigueBand: "fresh",
    injuryRiskHighCount: 0,
    rosterStatuses: [],
    hasHighRisk: false,
    ...overrides,
  } as TrainingSummary;
}

function makeFinance(overrides: Partial<FinanceSummary> = {}): FinanceSummary {
  return {
    weeklyRevenue: 100000,
    weeklyExpenses: 50000,
    runwayMonths: 12,
    runwayBand: "comfortable",
    balance: 500000,
    isInsolventRisk: false,
    ...overrides,
  } as FinanceSummary;
}

describe("buildActionQueue", () => {
  it("returns empty queue when nothing is pending", () => {
    const world = makeWorld();
    const queue = buildActionQueue(world, null, makeTraining(), makeFinance());
    expect(queue).toEqual([]);
  });

  it("emits critical alert when funds are desperate", () => {
    const world = makeWorld();
    const finance = makeFinance({ runwayBand: "desperate", runwayMonths: 0.5 });
    const queue = buildActionQueue(world, null, makeTraining(), finance);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      severity: "critical",
      title: "Funds critical — insolvency risk",
      link: "/office/finances",
    });
  });

  it("emits critical alert when funds are critical", () => {
    const world = makeWorld();
    const finance = makeFinance({ runwayBand: "critical", runwayMonths: 2 });
    const queue = buildActionQueue(world, null, makeTraining(), finance);
    expect(queue[0]).toMatchObject({
      severity: "critical",
      title: "Funds critical — insolvency risk",
    });
  });

  it("emits warning when >2 wrestlers at high injury risk", () => {
    const world = makeWorld();
    const training = makeTraining({ injuryRiskHighCount: 3 });
    const queue = buildActionQueue(world, null, training, makeFinance());
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      severity: "warning",
      title: "3 wrestlers at high injury risk",
      link: "/stable/medical",
    });
  });

  it("does not emit injury warning when <=2 wrestlers at high risk", () => {
    const world = makeWorld();
    const training = makeTraining({ injuryRiskHighCount: 2 });
    const queue = buildActionQueue(world, null, training, makeFinance());
    expect(queue).toHaveLength(0);
  });

  it("emits info for pending exhibitions", () => {
    const world = makeWorld({
      competition: {
        pendingExhibitions: [
          { id: "e1", heyaId: "h1", region: "Mongolia", prestige: 5, expiresAtWeek: 10 },
          { id: "e2", heyaId: "h1", region: "East_Asia", prestige: 3, expiresAtWeek: 10 },
        ],
      },
    });
    const playerHeya = { id: "h1" } as Heya;
    const queue = buildActionQueue(world, playerHeya, makeTraining(), makeFinance());
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      severity: "info",
      title: "2 exhibition invitations pending",
      link: "/world-circuit",
    });
  });

  // V22-03 — pendingExhibitions is league-global (NPC heyas receive their own
  // invitations) and expired entries linger as dead letters until the yearly
  // sweep. The dashboard queue must count only the player heya's live
  // invitations — a count of rivals' or lapsed offers sends the player to a
  // World Circuit page showing fewer cards than the queue promised.
  it("counts only the player heya's live invitations (V22-03)", () => {
    const world = makeWorld({
      week: 5,
      competition: {
        pendingExhibitions: [
          { id: "live", heyaId: "h1", region: "Mongolia", prestige: 5, expiresAtWeek: 10 },
          { id: "expired", heyaId: "h1", region: "Europe", prestige: 5, expiresAtWeek: 4 },
          { id: "rival", heyaId: "h2", region: "East_Asia", prestige: 5, expiresAtWeek: 10 },
        ],
      },
    });
    const playerHeya = { id: "h1" } as Heya;
    const queue = buildActionQueue(world, playerHeya, makeTraining(), makeFinance());
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      title: "1 exhibition invitation pending",
      link: "/world-circuit",
    });
  });

  it("keeps an invitation expiring in the current week countable (V22-03 boundary)", () => {
    const world = makeWorld({
      week: 5,
      competition: {
        pendingExhibitions: [
          { id: "boundary", heyaId: "h1", region: "Mongolia", prestige: 5, expiresAtWeek: 5 },
        ],
      },
    });
    const playerHeya = { id: "h1" } as Heya;
    const queue = buildActionQueue(world, playerHeya, makeTraining(), makeFinance());
    expect(queue.some((i) => i.kind === "navigate" && i.link === "/world-circuit")).toBe(true);
  });

  it("emits no exhibition item when only rivals or expired invitations exist (V22-03)", () => {
    const world = makeWorld({
      week: 5,
      competition: {
        pendingExhibitions: [
          { id: "expired", heyaId: "h1", region: "Europe", prestige: 5, expiresAtWeek: 4 },
          { id: "rival", heyaId: "h2", region: "East_Asia", prestige: 5, expiresAtWeek: 10 },
        ],
      },
    });
    const playerHeya = { id: "h1" } as Heya;
    const queue = buildActionQueue(world, playerHeya, makeTraining(), makeFinance());
    expect(queue.some((i) => i.kind === "navigate" && i.link === "/world-circuit")).toBe(false);
  });

  it("emits info for promotion deliberation event", () => {
    const world = makeWorld({
      narrative: {
        events: {
          version: "1.0.0",
          log: [{ type: "PROMOTION_DELIBERATION", context: { rikishiId: "r1" } } as never],
          dedupe: {},
        } as unknown as WorldState["narrative"]["events"],
      },
    });
    const queue = buildActionQueue(world, null, makeTraining(), makeFinance());
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      severity: "info",
      title: "Promotion deliberation available",
      link: "/stable/roster",
    });
  });

  it("does not emit deliberation item for a stale event buried past the recency window", () => {
    // PROMOTION_DELIBERATION is durable — it never rolls off the live log.
    // The engine's recency convention (phase06_narrative) is the last 20
    // entries; an event deeper than that must not surface the action item.
    const filler = Array.from({ length: 20 }, (_, i) => ({ type: "NOTE", id: `f${i}` }) as never);
    const world = makeWorld({
      narrative: {
        events: {
          version: "1.0.0",
          log: [
            { type: "PROMOTION_DELIBERATION", context: { rikishiId: "r1" } } as never,
            ...filler,
          ],
          dedupe: {},
        } as unknown as WorldState["narrative"]["events"],
      },
    });
    const queue = buildActionQueue(world, null, makeTraining(), makeFinance());
    expect(queue.find((i) => i.title === "Promotion deliberation available")).toBeUndefined();
  });

  it("still surfaces a deliberation inside the recency window even with newer events after it", () => {
    const filler = Array.from({ length: 19 }, (_, i) => ({ type: "NOTE", id: `f${i}` }) as never);
    const world = makeWorld({
      narrative: {
        events: {
          version: "1.0.0",
          log: [
            { type: "PROMOTION_DELIBERATION", context: { rikishiId: "r1" } } as never,
            ...filler,
          ],
          dedupe: {},
        } as unknown as WorldState["narrative"]["events"],
      },
    });
    const queue = buildActionQueue(world, null, makeTraining(), makeFinance());
    expect(queue.find((i) => i.title === "Promotion deliberation available")).toBeDefined();
  });

  it("emits info for pre-basho phase", () => {
    const world = makeWorld({ cyclePhase: "pre_basho" });
    const queue = buildActionQueue(world, null, makeTraining(), makeFinance());
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      severity: "info",
      title: "Basho starts soon — review your roster",
      link: "/basho",
    });
  });

  it("sorts by severity (critical > warning > info)", () => {
    const world = makeWorld({
      cyclePhase: "pre_basho",
      competition: {
        pendingExhibitions: [
          { id: "e1", heyaId: "h1", region: "Mongolia", prestige: 5, expiresAtWeek: 10 },
        ],
      },
    });
    const training = makeTraining({ injuryRiskHighCount: 3 });
    const finance = makeFinance({ runwayBand: "critical", runwayMonths: 1 });
    const playerHeya = { id: "h1" } as Heya;
    const queue = buildActionQueue(world, playerHeya, training, finance);

    expect(queue).toHaveLength(4);
    expect(queue[0].severity).toBe("critical");
    expect(queue[1].severity).toBe("warning");
    expect(queue[2].severity).toBe("info");
    expect(queue[3].severity).toBe("info");
  });
});
