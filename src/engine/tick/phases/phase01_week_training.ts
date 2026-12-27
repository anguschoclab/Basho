/**
 * src/engine/tick/phases/phase01_week_training.ts
 * =================================================
 * Weekly training tick phase.
 *
 * Responsibilities:
 * - Apply standard weekly training bonuses (TrainingService)
 * - Apply heritage bonuses from bloodline traits (BloodlineService)
 * - Apply mentorship technique bleed and adaptability penalties (MentorshipService)
 * - Apply sparring stat bonuses and rivalry seeding (SparringService)
 * - Apply tsukebito assignments and benefits, plus ototodeshi effects (TsukebitoService)
 * - Apply weight journey adjustments (WeightJourney)
 *
 * Impact merging order (sequenced against progressively-resolved world state to prevent stale snapshot clobbering):
 * 1. Training bonuses are applied first (base gains)
 * 2. Heritage bonuses are applied (heritage stat floors)
 * 3. Mentorship bonuses are applied (technique bleed, adaptability penalty)
 * 4. Sparring bonuses are applied (stat bleed from stronger to weaker)
 * 5. Tsukebito and ototodeshi effects are applied (using post-sparring world)
 * 6. Weight journey ticks are applied (using post-tsukebito world)
 *
 * @see TrainingService for standard training logic
 * @see BloodlineService for heritage-based bonuses
 * @see MentorshipService for mentor-apprentice bonuses
 * @see SparringService for sparring partnership bonuses
 * @see TsukebitoService for attendant and junior disciple bonuses
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts, sequenceImpacts } from "@/engine/core/impactMerge";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { TrainingService } from "@/engine/training/TrainingService";
import { BloodlineService } from "@/engine/legacy/BloodlineService";
import { applyMentorshipBonuses } from "@/engine/training/MentorshipService";
import { applyWeeklySparring } from "@/engine/training/SparringService";
import { applyWeeklyDegeiko } from "@/engine/training/DegeikoService";
import { generateIntraHeyaKeiko, emitKeikoMedia } from "@/engine/training/practiceReports";
import {
  assignTsukebito,
  applyWeeklyTsukebitoBenefits,
  applyWeeklyOtotodeshiEffects,
  isEligibleForTsukebito,
} from "@/engine/training/TsukebitoService";
import {
  applyWeightJourneyTick,
  applyPhysicalMaturationTick,
} from "@/engine/training/WeightJourney";
import { EntityCollection } from "@/engine/core/EntityCollection";
import { getRikishi } from "@/engine/core/queries";

/**
 * Weekly training tick phase.
 *
 * Applies standard training, heritage bonuses, mentorship, sparring, tsukebito benefits,
 * and weight journey ticks. Sub-systems are sequenced so their impacts compose correctly.
 *
 * Algorithm:
 * 1. Sequence standard training, heritage, mentorship, and sparring impacts against the base world.
 * 2. Resolve the intermediate world to compute tsukebito assignments and benefits.
 * 3. Resolve the post-tsukebito world to compute weight journey ticks.
 * 4. Merge all sequenced and composed impacts into a single returned StateImpact.
 *
 * @param {WorldState} world - The current world state.
 * @returns {StateImpact} Combined impact describing all training-related changes.
 *
 * @example
 * ```ts
 * const world = makeMockWorld({ rikishi: rikishiMap, bloodlineRegistry: registry });
 * const impact = phase01_week_training(world);
 * const updatedWorld = resolveImpacts(world, [impact]);
 * ```
 */
export function phase01_week_training(world: WorldState): StateImpact {
  // Sequence subsystem computations against a progressively-resolved world:
  // each writes complete `stats`/`fatigue` snapshots derived from its input,
  // so a flat merge would let the last writer's stale values discard earlier
  // gains (e.g. a mentored rikishi losing the whole week's training stats).
  const { impacts: groupImpacts, world: w0 } = sequenceImpacts(world, [
    (w) => TrainingService.applyWeeklyTraining(w),
    (w) => BloodlineService.applyHeritageBonus(w),
    (w) => applyMentorshipBonuses(w),
    (w) => applyWeeklySparring(w),
    (w) => applyWeeklyDegeiko(w),
    // W AB6 — practice-session resolution + coverage. Sequenced after
    // degeiko so cross-stable sessions and intra-heya keiko land in one
    // progressive world before the media pass reads this week's crop.
    (w) => generateIntraHeyaKeiko(w),
    (w) => emitKeikoMedia(w),
  ]);

  // Tsukebito / ototodeshi system (computed on the post-sparring world)
  const tsukebitoImpacts: StateImpact[] = [];
  const activeRikishi = EntityCollection.getActiveRikishi(w0);
  const rikishiByHeya = new Map<string, typeof activeRikishi>();
  for (const r of activeRikishi) {
    const list = rikishiByHeya.get(r.heyaId) ?? [];
    list.push(r);
    rikishiByHeya.set(r.heyaId, list);
  }
  for (const r of activeRikishi) {
    if (!isEligibleForTsukebito(r)) continue;
    // Skip auto-assignment if the player has manually set tsukebito for this senior
    if (r.tsukebitoPlayerSet) {
      // Still apply weekly benefits for any existing player-set assignments
      if (r.tsukebitoIds && r.tsukebitoIds.length > 0) {
        const tsukebitoRikishi = [];
        for (const id of r.tsukebitoIds) {
          const rikishi = getRikishi(w0, id);
          if (rikishi) tsukebitoRikishi.push(rikishi);
        }
        if (tsukebitoRikishi.length > 0) {
          tsukebitoImpacts.push(
            applyWeeklyTsukebitoBenefits(
              w0,
              { seniorId: r.id, tsukebitoIds: r.tsukebitoIds },
              r,
              tsukebitoRikishi
            )
          );
        }
      }
      continue;
    }
    // Skip if already has tsukebito assigned (auto-assigned from a previous tick)
    if (r.tsukebitoIds && r.tsukebitoIds.length > 0) {
      const tsukebitoRikishi = [];
      for (const id of r.tsukebitoIds) {
        const rikishi = getRikishi(w0, id);
        if (rikishi) tsukebitoRikishi.push(rikishi);
      }
      if (tsukebitoRikishi.length > 0) {
        tsukebitoImpacts.push(
          applyWeeklyTsukebitoBenefits(
            w0,
            { seniorId: r.id, tsukebitoIds: r.tsukebitoIds },
            r,
            tsukebitoRikishi
          )
        );
        continue;
      }
    }
    const heyaMates = rikishiByHeya.get(r.heyaId) ?? [];
    const assignment = assignTsukebito(w0, r, heyaMates);
    if (assignment.tsukebitoIds.length === 0) continue;
    // Persist the assignment on the senior rikishi
    tsukebitoImpacts.push(
      createImpactBuilder("phase01_week_training")
        .updateRikishi(r.id, {
          tsukebitoIds: assignment.tsukebitoIds,
        })
        .build()
    );
    const tsukebitoRikishi = [];
    for (const id of assignment.tsukebitoIds) {
      const rikishi = getRikishi(w0, id);
      if (rikishi) tsukebitoRikishi.push(rikishi);
    }
    tsukebitoImpacts.push(applyWeeklyTsukebitoBenefits(w0, assignment, r, tsukebitoRikishi));
  }
  for (const [heyaId, heyaRikishi] of rikishiByHeya) {
    tsukebitoImpacts.push(applyWeeklyOtotodeshiEffects(w0, heyaId, heyaRikishi));
  }

  // Weight journey + physical maturation ticks — process all active rikishi
  // on the world after tsukebito effects so its stats snapshot composes
  // with theirs.
  const wAfterTsukebito = tsukebitoImpacts.length ? resolveImpacts(w0, tsukebitoImpacts) : w0;
  const weightJourneyImpacts: StateImpact[] = [];
  for (const rikishi of EntityCollection.getActiveRikishi(wAfterTsukebito)) {
    const heya = EntityCollection.getHeya(wAfterTsukebito, rikishi.heyaId);
    weightJourneyImpacts.push(applyWeightJourneyTick(rikishi, heya, wAfterTsukebito));
    weightJourneyImpacts.push(applyPhysicalMaturationTick(rikishi, heya, wAfterTsukebito));
  }

  return mergeImpacts([...groupImpacts, ...tsukebitoImpacts, ...weightJourneyImpacts]);
}
