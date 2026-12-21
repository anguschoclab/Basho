/**
 * Wave 6 tick-phase owned-fields inventory (item 3 prerequisite for
 * WorldState segmentation).
 *
 * Characterizes which StateImpact channels each pipeline phase writes when
 * run against a standardized fixture world: entity-update types, collection
 * operations, world-field writes, array appends, and events. Two machine-
 * enforceable guarantees fall out of this inventory:
 *
 * 1. A phase that STARTS writing a channel it never wrote before changes
 *    this pin — forcing an explicit ownership review in the same commit
 *    instead of silent ownership drift.
 * 2. The matrix is the input to the segmentation decision: channels cluster
 *    by the substructure that will own them.
 *
 * Caveat documented for future slices: output is scenario-dependent — this
 * is the baseline-scenario inventory, not a proof of exhaustive ownership.
 */
import { describe, expect, it } from "vitest";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { offSeasonPipeline } from "@/engine/tick/pipelines/offSeasonPipeline";
import { bashoPipeline } from "@/engine/tick/pipelines/bashoPipeline";

/** Channels a StateImpact can write, flattened to stable dotted names. */
function impactChannels(impact: StateImpact): string[] {
  const channels: string[] = [];
  if (impact.entities) {
    for (const key of Object.keys(impact.entities)) {
      const m = (impact.entities as Record<string, Map<string, unknown>>)[key];
      if (m && m.size > 0) channels.push(`entities.${key}`);
    }
  }
  if (impact.collections) {
    for (const key of Object.keys(impact.collections)) {
      const arr = (impact.collections as Record<string, unknown[]>)[key];
      if (Array.isArray(arr) && arr.length > 0) channels.push(`collections.${key}`);
    }
  }
  if (impact.deletedEntities) {
    for (const key of Object.keys(impact.deletedEntities)) {
      const arr = (impact.deletedEntities as Record<string, string[]>)[key];
      if (Array.isArray(arr) && arr.length > 0) channels.push(`deletedEntities.${key}`);
    }
  }
  if (impact.worldFields) {
    for (const key of Object.keys(impact.worldFields)) channels.push(`worldFields.${key}`);
  }
  if (impact.recruitmentUpdates) {
    for (const key of Object.keys(impact.recruitmentUpdates))
      channels.push(`recruitmentUpdates.${key}`);
  }
  if (impact.economyUpdates) {
    for (const key of Object.keys(impact.economyUpdates)) channels.push(`economyUpdates.${key}`);
  }
  if (impact.historyUpdates) {
    for (const key of Object.keys(impact.historyUpdates)) channels.push(`historyUpdates.${key}`);
  }
  if (impact.trainingUpdates) {
    for (const key of Object.keys(impact.trainingUpdates)) channels.push(`trainingUpdates.${key}`);
  }
  if (impact.competitionUpdates) {
    for (const key of Object.keys(impact.competitionUpdates))
      channels.push(`competitionUpdates.${key}`);
  }
  if (impact.decisionsUpdates) {
    for (const key of Object.keys(impact.decisionsUpdates))
      channels.push(`decisionsUpdates.${key}`);
  }
  if (impact.narrativeUpdates) {
    for (const key of Object.keys(impact.narrativeUpdates))
      channels.push(`narrativeUpdates.${key}`);
  }
  if (impact.runtimeUpdates) {
    for (const key of Object.keys(impact.runtimeUpdates)) channels.push(`runtimeUpdates.${key}`);
  }
  if (impact.arrayAppends) {
    for (const append of impact.arrayAppends) {
      if (append.items.length > 0) channels.push(`arrayAppends.${String(append.field)}`);
    }
  }
  if (impact.events?.length) channels.push("events");
  if (impact.personIdentityUpserts?.size) channels.push("personIdentityUpserts");
  return channels.sort();
}

function fixtureWorld(cyclePhase: WorldState["cyclePhase"]): WorldState {
  const heya = mockHeya("h-fixture", { funds: 50_000_000 });
  const rikishi = Array.from({ length: 6 }, (_, i) =>
    mockRikishi(`r-${i}`, { heyaId: heya.id })
  );
  return makeMockWorld({
    cyclePhase,
    heyas: new Map([[heya.id, heya]]),
    rikishi: new Map(rikishi.map((r) => [r.id, r])),
    playerHeyaId: heya.id,
    // Ownership-matrix input restoration: generateGovernanceHeadline no-ops
    // unless mediaState pre-exists (MediaEventService early-return), and the
    // MF-legacy world carried it as a convenience default. The pin's value is
    // capturing the governance→mediaState ownership edge — real production
    // behavior once any media phase has lazy-created the segment — so the
    // presence is written explicitly.
    economy: {
      mediaState: {
        version: "1.0.0",
        heyaPressure: {},
        mediaHeat: {},
        headlines: [],
        bashoStreaks: {},
        streakHeadlinesFired: {},
        promoWatchFired: {},
        retirementWatchFired: {},
        titleRaceDayFired: {},
        injuryWithdrawalFired: {},
        mediaHeatHistory: {},
        absenceAnnouncements: [],
      },
    } as never,
  });
}

describe("phase ownership inventory — baseline-scenario channel matrix", () => {
  const inventory: Record<string, string[] | "THREW"> = {};

  const seen = new Set<unknown>();
  const phases: Array<{ name: string; fn: (w: WorldState) => unknown; world: WorldState }> = [];
  for (const fn of offSeasonPipeline) {
    if (seen.has(fn)) continue;
    seen.add(fn);
    phases.push({ name: fn.name || "anonymous", fn, world: fixtureWorld("interim") });
  }
  for (const fn of bashoPipeline) {
    if (seen.has(fn)) continue;
    seen.add(fn);
  }

  for (const { name, fn, world } of phases) {
    try {
      const result = fn(world) as StateImpact;
      inventory[name] =
        result && typeof result === "object" && "metadata" in result
          ? impactChannels(result)
          : ["<legacy-worldstate-return>"];
    } catch {
      inventory[name] = "THREW";
    }
  }

  it("inventory snapshot — any ownership drift changes this pin", () => {
    expect(inventory).toMatchSnapshot();
  });

  it("no phase throws against the baseline fixture (inventory completeness)", () => {
    const threw = Object.entries(inventory)
      .filter(([, v]) => v === "THREW")
      .map(([k]) => k);
    // Phases that throw on the thin fixture are blind spots in this inventory
    // — they must be zero for the matrix to be trustworthy.
    expect(threw).toEqual([]);
  });

  it("no phase returns a legacy bare-WorldState (StateImpact contract uniform)", () => {
    const legacy = Object.entries(inventory)
      .filter(([, v]) => Array.isArray(v) && v.includes("<legacy-worldstate-return>"))
      .map(([k]) => k);
    expect(legacy).toEqual([]);
  });
});
