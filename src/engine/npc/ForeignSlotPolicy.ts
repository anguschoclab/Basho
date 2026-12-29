/**
 * ForeignSlotPolicy.ts — WS6 foreign-slot intelligence (canon §5, §9.3).
 *
 * The foreign slot is consumed ONLY by rikishi without Japanese citizenship
 * (§5.1–5.2). Dual citizens — rare foreign-born recruits holding a Japanese
 * passport — never consume it (§5.3) and are always recruitable (§5.4).
 *
 * NPC policy layer:
 *   - `candidateConsumesForeignSlot` — candidate-side slot check.
 *   - `foreignSlotOccupied` — heya-side slot check (roster + signed-pending).
 *   - `foreignSlotBidAggression` — persona multiplier: bold, ambitious
 *     managers and "Foreign Talent Believer"s pursue foreign talent harder.
 *   - `foreignRetentionMultiplier` — §9.3 sunk-cost reluctance: foreign-slot
 *     rikishi are held measurably longer than equivalent natives.
 */
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import {
  getForeignCountsByHeya,
  candidateConsumesForeignSlot,
} from "@/engine/generation/talentPoolReads";
import {
  FOREIGN_SLOT_BELIEVER_QUIRK_BONUS,
  FOREIGN_PIPELINE_BONUS_MULT,
  FOREIGN_SUNK_COST_RETENTION_MULT,
  FOREIGN_BID_BLOCKING_QUIRKS,
  FOREIGN_BID_TAPER_START_AGE,
  FOREIGN_BID_TAPER_END_AGE,
  FOREIGN_PURSUIT_SELECTIVITY_FLOOR,
  FOREIGN_PURSUIT_SELECTIVITY_RANGE,
  FOREIGN_PIPELINE_POSTURE_GATE,
  FOREIGN_SLOT_AGGRESSION_CAP,
  NPC_TRAINEE_QUEUE_MIN_REPUTATION,
  NPC_TRAINEE_QUEUE_MIN_AGGRESSION,
} from "@/constants/engine/recruitment";
import { foreignPursuitOf } from "@/engine/npc/cognition/policyProfile";

export { candidateConsumesForeignSlot };

/**
 * Whether the heya's single foreign slot is currently spoken for — counting
 * rostered foreign-slot rikishi (the slot binds at debut citizenship;
 * post-debut naturalization does NOT free it) plus foreign candidates
 * already signed but not yet materialized.
 */
export function foreignSlotOccupied(world: WorldState, heyaId: Id): boolean {
  return (getForeignCountsByHeya(world).get(heyaId) ?? 0) >= 1;
}

/**
 * How hard this oyakata chases foreign talent — a multiplier on the foreign
 * bid. >1 for bold/ambitious personas and Foreign Talent Believers; <1 for
 * conservative stables that treat the slot as a last resort.
 *
 * `heyaHadForeigner` models the established-channel effect: a stable that
 * has fielded a foreigner before retains the amateur-network relationships
 * to pursue a replacement above base parity.
 */
export function foreignSlotBidAggression(
  oyakata: Oyakata,
  opts?: { heyaHadForeigner?: boolean; pipelineOpen?: boolean }
): number {
  // Domestic-only pipelines: these oyakata never take a foreigner.
  if (FOREIGN_BID_BLOCKING_QUIRKS.some((q) => oyakata.quirks?.includes(q))) return 0;
  // Late-tenure taper: no new foreign pipeline opens near retirement.
  const age = oyakata.age ?? 50;
  if (age >= FOREIGN_BID_TAPER_END_AGE) return 0;
  // L8 — the canonical lens: bid aggression derives from the foreignPursuit
  // posture (foreignSlotAggression + dual-citizen fluency when the channel
  // is live), the C1 trait written for exactly this decision. The pre-L8
  // formula keyed off riskTolerance+starBias with a 0.4 floor — even the
  // most foreign-averse master bid 40%, and the league saturated at 0.90
  // occupancy against the real-league-plausible [0.15, 0.45] band.
  const posture = foreignPursuitOf(oyakata.traits, opts?.pipelineOpen ?? false);
  const base = Math.min(
    1,
    Math.max(0, (posture - FOREIGN_PURSUIT_SELECTIVITY_FLOOR) / FOREIGN_PURSUIT_SELECTIVITY_RANGE)
  );
  const quirkBonus = oyakata.quirks.includes("foreign_talent_believer")
    ? FOREIGN_SLOT_BELIEVER_QUIRK_BONUS
    : 0;
  // Established-channel replacement: the network effect is posture-gated —
  // a foreign-cool heya does not re-up out of mere incumbency (canon §9.3
  // sunk-cost texture is retention of the active foreigner, not automatic
  // replacement — that channel lives in foreignRetentionMultiplier).
  const pipelineMult =
    opts?.heyaHadForeigner && posture >= FOREIGN_PIPELINE_POSTURE_GATE
      ? FOREIGN_PIPELINE_BONUS_MULT
      : 1;
  const aggression = Math.min(FOREIGN_SLOT_AGGRESSION_CAP, (base + quirkBonus) * pipelineMult);
  if (aggression <= 0) return 0;
  if (age >= FOREIGN_BID_TAPER_START_AGE) {
    return (
      aggression *
      (1 -
        (age - FOREIGN_BID_TAPER_START_AGE) /
          (FOREIGN_BID_TAPER_END_AGE - FOREIGN_BID_TAPER_START_AGE))
    );
  }
  return aggression;
}

/**
 * §9.3 — sunk-cost retention: foreign-slot rikishi resist forced release.
 * Returns the factor applied to a rikishi's retention score in
 * retirement/release decisions; >1 means "holds on longer".
 */
export function foreignRetentionMultiplier(
  rikishi: Rikishi,
  _oyakata: Oyakata,
  currentYear: number
): number {
  return countsAsForeign(rikishi, currentYear) ? FOREIGN_SUNK_COST_RETENTION_MULT : 1;
}

/**
 * DF3 — whether this NPC stable deliberately uses the trainee queue: it may
 * sign a foreign prospect even with the slot occupied, warehousing him as a
 * trainee until the slot opens. Reserved for high-prestige stables whose
 * master genuinely believes in foreign talent — the real-world pattern of
 * destination stables queueing a prospect worth waiting years for.
 *
 * One-deep: a stable already carrying a trainee never queues a second.
 * Prospect quality is gated separately by the caller (only exceptional
 * perceived talent justifies pipeline years).
 */
export function npcQueueCapableHeya(
  world: WorldState,
  heya: { id: Id; reputation?: number; hadForeigner?: boolean },
  oyakata: Oyakata
): boolean {
  if ((heya.reputation ?? 0) < NPC_TRAINEE_QUEUE_MIN_REPUTATION) return false;
  if (
    foreignSlotBidAggression(oyakata, { heyaHadForeigner: heya.hadForeigner }) <
    NPC_TRAINEE_QUEUE_MIN_AGGRESSION
  ) {
    return false;
  }
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (r && r.heyaId === heya.id && r.isTrainee === true) return false;
  }
  return true;
}
