import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { CulturalRitualKind } from "@/engine/types/uranai";
import type { UranaiTradition } from "@/engine/types/person";
import { rngForWorld } from "@/engine/core/rng";
import { cultureMemoryWeight } from "@/engine/npc/cognition/observationMemory";
import { calculateYakudoshi } from "@/engine/uranai/calculations";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";

export interface CulturalAgentContext {
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
}

export interface CulturalAgentResult {
  shouldAct: boolean;
  targetPersonId?: Id;
  action?: "consultation" | "ritual";
  tradition?: UranaiTradition;
  ritual?: CulturalRitualKind;
  reason?: string;
  reasoning: string[];
}

function currentWeek(world: WorldState): number {
  return world.calendar?.currentWeek ?? world.week ?? 0;
}

/** Evaluate whether this oyakata uses uranai/ritual support this week.
 * Decisions are driven by the manager's public traditionalism and calendar-visible
 * yakudoshi context, not by privileged knowledge of hidden belief strength. */
export function spawnCulturalAgent(ctx: CulturalAgentContext): CulturalAgentResult {
  const { world, heya, oyakata } = ctx;
  const reasoning: string[] = [];
  const week = currentWeek(world);
  const rawTradition = oyakata.traits?.identityRigidity ?? 0.5;
  // L6/C8 — alignment-observation consumer: remembered morale-collapse
  // instability lowers the cultural-intervention threshold. The memory is
  // the oyakata's own consolidation output — observed misalignment persists
  // as unease even after the immediate band recovers.
  const tradition = Math.min(
    1,
    rawTradition + cultureMemoryWeight(oyakata.memory?.observations, week)
  );

  if ((heya.rikishiIds ?? []).length === 0) {
    return {
      shouldAct: false,
      reasoning: ["[Culture Agent] No rikishi available for cultural observance"],
    };
  }
  if (tradition < 0.25) {
    return {
      shouldAct: false,
      reasoning: ["[Culture Agent] Skeptical oyakata sees no need for ritual expenditure"],
    };
  }

  const rng = rngForWorld(world, "culture", `npc-cultural-${heya.id}-${week}`);
  type Candidate = {
    rikishi: Rikishi;
    personId: Id;
    score: number;
    yakudoshi: "main" | "adjacent" | "none";
  };
  const candidates: Candidate[] = [];
  for (const rikishiId of heya.rikishiIds ?? []) {
    const rikishi = world.rikishi.get(rikishiId);
    const personId = rikishi?.personId;
    const person = personId ? world.personIdentities?.get(personId) : undefined;
    if (!rikishi || !personId || !person || rikishi.isRetired) continue;
    const yakudoshi = calculateYakudoshi(
      person.birthDate,
      world.calendar?.year ?? world.year,
      person.sex
    );
    let score = yakudoshi.phase === "main" ? 100 : yakudoshi.phase === "adjacent" ? 70 : 20;
    if (rikishi.injured || (rikishi.injuryWeeksRemaining ?? 0) > 0) score += 15;
    if ((rikishi.currentBashoLosses ?? 0) > (rikishi.currentBashoWins ?? 0)) score += 10;
    if (isSekitoriDivision(rikishi.division)) score += 5;
    score += rng.int(0, 9);
    candidates.push({ rikishi, personId, score, yakudoshi: yakudoshi.phase });
  }
  candidates.sort((a, b) => b.score - a.score || a.personId.localeCompare(b.personId));
  const best = candidates[0];
  if (!best) {
    return {
      shouldAct: false,
      reasoning: ["[Culture Agent] No canonical person identity available for the roster"],
    };
  }

  const strongYakudoshiCase = best.yakudoshi !== "none" && tradition >= 0.5;
  const observantCase = tradition >= 0.45 && best.score >= 80;
  const backgroundPractice = tradition >= 0.6 && rng.next() < (tradition >= 0.8 ? 0.2 : 0.1);
  if (!strongYakudoshiCase && !observantCase && !backgroundPractice) {
    return {
      shouldAct: false,
      reasoning: [
        `[Culture Agent] Tradition ${tradition}; no sufficiently pressing cultural concern this week`,
      ],
    };
  }

  if (best.yakudoshi !== "none") {
    reasoning.push(
      `[Culture Agent] ${best.rikishi.shikona} is in a ${best.yakudoshi} yakudoshi year — arranging yakubarai`
    );
    return {
      shouldAct: true,
      targetPersonId: best.personId,
      action: "ritual",
      ritual: "yakubarai",
      reason: `${best.yakudoshi} yakudoshi purification`,
      reasoning,
    };
  }

  const useConsultation = rng.next() < 0.5;
  if (useConsultation) {
    reasoning.push(
      `[Culture Agent] Seeking Nine Star Ki guidance for ${best.rikishi.shikona}'s timing and direction`
    );
    return {
      shouldAct: true,
      targetPersonId: best.personId,
      action: "consultation",
      tradition: "nineStarKi",
      reason: "timing and directional guidance",
      reasoning,
    };
  }

  reasoning.push(`[Culture Agent] Arranging omikuji reassurance for ${best.rikishi.shikona}`);
  return {
    shouldAct: true,
    targetPersonId: best.personId,
    action: "ritual",
    ritual: "omikuji",
    reason: "ritual reassurance",
    reasoning,
  };
}
