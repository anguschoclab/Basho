/**
 * L6 static scan — the C8 consume-or-delete contract, enforced statically.
 *
 * "Every observation type written must have a real consumer; any observation
 * type without a consumer after L6 must be deleted from the write path."
 *
 * Two scan legs:
 * 1. Every type in the OyakataObservation union is referenced by the consumer
 *    module (observationMemory.ts) — types are narrow string literals, so a
 *    consumer that never mentions a type cannot consume it.
 * 2. Every event category the consolidation write path admits as incidents
 *    (discipline/rivalry/welfare) has at least one hint in the incident
 *    classifier that its real event type names match — otherwise the written
 *    incidents would be dead memory (the WELFARE_COMPLIANCE defect class).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../../../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

describe("L6 static scan — observation consumers", () => {
  it("every union observation type is referenced by the consumer module", () => {
    const typesSrc = read("src/engine/npc/types.ts");
    const unionMatch = typesSrc.match(
      /interface OyakataObservation \{[\s\S]*?type:\s*([^;]+);/
    );
    expect(unionMatch, "OyakataObservation type union not found").toBeTruthy();
    const unionTypes = [...unionMatch![1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    expect(unionTypes.length).toBeGreaterThanOrEqual(3);

    const consumerSrc = read("src/engine/npc/cognition/observationMemory.ts");
    for (const t of unionTypes) {
      expect(
        consumerSrc.includes(`"${t}"`),
        `observation type "${t}" is never referenced by the consumer module — ` +
          `consume it or delete it from the write path (C8 contract)`
      ).toBe(true);
    }
  });

  it("every incident-write category has a matching classifier hint", () => {
    const writerSrc = read("src/engine/tick/phases/npc_ai/memory.ts");
    const catMatch = writerSrc.match(
      /e\.category !== "([a-z]+)"(?:\s*&&\s*e\.category !== "([a-z]+)")?(?:\s*&&\s*e\.category !== "([a-z]+)")?/
    );
    expect(catMatch, "incident-write category gate not found in memory.ts").toBeTruthy();
    const writeCategories = catMatch!.slice(1).filter(Boolean);
    expect(writeCategories.length).toBeGreaterThanOrEqual(2);

    const consumerSrc = read("src/engine/npc/cognition/observationMemory.ts");
    const hints = [
      ...consumerSrc.matchAll(/(?:RIVALRY|GOVERNANCE)_EVENT_HINTS = \[([^\]]+)\]/g),
    ].flatMap((m) => [...m[1].matchAll(/"([a-z]+)"/g)].map((mm) => mm[1]));
    expect(hints.length).toBeGreaterThanOrEqual(5);

    // Each write category must be plausibly consumable: either the category
    // name itself is a hint, or a documented type-name mapping exists. The
    // real event types per category (verified against the event domains):
    //   discipline → GOVERNANCE_RULING (matches "ruling")
    //   rivalry   → RIVALRY_HEAT_SPIKE (matches "rival")
    //   welfare   → WELFARE_COMPLIANCE (matches "compliance")
    const CATEGORY_TYPE_TOKENS: Record<string, string[]> = {
      discipline: ["governance_ruling"],
      rivalry: ["rivalry_heat_spike"],
      welfare: ["welfare_compliance"],
    };
    for (const cat of writeCategories) {
      const tokens = CATEGORY_TYPE_TOKENS[cat] ?? [cat];
      const consumable = tokens.some((token) =>
        hints.some((h) => token.includes(h))
      );
      expect(
        consumable,
        `incident-write category "${cat}" has no classifier hint — its incidents ` +
          `would be write-only memory. Add a hint or narrow the write path (C8).`
      ).toBe(true);
    }
  });

  it("consumers are wired at decision seams, not just defined", () => {
    // A consumer function nobody calls is not a consumer. Verify the three
    // exports reach their documented decision seams.
    const agentSrc = read("src/engine/npc/agents/CulturalAgent.ts");
    expect(
      agentSrc.includes("cultureMemoryWeight") || agentSrc.includes("alignmentMemory"),
      "alignment memory consumer not wired into CulturalAgent"
    ).toBe(true);

    const phaseSrc = read("src/engine/tick/phases/phase01_week_npc_ai.ts");
    expect(
      phaseSrc.includes("incidentMemoryWeights") || phaseSrc.includes("confirmTrajectoryWithMemory"),
      "incident/perception memory consumers not wired into the weekly phase"
    ).toBe(true);
  });
});
