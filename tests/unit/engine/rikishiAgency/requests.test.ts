/**
 * WS4 — Rikishi-level agency: request generation via the weekly phase.
 *
 * `phase01_week_rikishi_agency` runs in BOTH weekly pipelines (the welfare
 * phase is off-season only, so it cannot own basho-time agency). It derives
 * dispositions for every rikishi, generates threshold-crossed requests into
 * `world.decisions.pendingRikishiRequests`, and never mutates outside ImpactBuilder.
 */

import { describe, it, expect, vi } from "vitest";
import { phase01_week_rikishi_agency } from "@/engine/tick/phases/index";
import { AGENCY_DIAG } from "@/engine/tick/phases/phase01_week_rikishi_agency";
import { deriveDisposition, generateRequests } from "@/engine/npc/agency/RikishiAgencyService";
import { applyRequestOutcome } from "@/engine/npc/agency/requests";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { RikishiRequest } from "@/engine/npc/agency/types";
import { SeededRNG } from "@/engine/core/rng";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { readSrcFile } from "@tests/helpers/fsScan";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { assertDefined } from "@tests/helpers/assertions";

function worldWith(rikishi: Rikishi[], heyaId = "h-npc"): WorldState {
  const world = createWorldFixture({ cyclePhase: "interim", week: 10 });
  const map = new Map<string, Rikishi>();
  for (const r of rikishi) map.set(r.id, r);
  world.rikishi = map;
  world.heyas.set(heyaId, createHeyaFixture(heyaId, { rikishiIds: rikishi.map((r) => r.id) }));
  return world;
}

describe("phase01_week_rikishi_agency — registration", () => {
  it("runs in both weekly pipelines before phase01_week_npc_ai", () => {
    for (const file of [
      "engine/tick/pipelines/bashoPipeline.ts",
      "engine/tick/pipelines/offSeasonPipeline.ts",
    ]) {
      const src = readSrcFile(file);
      const agencyIdx = src.indexOf("phase01_week_rikishi_agency");
      const npcIdx = src.indexOf("phase01_week_npc_ai");
      expect(agencyIdx).toBeGreaterThan(-1);
      expect(npcIdx).toBeGreaterThan(-1);
      expect(agencyIdx).toBeLessThan(npcIdx);
    }
  });
});

describe("request generation", () => {
  it("exhausted rikishi requests rest", () => {
    const r = createRikishiFixture("r-tired", {
      id: "r-tired",
      heyaId: "h-npc",
      fatigue: 85,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 60 },
    });
    const next = resolveImpacts(worldWith([r]), [phase01_week_rikishi_agency(worldWith([r]))]);
    const reqs = (next.decisions.pendingRikishiRequests ?? []).filter(
      (q) => q.rikishiId === "r-tired"
    );
    expect(reqs.some((q) => q.type === "request_rest")).toBe(true);
  });

  it("does not duplicate a pending request of the same type", () => {
    const r = createRikishiFixture("r-tired", {
      id: "r-tired",
      heyaId: "h-npc",
      fatigue: 85,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 60 },
    });
    const world = worldWith([r]);
    world.decisions.pendingRikishiRequests = [
      {
        id: "req-1",
        rikishiId: "r-tired",
        heyaId: "h-npc",
        type: "request_rest",
        createdWeek: 9,
        reason: "fatigue",
      },
    ];
    const next = resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    const rest = (next.decisions.pendingRikishiRequests ?? []).filter(
      (q) => q.rikishiId === "r-tired" && q.type === "request_rest"
    );
    expect(rest).toHaveLength(1);
  });

  it("does not let another rikishi's same-type pending request block a new request", () => {
    const r = createRikishiFixture("r-tired", {
      id: "r-tired",
      heyaId: "h-npc",
      fatigue: 85,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 60 },
    });
    const world = worldWith([r]);
    world.decisions.pendingRikishiRequests = [
      {
        id: "req-other",
        rikishiId: "r-other",
        heyaId: "h-npc",
        type: "request_rest",
        createdWeek: 9,
        reason: "fatigue",
      },
    ];
    const next = resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    const rest = (next.decisions.pendingRikishiRequests ?? []).filter(
      (q) => q.rikishiId === "r-tired" && q.type === "request_rest"
    );
    expect(rest).toHaveLength(1);
  });

  it("respects the request cooldown after a recent request", () => {
    const r = createRikishiFixture("r-cd", {
      id: "r-cd",
      heyaId: "h-npc",
      fatigue: 85,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 60 },
      agency: {
        satisfaction: 30,
        restlessness: 60,
        loyaltyBand: "wavering",
        deniedCount: 0,
        grantedCount: 0,
        lastRequestWeek: 10,
      },
    });
    const world = worldWith([r]);
    const next = resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    expect(next.decisions.pendingRikishiRequests ?? []).toHaveLength(0);
  });

  it("healthy content rikishi generate no requests", () => {
    const r = createRikishiFixture("r-ok", {
      id: "r-ok",
      heyaId: "h-npc",
      fatigue: 10,
      motivation: 60,
      behavior: { discipline: 70, mediaSavvy: 50, stress: 10 },
    });
    const world = worldWith([r]);
    const next = resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    expect(next.decisions.pendingRikishiRequests ?? []).toHaveLength(0);
  });

  it("writes disposition state onto each rikishi", () => {
    const r = createRikishiFixture("r1", { id: "r1", heyaId: "h-npc" });
    const world = worldWith([r]);
    const next = resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    const agency = next.rikishi.get("r1")!.agency;
    expect(["loyal", "wavering", "restless", "discontent"]).toContain(assertDefined(agency).loyaltyBand);
  });
});

describe("AGENCY_DIAG measurement diagnostics (D25.0)", () => {
  // Module-global counters are cumulative across tests — every assertion is
  // a delta around the phase invocation, never an absolute value.
  function diagDelta(key: string, fn: () => void): number {
    const before = AGENCY_DIAG[key] ?? 0;
    fn();
    return (AGENCY_DIAG[key] ?? 0) - before;
  }

  it("increments request_generated::request_rest exactly once for an isolated rest fixture", () => {
    // Exact isolation fixture (D25.0 contract): fatigue 70 (at threshold),
    // motivation 50, canonical-neutral momentum 0, stress 0, no mentor, age > 23,
    // no prior lastRequestWeek — no other request rule can fire:
    // satisfaction 50 (no transfer/retirement), restlessness 20 (no dispute),
    // motivation < 75 (no intensity), age > 23 (no mentor_request).
    const r = createRikishiFixture("r-rest-iso", {
      id: "r-rest-iso",
      heyaId: "h-npc",
      fatigue: 70,
      motivation: 50,
      momentum: 0,
      birthYear: 2000, // world.year 2025 fixture default — age 25 > 23, < 34
      behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
    });
    const world = worldWith([r]);
    const delta = diagDelta("request_generated::request_rest", () => {
      resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
    });
    expect(delta).toBe(1);
  });

  it("does not increment counters inside pure generateRequests evaluation", () => {
    // The counter belongs at the phase-loop queue point only — pure rule
    // evaluation through the helper must never move it.
    const r = createRikishiFixture("r-rest-pure", {
      id: "r-rest-pure",
      heyaId: "h-npc",
      fatigue: 85,
      motivation: 50,
      momentum: 0,
      birthYear: 2000,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
    });
    const world = worldWith([r]);
    const delta = diagDelta("request_generated::request_rest", () => {
      const disposition = deriveDisposition(world, r);
      const generated = generateRequests(world, r, disposition, new Set());
      expect(generated.some((q) => q.type === "request_rest")).toBe(true);
    });
    expect(delta).toBe(0);
  });

  // Shared escalation fixture (D25.0 contract): satisfaction exactly 14,
  // restlessness exactly 82, same-week denial preserved (no decay), incident
  // probability forced to fire by mocking rng output to 0 (< 0.3).
  function escalationRikishi(discipline: number): Rikishi {
    return createRikishiFixture("r-esc-diag", {
      id: "r-esc-diag",
      heyaId: "h-npc",
      motivation: 50,
      momentum: 0,
      fatigue: 0,
      birthYear: 2000,
      behavior: { discipline, mediaSavvy: 50, stress: 80 },
      agency: {
        satisfaction: 50,
        restlessness: 50,
        loyaltyBand: "wavering",
        deniedCount: 1,
        grantedCount: 0,
        lastDeniedWeek: 10, // worldWith uses week: 10 — same-week denial preserved
      },
    });
  }

  it("escalation fixture yields exactly satisfaction 14 / restlessness 82", () => {
    const world = worldWith([escalationRikishi(50)]);
    const r = world.rikishi.get("r-esc-diag")!;
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBe(14);
    expect(d.restlessness).toBe(82);
    expect(d.deniedCount).toBe(1); // same-week denial preserved, not decayed
  });

  it("discipline 39 selects incident_escalated::scandal exactly once", () => {
    const spy = vi.spyOn(SeededRNG.prototype, "next").mockReturnValue(0);
    try {
      const world = worldWith([escalationRikishi(39)]);
      const scandalDelta = diagDelta("incident_escalated::scandal", () => {
        resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
      });
      expect(scandalDelta).toBe(1);
    } finally {
      spy.mockRestore();
    }
    // welfare arm must not have moved in the same run — re-run for the
    // independent delta measurement of the other key.
    const spy2 = vi.spyOn(SeededRNG.prototype, "next").mockReturnValue(0);
    try {
      const world = worldWith([escalationRikishi(39)]);
      const welfareDelta = diagDelta("incident_escalated::welfare", () => {
        resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
      });
      expect(welfareDelta).toBe(0);
    } finally {
      spy2.mockRestore();
    }
  });

  it("discipline 40 selects incident_escalated::welfare exactly once", () => {
    const spy = vi.spyOn(SeededRNG.prototype, "next").mockReturnValue(0);
    try {
      const world = worldWith([escalationRikishi(40)]);
      const welfareDelta = diagDelta("incident_escalated::welfare", () => {
        resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
      });
      expect(welfareDelta).toBe(1);
    } finally {
      spy.mockRestore();
    }
    const spy2 = vi.spyOn(SeededRNG.prototype, "next").mockReturnValue(0);
    try {
      const world = worldWith([escalationRikishi(40)]);
      const scandalDelta = diagDelta("incident_escalated::scandal", () => {
        resolveImpacts(world, [phase01_week_rikishi_agency(world)]);
      });
      expect(scandalDelta).toBe(0);
    } finally {
      spy2.mockRestore();
    }
  });
});

describe("canonical momentum in agency outcomes (D25)", () => {
  function grantWorld(momentumValue: number | undefined, type: "request_intensity" | "tactic_dispute") {
    const r = createRikishiFixture("r-grant", {
      id: "r-grant",
      heyaId: "h-npc",
      behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
    });
    if (momentumValue === undefined) delete (r as Partial<Rikishi>).momentum;
    else r.momentum = momentumValue;
    const world = worldWith([r]);
    const request = {
      id: "req-grant",
      rikishiId: "r-grant",
      heyaId: "h-npc",
      type,
      createdWeek: 9,
      reason: "test",
    } as const;
    return { world, request };
  }

  it("request_intensity and tactic_dispute grants move canonical momentum 0 to exactly +0.8", () => {
    for (const type of ["request_intensity", "tactic_dispute"] as const) {
      const { world, request } = grantWorld(0, type);
      const builder = createImpactBuilder("test");
      applyRequestOutcome(world, builder, { ...request } as RikishiRequest, true);
      const next = resolveImpacts(world, [builder.build()]);
      expect(next.rikishi.get("r-grant")?.momentum).toBeCloseTo(0.8, 9);
    }
  });

  it("grants treat missing momentum as neutral — +0.8, never the legacy 58", () => {
    const { world, request } = grantWorld(undefined, "request_intensity");
    const builder = createImpactBuilder("test");
    applyRequestOutcome(world, builder, { ...request } as RikishiRequest, true);
    const next = resolveImpacts(world, [builder.build()]);
    expect(next.rikishi.get("r-grant")?.momentum).toBeCloseTo(0.8, 9);
  });
});

describe("tactic_dispute generation gate on the canonical scale (D25)", () => {
  // Exact dispute fixture arithmetic (validated in the plan): stress 80,
  // motivation 50, no mentor, no denial/grant history.
  // momentum 0  → satisfaction exactly 20, restlessness exactly 68
  // momentum -2.5 → satisfaction exactly 15, restlessness exactly 70
  function disputeRikishi(momentumValue: number | undefined): Rikishi {
    const r = createRikishiFixture("r-dispute", {
      id: "r-dispute",
      heyaId: "h-npc",
      motivation: 50,
      fatigue: 0,
      birthYear: 2000,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 80 },
    });
    if (momentumValue === undefined) delete (r as Partial<Rikishi>).momentum;
    else r.momentum = momentumValue;
    return r;
  }

  it("momentum 0 yields satisfaction 20 / restlessness 68 but NO tactic_dispute", () => {
    const world = worldWith([disputeRikishi(0)]);
    const r = world.rikishi.get("r-dispute")!;
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBe(20);
    expect(d.restlessness).toBe(68);
    const generated = generateRequests(world, r, d, new Set());
    expect(generated.some((q) => q.type === "tactic_dispute")).toBe(false);
  });

  it("missing momentum behaves exactly like neutral 0 — no dispute", () => {
    const world = worldWith([disputeRikishi(undefined)]);
    const r = world.rikishi.get("r-dispute")!;
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBe(20);
    expect(d.restlessness).toBe(68);
    const generated = generateRequests(world, r, d, new Set());
    expect(generated.some((q) => q.type === "tactic_dispute")).toBe(false);
  });

  it("momentum exactly −2.5 yields satisfaction 15 / restlessness 70 and DOES dispute", () => {
    const world = worldWith([disputeRikishi(-2.5)]);
    const r = world.rikishi.get("r-dispute")!;
    const d = deriveDisposition(world, r);
    expect(d.satisfaction).toBe(15);
    expect(d.restlessness).toBe(70);
    const generated = generateRequests(world, r, d, new Set());
    expect(generated.some((q) => q.type === "tactic_dispute")).toBe(true);
  });
});
