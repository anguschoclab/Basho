/**
 * GovernanceAgent.ts
 * ================
 * Worker agent for handling governance and political decisions.
 * Decides on scandal management, political favor usage, and political maneuvering.
 */

import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Heya } from "@/engine/types/heya";
import { incidentMemoryWeights } from "@/engine/npc/cognition/observationMemory";

export interface GovernanceAgentContext {
  heya: Heya;
  oyakata: Oyakata;
  world: WorldState;
  scandalScore: number;
  politicalCapital: number;
  governanceStatus: string;
}

export interface GovernanceAgentResult {
  shouldReduceScandal: boolean;
  scandalReductionMethod?: "cooperate" | "deny" | "ignore";
  shouldUsePoliticalFavor: boolean;
  favorType?: "matchmaking" | "payout_advance" | "governance_pardon";
  favorTarget?: string;
  shouldSabotageRival: boolean;
  rivalTarget?: string;
  /** L6/C8 — incident-observation memory weight (0..12): remembered
   *  governance/discipline incidents sustain scandal-response salience. */
  memoryIncidentUtility?: number;
  reasoning: string[];
}

/**
 * Governance Worker: Handles political maneuvering and scandal management
 * Evaluates political capital, scandal score, and personality to determine strategy
 */
export function spawnGovernanceAgent(ctx: GovernanceAgentContext): GovernanceAgentResult {
  const reasoning: string[] = [];
  const { heya, oyakata, world, scandalScore, politicalCapital, governanceStatus } = ctx;

  const isAmbitious = oyakata.traits.starBias > 0.6;
  const isRiskTaker = oyakata.traits.riskTolerance > 0.6;
  const isTraditionalist = oyakata.traits.identityRigidity > 0.7;
  const isDiplomat = oyakata.archetype === "strategist";
  const isMachiavellian = oyakata.archetype === "tyrant";

  let shouldReduceScandal = false;
  let scandalReductionMethod: "cooperate" | "deny" | "ignore" | undefined;
  let shouldUsePoliticalFavor = false;
  let favorType: "matchmaking" | "payout_advance" | "governance_pardon" | undefined;
  const favorTarget: string | undefined = undefined;
  let shouldSabotageRival = false;
  let rivalTarget: string | undefined;

  reasoning.push("[Governance Agent] Evaluating political situation");
  reasoning.push(
    `[Governance Agent] Scandal score: ${scandalScore}, Political capital: ${politicalCapital}, Status: ${governanceStatus}`
  );

  // Scandal reduction decision
  if (scandalScore >= 30) {
    shouldReduceScandal = true;

    if (governanceStatus === "sanctioned" || governanceStatus === "probation") {
      if (isTraditionalist || isDiplomat) {
        scandalReductionMethod = "cooperate";
        reasoning.push(
          "[Governance Agent] Traditionalist/diplomat chooses cooperation to reduce scandal"
        );
      } else if (isMachiavellian) {
        scandalReductionMethod = "deny";
        reasoning.push("[Governance Agent] Machiavellian chooses denial despite sanctions");
      } else {
        scandalReductionMethod = "cooperate";
        reasoning.push("[Governance Agent] Defaulting to cooperation under sanctions");
      }
    } else if (scandalScore >= 50) {
      if (isMachiavellian || isRiskTaker) {
        scandalReductionMethod = "deny";
        reasoning.push("[Governance Agent] Risk-taker chooses denial for high scandal");
      } else {
        scandalReductionMethod = "cooperate";
        reasoning.push("[Governance Agent] Prudent choice: cooperate to reduce scandal");
      }
    } else {
      if (isAmbitious && politicalCapital > 50) {
        scandalReductionMethod = "deny";
        reasoning.push("[Governance Agent] Ambitious with capital chooses denial");
      } else {
        scandalReductionMethod = "ignore";
        reasoning.push(
          "[Governance Agent] Moderate scandal: ignore and let natural decay handle it"
        );
      }
    }
  }

  // Political favor usage
  if (politicalCapital > 40 && isAmbitious) {
    shouldUsePoliticalFavor = true;

    if (governanceStatus === "probation" || governanceStatus === "sanctioned") {
      favorType = "governance_pardon";
      reasoning.push("[Governance Agent] Using governance pardon to address sanctions");
    } else if (heya.funds && heya.funds < 5000000) {
      favorType = "payout_advance";
      reasoning.push("[Governance Agent] Using payout advance for financial relief");
    } else {
      favorType = "matchmaking";
      reasoning.push("[Governance Agent] Using matchmaking favor for competitive advantage");
    }
  }

  // Rival sabotage
  if (isMachiavellian && politicalCapital > 60 && scandalScore < 20) {
    shouldSabotageRival = true;

    let bestRival: Heya | null = null;
    let maxReputation = heya.reputation || 0;

    for (const h of world.heyas.values()) {
      if (h.id !== heya.id) {
        const hRep = h.reputation || 0;
        if (hRep > maxReputation) {
          maxReputation = hRep;
          bestRival = h;
        }
      }
    }

    if (bestRival) {
      rivalTarget = bestRival.id;
      reasoning.push(`[Governance Agent] Targeting rival ${bestRival.name} for sabotage`);
    } else {
      shouldSabotageRival = false;
      reasoning.push("[Governance Agent] No suitable rival target found");
    }
  }

  reasoning.push("[Governance Agent] Final strategy determined");

  // L6/C8 — incident-observation consumer: remembered discipline/scandal
  // incidents keep the response salient after the live score decays.
  const memoryIncidentUtility = incidentMemoryWeights(
    oyakata.memory?.observations,
    world.week
  ).governanceUtility;

  return {
    memoryIncidentUtility,
    shouldReduceScandal,
    scandalReductionMethod,
    shouldUsePoliticalFavor,
    favorType,
    favorTarget,
    shouldSabotageRival,
    rivalTarget,
    reasoning,
  };
}
