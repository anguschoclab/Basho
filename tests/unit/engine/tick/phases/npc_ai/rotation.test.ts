import { describe, it, expect } from "vitest";
import { phase01_week_npc_ai } from "@/engine/tick/phases/phase01_week_npc_ai";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
/**
 * C6 cadence migration note: positional rotation slicing is gone. Review
 * scheduling is per-heya via memory.cognitionState.nextReviewWeek — fresh
 * memories review immediately (first-ever review), and steady-state worlds
 * rotate ~1/3 of heyas per off-season week. The fixtures below seed
 * cognitionState explicitly for steady-state pins.
 */

// ── Helpers ─────────────────────────────────────────────────────────────────

function makeOyakataForHeya(heyaId: string): Oyakata {
  return createOyakataFixture(`oy_${heyaId}`, {
    heyaId,
    archetype: "traditionalist",
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });
}

function makeHeyaWithOyakata(id: string): { heya: Heya; oyakata: Oyakata } {
  const oyakata = makeOyakataForHeya(id);
  const heya = createHeyaFixture(id, {
    oyakataId: oyakata.id,
    rikishiIds: [],
  });
  return { heya, oyakata };
}

function buildWorldWithNpcHeyas(
  npcCount: number,
  opts: {
    cyclePhase?: WorldState["cyclePhase"];
    week?: number;
    monthBoundary?: boolean;
    playerHeyaId?: string;
    existingPriorities?: Record<string, "none" | "passive" | "active" | "aggressive">;
    /** seed per-heya cognitionState.nextReviewWeek = week + (i % 3) — steady-state rotation */
    steadyState?: boolean;
  } = {}
): WorldState {
  const heyas = new Map<string, Heya>();
  const oyakata = new Map<string, Oyakata>();

  // Player heya
  const playerId = opts.playerHeyaId ?? "player";
  const playerHeya = createHeyaFixture(playerId, {
    oyakataId: `oy_${playerId}`,
  });
  heyas.set(playerId, playerHeya);
  oyakata.set(`oy_${playerId}`, makeOyakataForHeya(playerId));

  // NPC heyas with deterministic IDs: npc_00, npc_01, ...
  for (let i = 0; i < npcCount; i++) {
    const id = `npc_${String(i).padStart(2, "0")}`;
    const { heya, oyakata: oy } = makeHeyaWithOyakata(id);
    if (opts.steadyState) {
      // Fixed epoch (week 1), NOT opts.week: cohort i%3 is due at week
      // 1 + (i%3), so each cohort occupies a distinct rotation position
      // regardless of which week the fixture simulates. (The fixture models
      // rotation POSITIONS, not memory-carried time evolution.)
      oy.memory = {
        observations: [],
        coreDirectives: [],
        lastConsolidationTick: 0,
        planHistory: [],
        decisionHistory: [],
        opponentModels: {},
        cognitionState: {
          nextReviewWeek: 1 + (i % 3),
          portfolioLog: [],
          lastPostures: {},
        },
      };
    }
    heyas.set(id, heya);
    oyakata.set(oy.id, oy);
  }

  return createWorldFixture({
    heyas,
    oyakata,
    playerHeyaId: playerId,
    cyclePhase: opts.cyclePhase ?? "interim",
    week: opts.week ?? 1,
    transientContext: {
      boundaries: {
        monthBoundary: opts.monthBoundary ?? false,
        yearBoundary: false,
      },
    },
    recruitment: {
      npcBidPolicies: Object.fromEntries(
        Object.entries(opts.existingPriorities ?? {}).map(([heyaId, v]) => [
          heyaId,
          {
            shouldBid: v !== "none",
            maxBid: v === "aggressive" ? 900000 : v === "active" ? 500000 : v === "passive" ? 200000 : 0,
            bidStrategy: v === "aggressive" ? "aggressive" : v === "none" ? "conservative" : "moderate",
          },
        ])
      ),
    },
    economy: {},
    rivalriesState: { pairs: {}, version: "1.0.0" },
  });
}

function getProcessedHeyaIds(impact: ReturnType<typeof phase01_week_npc_ai>): Set<string> {
  const updates = impact.entities?.oyakataUpdates;
  if (!updates) return new Set();
  const processed = new Set<string>();
  for (const [oyId] of updates) {
    // oy IDs are `oy_<heyaId>`
    if (oyId.startsWith("oy_npc_")) {
      processed.add(oyId.replace("oy_", ""));
    }
  }
  return processed;
}

/** Posture persistence observable (L4A): the extinct write-only scouting
 *  channel used to be wholesale-rewritten weekly; bid policies instead
 *  persist through ABSENCE of writes — a skipped heya's policy survives in
 *  the resolved world state because nothing touches it. */
function getBidPolicyMap(world: WorldState, impact: ReturnType<typeof phase01_week_npc_ai>) {
  const resolved = resolveImpacts(world, [impact]);
  return resolved.recruitment.npcBidPolicies ?? {};
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe("NPC AI rotation", () => {
  describe("R1: off-season rotation processes the due cohort only", () => {
    it("steady-state: exactly the cohort whose nextReviewWeek has arrived reviews", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
        steadyState: true,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      // Seeded nextReviewWeek = 1 + (i % 3): the i%3===0 cohort (15 heyas)
      // is due this week; the rest are rotation-skipped.
      expect(processed.size).toBe(15);
      expect(processed.size).toBeLessThan(43);
    });

    it("fresh memory: every heya reviews (first-ever review)", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);
      expect(processed.size).toBe(43);
    });
  });

  describe("R2: active_basho selects all NPC heyas", () => {
    it("processes all 43 NPC heyas during active_basho", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "active_basho",
        week: 1,
        monthBoundary: false,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      expect(processed.size).toBe(43);
    });
  });

  describe("R3: monthly boundary selects all NPC heyas", () => {
    it("processes all NPC heyas when monthBoundary is true", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 4,
        monthBoundary: true,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      expect(processed.size).toBe(43);
    });
  });

  describe("R4: every heya selected at least once over 3 weeks", () => {
    it("union of 3 consecutive weeks covers all NPC heyas", () => {
      const allProcessed = new Set<string>();

      for (let w = 1; w <= 3; w++) {
        const world = buildWorldWithNpcHeyas(43, {
          cyclePhase: "interim",
          week: w,
          monthBoundary: false,
          steadyState: true,
        });
        const impact = phase01_week_npc_ai(world);
        const processed = getProcessedHeyaIds(impact);
        for (const id of processed) allProcessed.add(id);
      }

      // Every NPC heya should be covered
      expect(allProcessed.size).toBe(43);
    });
  });

  describe("R5: deterministic for same week", () => {
    it("produces same subset for same world + same week on repeated calls", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 5,
        monthBoundary: false,
      });

      const impact1 = phase01_week_npc_ai(world);
      const processed1 = getProcessedHeyaIds(impact1);

      const impact2 = phase01_week_npc_ai(world);
      const processed2 = getProcessedHeyaIds(impact2);

      expect(Array.from(processed1).sort()).toEqual(Array.from(processed2).sort());
    });
  });

  describe("R6: skipped heyas retain their bid posture", () => {
    it("rotation-skipped heya keeps its previous bid policy in the resolved world", () => {
      // Steady-state seeding: i%3!==0 cohorts are rotation-skipped at week 1.
      // npc_14 (14%3=2) and npc_20 (20%3=2) skip; their priorities carry forward.
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
        steadyState: true,
        existingPriorities: {
          npc_14: "active",
          npc_20: "passive",
        },
      });

      const impact = phase01_week_npc_ai(world);
      const policies = getBidPolicyMap(world, impact);

      expect(policies["npc_14"]?.maxBid).toBe(500000);
      expect(policies["npc_20"]?.maxBid).toBe(200000);
    });
  });

  describe("R7: no small-count carve — rotation applies at every size", () => {
    it("steady-state rotation applies even for small NPC populations", () => {
      // The positional-slicing full-sweep carve for small counts is gone:
      // cadence is per-heya regardless of population size.
      const world = buildWorldWithNpcHeyas(8, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
        steadyState: true,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      // i%3===0 cohort of 8 heyas: indices 0,3,6 → exactly 3 due.
      expect(processed.size).toBe(3);
    });
  });

  describe("R8: bid policies carry forward for every heya", () => {
    it("all pre-existing priorities present even when most heyas are skipped", () => {
      // With 43 heyas and rotation, ~14 are skipped. Set priorities for 3 heyas
      // that span different rotation groups.
      const priorities: Record<string, "none" | "passive" | "active" | "aggressive"> = {};
      for (let i = 0; i < 43; i++) {
        const id = `npc_${String(i).padStart(2, "0")}`;
        priorities[id] = i % 3 === 0 ? "active" : i % 3 === 1 ? "passive" : "aggressive";
      }

      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
        existingPriorities: priorities,
      });

      const impact = phase01_week_npc_ai(world);
      const policies = getBidPolicyMap(world, impact);

      // Every heya's policy should be present in the resolved world —
      // skipped ones persist structurally, processed ones hold posture state.
      const missing: string[] = [];
      for (let i = 0; i < 43; i++) {
        const id = `npc_${String(i).padStart(2, "0")}`;
        if (!policies[id]) missing.push(id);
      }
      expect(missing).toEqual([]);
    });
  });

  describe("R9: pre_basho phase uses rotation", () => {
    it("rotation applies during pre_basho (not full sweep)", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "pre_basho",
        week: 1,
        monthBoundary: false,
        steadyState: true,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      // Should NOT be full sweep — rotation applies
      expect(processed.size).toBeLessThan(43);
      expect(processed.size).toBe(15);
    });
  });

  describe("R10: no roster cap — large rosters are left untouched", () => {
    it("a heya with 35 rikishi keeps all of them through the weekly phase", () => {
      // The JSA has no roster cap — the old weekly release enforcer is gone.
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
      });

      const targetHeya = world.heyas.get("npc_00")!;
      const rikishiIds: string[] = [];
      const rikishiMap = new Map(world.rikishi);
      for (let i = 0; i < 35; i++) {
        const rId = `overflow_r_${i}`;
        const r = createRikishiFixture(rId, { heyaId: "npc_00" });
        rikishiMap.set(rId, r);
        rikishiIds.push(rId);
      }
      targetHeya.rikishiIds = rikishiIds;
      world.heyas = new Map(world.heyas);
      world.heyas.set("npc_00", targetHeya);
      world.rikishi = rikishiMap;
      world.activeRikishiIds = new Set(
        Array.from(rikishiMap.entries())
          .filter(([, r]) => !r?.isRetired)
          .map(([k]) => k)
      );

      const impact = phase01_week_npc_ai(world);
      const resolved = resolveImpacts(world, [impact]);
      const untouched = resolved.heyas.get("npc_00");
      expect(typeof untouched).toBe("object");
      expect(untouched?.rikishiIds?.length ?? 0).toBe(35);
      // Nobody was released into retirement either.
      for (const id of rikishiIds) {
        expect(resolved.rikishi.get(id)?.isRetired ?? false).toBe(false);
      }
    });
  });

  describe("R11: no oyakata update for skipped heyas", () => {
    it("skipped heyas do not appear in oyakataUpdates", () => {
      const world = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 1,
        monthBoundary: false,
        steadyState: true,
      });
      const impact = phase01_week_npc_ai(world);
      const processed = getProcessedHeyaIds(impact);

      // Find a skipped heya
      const allNpcIds = new Set<string>();
      for (let i = 0; i < 43; i++) {
        allNpcIds.add(`npc_${String(i).padStart(2, "0")}`);
      }
      const skipped = Array.from(allNpcIds).filter((id) => !processed.has(id));

      // There should be skipped heyas
      expect(skipped.length).toBeGreaterThan(0);

      // Verify skipped heyas' oyakata are NOT in oyakataUpdates
      const oyakataUpdates = impact.entities?.oyakataUpdates;
      if (oyakataUpdates) {
        for (const skippedId of skipped) {
          const oyId = `oy_${skippedId}`;
          expect(oyakataUpdates.has(oyId)).toBe(false);
        }
      }
    });
  });

  describe("R12: sim hash stable across runs with rotation", () => {
    it("produces identical posture updates for same seed + week on independent calls", () => {
      const world1 = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 7,
        monthBoundary: false,
      });
      const world2 = buildWorldWithNpcHeyas(43, {
        cyclePhase: "interim",
        week: 7,
        monthBoundary: false,
      });

      const impact1 = phase01_week_npc_ai(world1);
      const impact2 = phase01_week_npc_ai(world2);

      const map1 = JSON.stringify([impact1.recruitmentUpdates ?? null, impact1.trainingUpdates ?? null]);
      const map2 = JSON.stringify([impact2.recruitmentUpdates ?? null, impact2.trainingUpdates ?? null]);

      expect(map1).toBe(map2);
    });
  });
});
