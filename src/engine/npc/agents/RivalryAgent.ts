/**
 * RivalryAgent.ts
 * ===============
 * Worker agent for rivalry management — C11 restructure.
 *
 * Input is the SCOPED portfolio (C11.1): only pairs involving this heya,
 * filtered once in the assessment layer. Output is a typed escalation target
 * (C11.2): vendetta escalations address the specific grudged rikishi pair;
 * strategic escalations address the rival STABLE as an institution. The
 * mixed-type target array is abolished — execution shifts exactly the
 * addressed target.
 */

import type { Oyakata } from "@/engine/types/oyakata";
import type { RivalryPairState } from "@/constants/engine/rivalry";
import type { RivalryTarget } from "@/engine/narrative/rivalry/targets";
import { incidentMemoryWeights } from "@/engine/npc/cognition/observationMemory";

type HeyaPair = {
  id: string;
  heyaAId: string;
  heyaBId: string;
  heat: number;
  aWins: number;
  bWins: number;
  label?: string;
};

export interface RivalryAgentContext {
  oyakata: Oyakata;
  /** C11.1 scoped portfolio — rikishi-level pairs involving this heya only. */
  scopedPairs: Record<string, RivalryPairState>;
  /** C11.1 scoped portfolio — heya-level pairs naming this heya only. */
  scopedHeyaPairs: Record<string, HeyaPair>;
  /** This heya's own id — needed to read the other side of heya pairs. */
  heyaId: string;
  /** Current week — observation-memory windows are week-indexed. Optional:
   *  absent in legacy/test fixtures means no memory weighting (window math
   *  needs a clock); the production wiring always supplies it. */
  currentWeek?: number;
  currentMood?: string;
  /** WS5 — rivalry keys involving stables/oyakata on this oyakata's grudge list. */
  grudgeRivalryKeys?: string[];
}

export interface RivalryAgentResult {
  escalateRivalry: boolean;
  deescalateRivalry: boolean;
  /** C11.2 — exactly one typed target for the escalation/de-escalation. */
  target?: RivalryTarget;
  /** Heat of the addressed target at decision time — feeds C11.5 urgency distortion. */
  targetHeat?: number;
  /**
   * C11.4 — torikumi influence registration the oyakata wants this basho.
   * Aggressive/ambitious masters pull the rival toward their rikishi;
   * anxious or compassionate masters pay to keep them apart.
   */
  influenceRegistration?: {
    direction: "attract" | "avoid";
    target: RivalryTarget;
    boutsTotal: number;
  };
  /** WS5/WS7 — the escalation was driven by an oyakata grudge, not ambition. */
  escalatedViaGrudge?: boolean;
  escalateStrategy: "aggressive" | "calculated" | "defensive";
  /** L6/C8 — incident-observation memory weight (0..15): remembered rivalry
   *  incidents sustain escalation salience after the live heat decays. The
   *  producer adds it to the escalation intent's utility. */
  memoryIncidentUtility?: number;
  reasoning: string[];
}

function otherHeyaId(pair: HeyaPair, heyaId: string): string {
  return pair.heyaAId === heyaId ? pair.heyaBId : pair.heyaAId;
}

/**
 * Rivalry Worker: evaluates the scoped portfolio, personality, and strategic
 * texture; picks at most one typed escalation/de-escalation target.
 */
interface EscalationCourse {
  escalateRivalry: boolean;
  deescalateRivalry: boolean;
  escalatedViaGrudge: boolean;
  target: RivalryTarget | undefined;
  escalateStrategy: "aggressive" | "calculated" | "defensive";
  targetHeat: number | undefined;
}

/**
 * The escalation-course decision: vendetta-first, then ambition-driven
 * strategic escalation, compassionate de-escalation under overheating, and
 * the mood overrides. Pure portfolio reasoning — no influence appetite.
 */
function decideEscalationCourse(
  ctx: RivalryAgentContext,
  scoped: {
    highHeatPairs: string[];
    mediumHeatPairs: string[];
    highHeyaPairs: HeyaPair[];
    mediumHeyaPairs: HeyaPair[];
    heyaPairsByHeat: HeyaPair[];
  },
  reasoning: string[]
): EscalationCourse {
  const { oyakata, scopedPairs, scopedHeyaPairs, heyaId, currentMood } = ctx;
  const isAmbitious = oyakata.traits.starBias > 0.6;
  const isRiskTaker = oyakata.traits.riskTolerance > 0.6;
  const isTraditionalist = oyakata.traits.identityRigidity > 0.7;
  const isCompassionate = oyakata.traits.welfareSensitivity > 0.6;
  const { highHeatPairs, mediumHeatPairs, highHeyaPairs, mediumHeyaPairs, heyaPairsByHeat } = scoped;

  let escalateRivalry = false;
  let escalatedViaGrudge = false;
  let target: RivalryTarget | undefined;
  let escalateStrategy: "aggressive" | "calculated" | "defensive" = "calculated";
  let deescalateRivalry = false;

  // Strategic target preference: the hottest medium-heat HEYA pair — the
  // institution-to-institution escalation the pre-L5 execution approximated,
  // now chosen explicitly by the agent rather than re-selected downstream.
  const pickStrategicTarget = (): RivalryTarget | undefined => {
    const pick = mediumHeyaPairs[0] ?? heyaPairsByHeat[0];
    if (pick) return { kind: "heya", heyaId: otherHeyaId(pick, heyaId) };
    // No heya-level texture — fall back to the hottest medium rikishi pair.
    const fallbackKey = mediumHeatPairs[0] ?? Object.keys(scopedPairs)[0];
    return fallbackKey ? { kind: "pair", pairKey: fallbackKey } : undefined;
  };

  // WS5 — vendetta: a grudged rivalry is escalated preferentially; the grudge
  // addresses the SPECIFIC rikishi pair (personal, not institutional) and
  // overrides ambition checks but not sanity (never escalates boiling further).
  const grudgeKeys = (ctx.grudgeRivalryKeys ?? []).filter(
    (k) => scopedPairs[k] && scopedPairs[k].heat < 80
  );
  if (grudgeKeys.length > 0) {
    escalateRivalry = true;
    escalatedViaGrudge = true;
    target = { kind: "pair", pairKey: grudgeKeys[0] };
    escalateStrategy = currentMood === "furious" ? "aggressive" : "calculated";
    reasoning.push(
      "[Rivalry Agent] Personal vendetta — escalating the grudged pair regardless of ambition"
    );
  }

  // Ambition-driven escalation — strategic/institutional target.
  if (!escalateRivalry && isAmbitious && (mediumHeyaPairs.length > 0 || mediumHeatPairs.length > 0)) {
    escalateRivalry = true;
    target = pickStrategicTarget();
    if (isRiskTaker) {
      escalateStrategy = "aggressive";
      reasoning.push("[Rivalry Agent] Risk-taker chooses aggressive escalation");
    } else if (isTraditionalist) {
      escalateStrategy = "defensive";
      reasoning.push("[Rivalry Agent] Traditionalist chooses defensive escalation");
    } else {
      reasoning.push("[Rivalry Agent] Calculated escalation approach");
    }
  }

  // De-escalation — overheated portfolio pressure on a compassionate master.
  if (highHeyaPairs.length + highHeatPairs.length > 3 && isCompassionate) {
    deescalateRivalry = true;
    escalateRivalry = false;
    const cooled = highHeyaPairs[0];
    target = cooled
      ? { kind: "heya", heyaId: otherHeyaId(cooled, heyaId) }
      : { kind: "pair", pairKey: highHeatPairs[0] };
    reasoning.push("[Rivalry Agent] Compassionate oyakata de-escalates overheated rivalry");
  }

  // Mood overrides.
  if (currentMood === "anxious") {
    if (escalateRivalry) {
      escalateRivalry = false;
      reasoning.push("[Rivalry Agent] Anxiety override: cancelling escalation");
    }
    if (!deescalateRivalry && highHeyaPairs.length + highHeatPairs.length > 0) {
      deescalateRivalry = true;
      target = highHeyaPairs[0]
        ? { kind: "heya", heyaId: otherHeyaId(highHeyaPairs[0], heyaId) }
        : { kind: "pair", pairKey: highHeatPairs[0] };
      reasoning.push("[Rivalry Agent] Anxiety override: initiating de-escalation");
    }
  } else if ((currentMood === "furious" || currentMood === "obsessed") && !escalateRivalry && !deescalateRivalry) {
    const emotional = pickStrategicTarget();
    if (emotional) {
      escalateRivalry = true;
      target = emotional;
      escalateStrategy = "aggressive";
      reasoning.push("[Rivalry Agent] Emotional override: aggressive escalation");
    }
  }

  if (escalateRivalry || deescalateRivalry) {
    reasoning.push(
      `[Rivalry Agent] ${escalateRivalry ? "Escalating" : "De-escalating"} — target ${target?.kind ?? "none"}:${target?.kind === "heya" ? target.heyaId : target?.kind === "pair" ? target.pairKey : "none"}`
    );
  }

  const targetHeat =
    target?.kind === "heya"
      ? Object.values(scopedHeyaPairs).find(
          (p) =>
            (p.heyaAId === heyaId && p.heyaBId === target.heyaId) ||
            (p.heyaAId === target.heyaId && p.heyaBId === heyaId)
        )?.heat
      : target?.kind === "pair"
        ? scopedPairs[target.pairKey]?.heat
        : undefined;

  return {
    escalateRivalry,
    deescalateRivalry,
    escalatedViaGrudge,
    target,
    escalateStrategy,
    targetHeat,
  };
}

/**
 * C11.4 — influence registration appetite. The master considers pulling
 * strings when a heya-level rivalry is heated+ (heat ≥ 40): aggressive
 * masters want the bout, anxious/compassionate ones want it avoided.
 * boutsTotal is 2 for the strongly committed, 1 otherwise.
 */
function evaluateInfluenceAppetite(
  ctx: RivalryAgentContext,
  heyaPairsByHeat: HeyaPair[],
  reasoning: string[]
): RivalryAgentResult["influenceRegistration"] {
  const { oyakata, heyaId, currentMood } = ctx;
  const isRiskTaker = oyakata.traits.riskTolerance > 0.6;
  const isCompassionate = oyakata.traits.welfareSensitivity > 0.6;

  const heatedHeya = heyaPairsByHeat.find((p) => p.heat >= 40);
  if (!heatedHeya) return undefined;

  const rivalId = otherHeyaId(heatedHeya, heyaId);
  const wantsAvoid =
    currentMood === "anxious" ||
    (isCompassionate && !isRiskTaker) ||
    heatedHeya.heat >= 80;
  const stronglyCommitted = isRiskTaker || currentMood === "furious" || currentMood === "obsessed";
  const registration = {
    direction: (wantsAvoid ? "avoid" : "attract") as "attract" | "avoid",
    target: { kind: "heya" as const, heyaId: rivalId },
    boutsTotal: (stronglyCommitted ? 2 : 1) as 1 | 2,
  };
  reasoning.push(
    `[Rivalry Agent] Torikumi influence: ${registration.direction} ${rivalId} (${registration.boutsTotal} bout${registration.boutsTotal > 1 ? "s" : ""})`
  );
  return registration;
}

export function spawnRivalryAgent(ctx: RivalryAgentContext): RivalryAgentResult {
  const reasoning: string[] = [];
  const { scopedPairs, scopedHeyaPairs } = ctx;

  reasoning.push("[Rivalry Agent] Evaluating rivalry portfolio");
  reasoning.push(
    `[Rivalry Agent] Scoped portfolio: ${Object.keys(scopedPairs).length} rikishi pairs, ${Object.keys(scopedHeyaPairs).length} heya pairs`
  );

  // Bucket rikishi-level pairs by heat.
  const highHeatPairs: string[] = [];
  const mediumHeatPairs: string[] = [];
  for (const [key, pair] of Object.entries(scopedPairs)) {
    if (pair.heat >= 70) highHeatPairs.push(key);
    else if (pair.heat >= 40) mediumHeatPairs.push(key);
  }
  // Bucket heya-level pairs by heat.
  const heyaPairsByHeat = Object.values(scopedHeyaPairs).sort((a, b) =>
    b.heat !== a.heat ? b.heat - a.heat : a.id < b.id ? -1 : 1
  );
  const mediumHeyaPairs = heyaPairsByHeat.filter((p) => p.heat >= 40 && p.heat < 70);
  const highHeyaPairs = heyaPairsByHeat.filter((p) => p.heat >= 70);

  const course = decideEscalationCourse(
    ctx,
    { highHeatPairs, mediumHeatPairs, highHeyaPairs, mediumHeyaPairs, heyaPairsByHeat },
    reasoning
  );
  const influenceRegistration = evaluateInfluenceAppetite(ctx, heyaPairsByHeat, reasoning);

  // L6/C8 — incident-observation consumer: remembered rivalry incidents
  // (scrolled off the live event scan) weight the escalation salience. The
  // memory utility rides the result; the producer adds it exactly.
  const memoryIncidentUtility = incidentMemoryWeights(
    ctx.oyakata.memory?.observations,
    ctx.currentWeek ?? 0
  ).rivalryUtility;
  if (memoryIncidentUtility > 0) {
    reasoning.push(
      `[Rivalry Agent] Remembered incidents sustain the feud (+${memoryIncidentUtility} salience)`
    );
  }

  return {
    escalateRivalry: course.escalateRivalry,
    deescalateRivalry: course.deescalateRivalry,
    target: course.target,
    targetHeat: course.targetHeat,
    escalatedViaGrudge: course.escalatedViaGrudge,
    escalateStrategy: course.escalateStrategy,
    influenceRegistration,
    memoryIncidentUtility,
    reasoning,
  };
}
