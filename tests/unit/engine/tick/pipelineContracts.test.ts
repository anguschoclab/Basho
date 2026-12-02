/**
 * Wave 6 pre-written architecture pins — tick pipeline contracts (item 3).
 *
 * The pipeline arrays encode dependency ordering through position alone;
 * the ordering rationale lives only in comments. These pins make the
 * ordering machine-checkable so a refactor cannot silently reorder phases
 * whose downstream consumers depend on upstream output:
 *
 * - economy precedes context, and context precedes every consumer of
 *   transientContext.activeModifiers (training, health — documented in the
 *   pipeline headers);
 * - talent_pool precedes recruitment ("reveal candidates before recruitment");
 * - rikishi_agency precedes npc_ai ("must precede NPC resolution");
 * - narrative closes both pipelines (reads the week's accumulated deltas);
 * - no phase appears twice in one pipeline.
 *
 * NOTE: this pin was impossible to land while the tick module graph had a
 * circular dependency (world.ts → tickDaily → pipelines → barrel → world.ts)
 * — pipeline arrays could bake in undefined depending on entry order. The
 * cycle edge was removed with the dead advanceDay/advanceInterim wrappers.
 */
import { describe, expect, it } from "vitest";
import { offSeasonPipeline } from "@/engine/tick/pipelines/offSeasonPipeline";
import { bashoPipeline } from "@/engine/tick/pipelines/bashoPipeline";
import * as phases from "@/engine/tick/phases/index";

function indexOf(pipeline: readonly unknown[], phase: unknown, label: string): number {
  const idx = pipeline.indexOf(phase);
  expect(idx, `${label} missing from pipeline`).toBeGreaterThanOrEqual(0);
  return idx;
}

describe("tick pipeline ordering contracts", () => {
  it("every pipeline entry is a function — no load-order-fragile undefineds", () => {
    for (const p of offSeasonPipeline) expect(typeof p).toBe("function");
    for (const p of bashoPipeline) expect(typeof p).toBe("function");
  });

  it("off-season: economy precedes context, context precedes training and health", () => {
    const economy = indexOf(offSeasonPipeline, phases.phase01_week_economy, "economy");
    const context = indexOf(offSeasonPipeline, phases.phase02_context, "context");
    const training = indexOf(offSeasonPipeline, phases.phase01_week_training, "training");
    const health = indexOf(offSeasonPipeline, phases.phase01_week_health, "health");
    expect(economy).toBeLessThan(context);
    expect(context).toBeLessThan(training);
    expect(context).toBeLessThan(health);
  });

  it("off-season: talent_pool reveals candidates before recruitment consumes them", () => {
    const talent = indexOf(offSeasonPipeline, phases.phase01_week_talent_pool, "talent_pool");
    const recruitment = indexOf(offSeasonPipeline, phases.phase01_week_recruitment, "recruitment");
    expect(talent).toBeLessThan(recruitment);
  });

  it("off-season: rikishi_agency precedes npc_ai resolution", () => {
    const agency = indexOf(offSeasonPipeline, phases.phase01_week_rikishi_agency, "rikishi_agency");
    const npcAi = indexOf(offSeasonPipeline, phases.phase01_week_npc_ai, "npc_ai");
    expect(agency).toBeLessThan(npcAi);
  });

  it("narrative closes both pipelines — it reads the week's accumulated deltas", () => {
    expect(offSeasonPipeline[offSeasonPipeline.length - 1]).toBe(phases.phase06_narrative);
    expect(bashoPipeline[bashoPipeline.length - 1]).toBe(phases.phase06_narrative);
  });

  it("no phase appears twice in one pipeline", () => {
    for (const [label, pipeline] of [
      ["offSeason", offSeasonPipeline],
      ["basho", bashoPipeline],
    ] as const) {
      const unique = new Set(pipeline);
      expect(unique.size, `${label} pipeline has duplicate phases`).toBe(pipeline.length);
    }
  });

  it("basho pipeline omits training — no progression during competition", () => {
    expect(bashoPipeline.includes(phases.phase01_week_training)).toBe(false);
    expect(offSeasonPipeline.includes(phases.phase01_week_training)).toBe(true);
  });
});
