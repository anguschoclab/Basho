import { describe, it, expect } from "vitest";
import {
  NPC_PROBE_SCHEMA_VERSION,
  createEmptySeedMetrics,
  validateNpcProbeArtifact,
  evaluateAssertion,
} from "../../../scripts/sim/lib/npcProbeSchema";

/**
 * L0 red-gate: the npc-ai-behavior probe artifact schema is a binding
 * contract (plan §4 L0 item 2). Every lane asserts against these metric
 * families, so the validator must reject structural drift loudly.
 */

function validArtifact() {
  return {
    schemaVersion: NPC_PROBE_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    gitCommit: "deadbeef",
    seeds: ["alpha", "beta"],
    horizonYears: 5,
    perSeed: [createEmptySeedMetrics("alpha"), createEmptySeedMetrics("beta")],
    assertions: [
      { key: "perSeed.0.cognitionMetrics.moodTransitionEvents", op: "eq", value: 0, pass: true },
    ],
  };
}

describe("npcProbeSchema validation", () => {
  it("accepts a well-formed artifact with zero errors", () => {
    const result = validateNpcProbeArtifact(validArtifact());
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("rejects a schemaVersion mismatch", () => {
    const artifact = { ...validArtifact(), schemaVersion: NPC_PROBE_SCHEMA_VERSION + 1 };
    const result = validateNpcProbeArtifact(artifact);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("schemaVersion"))).toBe(true);
  });

  it("rejects missing or empty perSeed", () => {
    for (const perSeed of [undefined, []]) {
      const artifact = { ...validArtifact(), perSeed };
      const result = validateNpcProbeArtifact(artifact);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("perSeed"))).toBe(true);
    }
  });

  it("rejects a seed entry missing a metric family", () => {
    const artifact = validArtifact();
    const seed0 = { ...artifact.perSeed[0] } as Record<string, unknown>;
    delete seed0.cognitionMetrics;
    artifact.perSeed[0] = seed0 as never;
    const result = validateNpcProbeArtifact(artifact);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("cognitionMetrics"))).toBe(true);
  });

  it("rejects wrong scalar types inside metric families", () => {
    const artifact = validArtifact();
    artifact.perSeed[0].planMetrics.statusQuoShare = "high" as never;
    const result = validateNpcProbeArtifact(artifact);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("statusQuoShare"))).toBe(true);
  });

  it("requires the exact rescue-event keys", () => {
    const artifact = validArtifact();
    artifact.perSeed[0].financeMetrics.rescueEventsByType = { bridge_grant: 0 } as never;
    const result = validateNpcProbeArtifact(artifact);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("rescueEventsByType"))).toBe(true);
  });

  it("rejects malformed assertion entries", () => {
    const artifact = validArtifact();
    artifact.assertions = [{ key: "x", op: "nope", value: 0, pass: true } as never];
    const result = validateNpcProbeArtifact(artifact);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("assertions"))).toBe(true);
  });
});

describe("createEmptySeedMetrics", () => {
  it("produces a complete zeroed skeleton for every metric family", () => {
    const m = createEmptySeedMetrics("s1");
    expect(m.seed).toBe("s1");
    expect(m.planMetrics.statusQuoShare).toBe(0);
    expect(m.actionMetrics.cooldownBlocks).toBe(0);
    expect(m.recruitmentMetrics.systemBackfillShare).toBe(0);
    expect(m.financeMetrics.rescueEventsByType).toEqual({
      bridge_grant: 0,
      faction_appeal: 0,
      sponsor_drive: 0,
      bridge_loan: 0,
    });
    expect(m.rivalryMetrics.targetTypeConfusionEvents).toBe(0);
    expect(m.cognitionMetrics.rotationSkips).toBe(0);
  });
});

describe("evaluateAssertion", () => {
  const metrics = { a: { b: 5 }, list: [1, 2] };

  it("resolves dotted paths and applies operators", () => {
    expect(evaluateAssertion(metrics, "a.b", "eq", 5)).toBe(true);
    expect(evaluateAssertion(metrics, "a.b", "eq", 4)).toBe(false);
    expect(evaluateAssertion(metrics, "a.b", "gt", 4)).toBe(true);
    expect(evaluateAssertion(metrics, "a.b", "lt", 4)).toBe(false);
    expect(evaluateAssertion(metrics, "a.b", "within", [4, 6])).toBe(true);
    expect(evaluateAssertion(metrics, "a.b", "within", [6, 8])).toBe(false);
    expect(evaluateAssertion(metrics, "list", "present", undefined)).toBe(true);
    expect(evaluateAssertion(metrics, "a.missing", "present", undefined)).toBe(false);
  });

  it("treats unresolvable paths as failures for value operators", () => {
    expect(evaluateAssertion(metrics, "a.missing.deep", "eq", 5)).toBe(false);
    expect(evaluateAssertion(metrics, "a.missing", "gt", 0)).toBe(false);
  });
});
