/**
 * phase01_daily_welfare.ts
 * ========================
 * Pipeline Phase 1 (Daily) — Daily rikishi maintenance.
 */

import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { WelfareService } from "@/engine/welfare/WelfareService";
import { toRikishiDescriptor } from "@/engine/narrative/descriptorBands";
import { rngFromSeed } from "@/engine/core/rng";
import { computeNextCondition } from "@/engine/tick/conditionTick";
import { MAX_MENTAL_STAT, MIN_MENTAL_STAT, DEFAULT_MENTAL_STAT } from "@/constants/engine/health";
import {
  MIN_WEIGHT,
  WEIGHT_LOSS_STARVATION,
  MENTAL_LOSS_STARVATION,
  WEIGHT_GAIN_HIGH_CALORIE,
  MENTAL_LOSS_POOR,
  WEIGHT_GAIN_MODERATE,
  MENTAL_GAIN_GOOD,
  FATIGUE_RECOVERY_GOOD,
} from "@/constants/engine/condition";
import { getRikishi } from "@/engine/core/queries";
import { finiteOr } from "@/engine/utils/math";

export function phase01_daily_welfare(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_daily_welfare");

  // Cache heya diets
  const heyaDietCache = new Map<string, string>();
  for (const heya of world.heyas.values()) {
    heyaDietCache.set(
      heya.id,
      WelfareService.ensureHeyaWelfareState(heya).activeDiet || "maintenance"
    );
  }

  // PERF: `toRikishiDescriptor` ignores its first arg (`_rng`) — the band math is
  // pure — so a single shared instance replaces a per-rikishi `seedrandom`
  // construction. That construction (ARC4 key-scheduling over a ~40-char seed)
  // was ~95% of this phase's cost at ~N constructions per day tick.
  // If the descriptor API ever consumes the rng, per-rikishi seeding must be
  // restored to preserve the previous deterministic stream layout.
  const descriptorRng = rngFromSeed(`desc-${world.dayIndexGlobal}`, "narrative", "rikishi");

  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r) continue;

    const next = { ...r };

    // 1. Sync Descriptor
    next.descriptor = toRikishiDescriptor(descriptorRng, next, next.descriptor);

    // 2. Diet Effects
    const diet = heyaDietCache.get(next.heyaId);
    if (diet === "austerity") {
      next.weight = Math.max(MIN_WEIGHT, next.weight - WEIGHT_LOSS_STARVATION);
      if (next.stats) {
        next.stats = {
          ...next.stats,
          mental: Math.max(
            MIN_MENTAL_STAT,
            finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) - MENTAL_LOSS_STARVATION
          ),
        };
      }
    } else if (diet === "heavy_bulk") {
      next.weight += WEIGHT_GAIN_HIGH_CALORIE;
      if (next.stats) {
        next.stats = {
          ...next.stats,
          mental: Math.max(
            MIN_MENTAL_STAT,
            finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) - MENTAL_LOSS_POOR
          ),
        };
      }
    } else if (diet === "premium") {
      next.weight += WEIGHT_GAIN_MODERATE;
      if (next.stats) {
        next.stats = {
          ...next.stats,
          mental: Math.min(
            MAX_MENTAL_STAT,
            finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) + MENTAL_GAIN_GOOD
          ),
        };
      }
      if (!next.injured && (next.fatigue ?? 0) > 0) {
        next.fatigue = Math.max(0, (next.fatigue ?? 0) - 1); // Premium recovery
      }
    }

    // 3. Base Daily Fatigue Recovery
    if (!next.injured && (next.fatigue ?? 0) > 0) {
      next.fatigue = Math.max(0, (next.fatigue ?? 0) - FATIGUE_RECOVERY_GOOD);
    }

    // 4. Condition decay (during basho) / recovery (during off-season).
    // PERF: scalar computeNextCondition — `next` is already a clone, so the
    // extra `{ ...r }` inside tickCondition was discarded work per rikishi.
    next.condition = computeNextCondition(
      next,
      world.cyclePhase as Parameters<typeof computeNextCondition>[1]
    );

    // Minimal-patch write (D6 write-volume extinction): the mutation surface of
    // this loop is exactly these five keys. Writing the full `next` clone cost
    // ~188 deep-merge leaves per rikishi per day at 98.9% no-op — measured 27%
    // of the steady offseason week in probe-minimal-patch-upside.ts, with the
    // 4-week byte-identical equivalence gate as proof of semantic equality.
    builder.updateRikishi(id, {
      descriptor: next.descriptor,
      weight: next.weight,
      stats: next.stats,
      fatigue: next.fatigue,
      condition: next.condition,
    });
  }

  return builder.build();
}
