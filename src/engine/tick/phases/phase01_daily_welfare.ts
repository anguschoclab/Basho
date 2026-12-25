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

/** Content equality for descriptor leaves: scalar bands, flat string objects
 *  (archetypeLabel), and string arrays (injuryModifiers) — depth-1 inner
 *  comparison suffices because every descriptor leaf is flat at that level. */
function descLeafEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  if (
    typeof a === "object" &&
    a !== null &&
    typeof b === "object" &&
    b !== null &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    return (
      aKeys.length === bKeys.length &&
      aKeys.every(
        (k) =>
          (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]
      )
    );
  }
  return false;
}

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
    next.descriptor = toRikishiDescriptor(descriptorRng, next, next.descriptor, world.year);

    // 2. Diet Effects
    // Mental-leaf patching (D6 write-volume extinction): the diet branches
    // only ever adjust `mental` — writing a full stats spread cost ~10
    // leaves/rikishi/day at ~90% no-op, and the spread's fresh reference
    // defeated the reference gate below even when mental was clamped to no
    // change. Compute the leaf directly and compare against the RAW value:
    // finiteOr coercion is load-bearing repair for NaN/undefined mental, so
    // strict !== lets repair writes through while clamped self-writes skip.
    let mentalWrite: number | undefined;
    const diet = heyaDietCache.get(next.heyaId);
    if (diet === "austerity") {
      next.weight = Math.max(MIN_WEIGHT, next.weight - WEIGHT_LOSS_STARVATION);
      if (next.stats) {
        const mental = Math.max(
          MIN_MENTAL_STAT,
          finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) - MENTAL_LOSS_STARVATION
        );
        if (mental !== next.stats.mental) mentalWrite = mental;
      }
    } else if (diet === "heavy_bulk") {
      next.weight += WEIGHT_GAIN_HIGH_CALORIE;
      if (next.stats) {
        const mental = Math.max(
          MIN_MENTAL_STAT,
          finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) - MENTAL_LOSS_POOR
        );
        if (mental !== next.stats.mental) mentalWrite = mental;
      }
    } else if (diet === "premium") {
      next.weight += WEIGHT_GAIN_MODERATE;
      if (next.stats) {
        const mental = Math.min(
          MAX_MENTAL_STAT,
          finiteOr(next.stats.mental, DEFAULT_MENTAL_STAT) + MENTAL_GAIN_GOOD
        );
        if (mental !== next.stats.mental) mentalWrite = mental;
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
      world.cyclePhase
    );

    // Minimal-patch write (D6 write-volume extinction): the mutation surface of
    // this loop is exactly these five keys. Writing the full `next` clone cost
    // ~188 deep-merge leaves per rikishi per day at 98.9% no-op — measured 27%
    // of the steady offseason week in probe-minimal-patch-upside.ts, with the
    // 4-week byte-identical equivalence gate as proof of semantic equality.
    //
    // Reference gates (D6 residual, 2026-12-22): `next` is a shallow clone, so
    // any key this loop did not reassign still carries the SAME reference as
    // the base entity — and deepMerge has no reference-equality short-circuit,
    // meaning an unchanged object key written here costs full recursion +
    // re-allocation for nothing. toRikishiDescriptor now returns `prev` when
    // content-identical, so the descriptor gate captures its daily no-op
    // reconstruction too. Skipping an unchanged key is semantics-preserving:
    // the merge would have produced the identical leaf values.
    const patch: {
      descriptor?: Partial<typeof next.descriptor>;
      weight?: number;
      stats?: { mental: number };
      fatigue?: number;
      condition?: number;
    } = {};
    // Descriptor leaf-diffing (D6 write-volume extinction): the reference
    // gate is all-or-nothing at object level, but a band crossing typically
    // changes ONE leaf — the full-object rewrite cost ~10 leaves at >90%
    // no-op (measured: every non-triggering band leaf at 99-100% no-op).
    // Scalar bands compare by strict !==; archetypeLabel (flat object) and
    // injuryModifiers (string array) compare by content, since the rebuild
    // mints fresh references for identical content. Deep-union merge applies
    // a partial descriptor patch leaf-by-leaf identically to the full object.
    if (next.descriptor !== r.descriptor) {
      const descPatch: Record<string, unknown> = {};
      for (const key of Object.keys(next.descriptor) as Array<keyof typeof next.descriptor>) {
        const newVal = next.descriptor[key];
        const baseVal = r.descriptor?.[key];
        if (!descLeafEqual(newVal, baseVal)) descPatch[key] = newVal;
      }
      if (Object.keys(descPatch).length > 0) {
        patch.descriptor = descPatch as Partial<typeof next.descriptor>;
      }
    }
    if (next.weight !== r.weight) patch.weight = next.weight;
    if (mentalWrite !== undefined) patch.stats = { mental: mentalWrite };
    if (next.fatigue !== r.fatigue) patch.fatigue = next.fatigue;
    if (next.condition !== r.condition) patch.condition = next.condition;
    if (Object.keys(patch).length > 0) builder.updateRikishi(id, patch);
  }

  return builder.build();
}
