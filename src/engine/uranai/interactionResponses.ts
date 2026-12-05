/**
 * Interaction cultural responses — folklore compatibility consumed at real
 * mentor/sparring/degeiko interaction completion (plan §3.4, U20).
 *
 * Hard constraints honored here:
 * - Folklore-only: responses write ONLY the bounded social-response channel.
 *   No objective ability, training, health, morale-math, judging, or
 *   bout-outcome effect — boutEfficiency/trainingMultiplier stay neutral.
 * - Shared experience dominates: negative readings decay toward zero as the
 *   pair's accumulated weekly-completion familiarity grows; unfavorable
 *   folklore cannot permanently sour a proven partnership.
 * - Consume once per completion: familiarity increments once per weekly
 *   application keyed by sorted person pair — reassignment never increments.
 * - No all-pairs matrix: compatibility is computed pairwise on demand, only
 *   for pairs that actually completed an interaction this week.
 */

import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { CivilDate } from "@/engine/calendar/civilDate";
import { addDaysCivil } from "@/engine/calendar/civilDate";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { scoreAishoCompatibility } from "@/engine/uranai/compatibility";
import type { CulturalActiveEffect } from "@/engine/types/uranai";

/** Directional sukuyo role favorability — small folklore adjustments, ±0.15 max. */
const ROLE_ADJUST: Record<string, number> = {
  栄: 0.15,
  親: 0.12,
  友: 0.1,
  成: 0.05,
  安: 0.03,
  命: 0,
  業: 0,
  胎: 0,
  衰: -0.08,
  危: -0.12,
  壊: -0.15,
};

/** Familiarity (in completed shared weeks) at which unfavorable folklore is fully dominated by shared experience. */
const EXPERIENCE_DOMINANCE_WEEKS = 26;
const RESPONSE_CLAMP = 3;

export function personPairKey(personAId: string, personBId: string): string {
  return [personAId, personBId].sort().join("|");
}

/**
 * Map a compatibility reading into a bounded per-person response delta.
 * Negative outcomes decay multiplicatively with familiarity — after
 * EXPERIENCE_DOMINANCE_WEEKS of shared training an unfavorable reading no
 * longer produces any negative response. Positive readings persist: shared
 * experience never needs to rescue a favorable one.
 */
export function interactionResponseDelta(
  compatibilityScore: number,
  directionalAdjust: number,
  familiarityWeeks: number
): number {
  const raw = Math.max(-1, Math.min(1, compatibilityScore * 0.4)) + directionalAdjust;
  if (raw >= 0) return Math.round(Math.min(1, raw) * 100) / 100;
  const decay = Math.max(0, 1 - familiarityWeeks / EXPERIENCE_DOMINANCE_WEEKS);
  return Math.round(Math.max(-1, raw * decay) * 100) / 100;
}

function mergedEffect(
  existing: CulturalActiveEffect | undefined,
  personId: string,
  now: CivilDate,
  delta: number
): CulturalActiveEffect {
  const socialResponse = Math.max(
    -RESPONSE_CLAMP,
    Math.min(RESPONSE_CLAMP, (existing?.socialResponse ?? 0) + delta)
  );
  return {
    personId,
    date: existing?.date ?? now,
    expiresOn: addDaysCivil(now, 7),
    boutEfficiency: existing?.boutEfficiency ?? 1,
    trainingMultiplier: existing?.trainingMultiplier ?? 1,
    socialResponse,
    sourceActionKey: existing?.sourceActionKey,
  };
}

/**
 * Consume compatibility at an interaction completion for one pair.
 * Reads and increments the persisted per-pair familiarity counter in the
 * heya's culture state — familiarity is the count of weekly completions,
 * never of assignments, so dissolving/reforming a pair does not farm it.
 * No-op when either participant lacks a canonical person identity.
 */
export function queueInteractionResponse(
  builder: ImpactBuilder,
  world: WorldState,
  heyaId: string,
  a: Rikishi,
  b: Rikishi,
  kind: "mentor" | "sparring" | "degeiko" | "staff"
): void {
  const aPid = a.personId;
  const bPid = b.personId;
  if (!aPid || !bPid) return;
  const ia = world.personIdentities?.get(aPid);
  const ib = world.personIdentities?.get(bPid);
  if (!ia || !ib) return;

  const culture = world.narrative.culture?.heyas?.[heyaId];
  const key = personPairKey(aPid, bPid);
  const familiarity = culture?.interactionFamiliarity?.[key] ?? 0;

  const compat = scoreAishoCompatibility(ia, ib);
  const adjustA = ROLE_ADJUST[compat.ab.role] ?? 0;
  const adjustB = ROLE_ADJUST[compat.ba.role] ?? 0;

  const deltaA = interactionResponseDelta(compat.score, adjustA, familiarity);
  const deltaB = interactionResponseDelta(compat.score, adjustB, familiarity);

  const now = getWorldCivilDate(world);
  // Each participant's response is recorded in their OWN heya's culture state —
  // cross-heya interactions (degeiko) stay correct. Familiarity increments in
  // every participating heya; same-heya pairs collapse to one key naturally.
  const participants: Array<{ rikishi: Rikishi; pid: string; delta: number }> = [
    { rikishi: a, pid: aPid, delta: deltaA },
    { rikishi: b, pid: bPid, delta: deltaB },
  ];
  const patches = new Map<
    string,
    {
      activeEffects: Record<string, CulturalActiveEffect>;
      interactionFamiliarity: Record<string, number>;
    }
  >();
  for (const { rikishi, pid, delta } of participants) {
    const targetHeya = rikishi.heyaId ?? heyaId;
    const targetCulture = world.narrative.culture?.heyas?.[targetHeya];
    let patch = patches.get(targetHeya);
    if (!patch) {
      patch = { activeEffects: {}, interactionFamiliarity: {} };
      patches.set(targetHeya, patch);
    }
    // P5 zero-delta gate: when the response is exactly zero (a dominated
    // unfavorable reading at high familiarity) and no effect entry exists,
    // the write would create a semantically inert record — neutral on every
    // consumed channel. Skipping it is rigorous equivalence, not drift:
    // getActiveCulturalEffect consumers treat absence and zero-values
    // identically. The gate deliberately does NOT apply when an entry already
    // exists — skipping there would let accumulated residue expire away,
    // which IS a semantic change. Familiarity is always written: it is the
    // experience-accumulation mechanism itself.
    const existing = targetCulture?.activeEffects?.[pid];
    if (delta !== 0 || existing) {
      patch.activeEffects[pid] = mergedEffect(existing, pid, now, delta);
    }
    patch.interactionFamiliarity[key] = familiarity + 1;
  }
  for (const [targetHeya, patch] of patches) builder.patchHeyaCulture(targetHeya, patch);
  void kind;
}

/**
 * Staff service completion — the U20 staff leg. A heya's staff serve the
 * rikishi cohort every week (the canonical completion event is the weekly
 * staff tick); their folklore compatibility colors the social climate of the
 * service relationship.
 *
 * Scaling is structural, not tunable-texture: the staff member's influence
 * on each rikishi is divided by the rikishi's staff count and vice versa, so
 * the aggregate weekly staff contribution to any one person is bounded like
 * a single training interaction — large stables cannot stack uncapped
 * folklore pressure, and tiny stables gain no advantage. Familiarity is
 * keyed per staff–rikishi pair exactly like the training paths: reassignment
 * or roster churn never farms it, and shared service dominates unfavorable
 * readings on the same 26-week horizon.
 */
export function queueStaffServiceResponses(
  builder: ImpactBuilder,
  world: WorldState,
  heyaId: string
): void {
  const heya = world.heyas?.get(heyaId);
  if (!heya) return;
  const staffMembers = (heya.staffIds ?? [])
    .map((id) => world.staff?.get(id))
    .filter(
      (st): st is NonNullable<typeof st> => !!st && st.careerPhase !== "retired" && !!st.personId
    );
  const roster = (heya.rikishiIds ?? [])
    .map((id) => world.rikishi?.get(id))
    .filter((r): r is Rikishi => !!r && !!r.personId);
  if (staffMembers.length === 0 || roster.length === 0) return;

  const now = getWorldCivilDate(world);
  const culture = world.narrative.culture?.heyas?.[heyaId];
  const activeEffects: Record<string, CulturalActiveEffect> = {};
  const interactionFamiliarity: Record<string, number> = {};
  for (const staff of staffMembers) {
    const staffPid = staff.personId;
    if (!staffPid) continue;
    const staffIdentity = world.personIdentities?.get(staffPid);
    if (!staffIdentity) continue;
    for (const rikishi of roster) {
      const rikishiPid = rikishi.personId;
      if (!rikishiPid) continue;
      const rikishiIdentity = world.personIdentities?.get(rikishiPid);
      if (!rikishiIdentity) continue;

      const key = personPairKey(staffPid, rikishiPid);
      const familiarity = culture?.interactionFamiliarity?.[key] ?? 0;
      const compat = scoreAishoCompatibility(staffIdentity, rikishiIdentity);
      const adjustStaff = ROLE_ADJUST[compat.ab.role] ?? 0;
      const adjustRikishi = ROLE_ADJUST[compat.ba.role] ?? 0;

      const staffScale = 1 / Math.max(1, roster.length);
      const rikishiScale = 1 / Math.max(1, staffMembers.length);
      const deltaStaff =
        interactionResponseDelta(compat.score, adjustStaff, familiarity) * staffScale;
      const deltaRikishi =
        interactionResponseDelta(compat.score, adjustRikishi, familiarity) * rikishiScale;

      // Accumulate through the in-flight patch, not the culture base: each
      // pair's scaled contribution must SUM across the cohort (the documented
      // cohort-scaling design). Reading the base afresh per pair would keep
      // only the last pair's share — the overwrite bug this ordering fixes.
      // The P5 zero-delta gate applies per write: a dominated zero delta with
      // no prior entry (neither in culture nor accumulated) writes nothing.
      const staffBase = activeEffects[staffPid] ?? culture?.activeEffects?.[staffPid];
      if (deltaStaff !== 0 || staffBase) {
        activeEffects[staffPid] = mergedEffect(staffBase, staffPid, now, deltaStaff);
      }
      const rikishiBase = activeEffects[rikishiPid] ?? culture?.activeEffects?.[rikishiPid];
      if (deltaRikishi !== 0 || rikishiBase) {
        activeEffects[rikishiPid] = mergedEffect(rikishiBase, rikishiPid, now, deltaRikishi);
      }
      interactionFamiliarity[key] = familiarity + 1;
    }
  }
  if (Object.keys(activeEffects).length > 0 || Object.keys(interactionFamiliarity).length > 0) {
    builder.patchHeyaCulture(heyaId, { activeEffects, interactionFamiliarity });
  }
}
