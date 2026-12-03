/**
 * RecruitmentAgent.ts
 * ===================
 * Worker agent for handling recruitment strategy and bidding decisions.
 * Decides on max bid calculations and target candidate selection.
 */

import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import { getHeya } from "@/engine/core/queries";
import { formatYen } from "@/lib/engineUtils";
import { perceivedTalentSeed } from "@/engine/recruitment/perceivedTalent";

export interface RecruitmentAgentContext {
  oyakata: Oyakata;
  world: WorldState;
  vacancyCount: number;
  runwayBand: string;
  funds: number;
  rosterSize: number;
  candidateId: string;
  rivalHeyaId?: string;
}

export interface RecruitmentAgentResult {
  maxBid: number;
  shouldBid: boolean;
  bidStrategy: "aggressive" | "moderate" | "conservative";
  reasoning: string[];
  confidence: number;
}

/**
 * Recruitment Worker: Handles recruitment strategy and bidding
 * Evaluates vacancy urgency, candidate quality, and financial situation to determine bid strategy
 */
export function spawnRecruitmentAgent(ctx: RecruitmentAgentContext): RecruitmentAgentResult {
  const reasoning: string[] = [];
  const { oyakata, world, vacancyCount, runwayBand, funds, candidateId, rivalHeyaId } = ctx;

  const isAmbitious = oyakata.traits.ambition > 60;
  const isRiskTaker = oyakata.traits.risk > 60;
  const isTraditionalist = oyakata.traits.tradition > 70;

  const candidate = world.recruitment.talentPool?.candidates[candidateId];
  if (!candidate) {
    return {
      maxBid: 0,
      shouldBid: false,
      bidStrategy: "conservative",
      reasoning: ["[Recruitment Agent] Candidate not found in talent pool"],
      confidence: 0,
    };
  }

  // Fog channel: the stable acts on its scouted estimate, not the true seed.
  const talent = perceivedTalentSeed(world, oyakata.heyaId, candidate);
  const isElite = talent >= 85;
  const isHigh = talent >= 70;

  let maxBid: number;
  let bidStrategy: "aggressive" | "moderate" | "conservative";
  let confidence: number;

  reasoning.push(`[Recruitment Agent] Evaluating candidate with talent ${talent}`);
  reasoning.push(
    `[Recruitment Agent] Vacancies: ${vacancyCount}, Funds: ${formatYen(funds)}, Runway: ${runwayBand}`
  );

  // Base bid calculation based on talent
  const baseBid = isElite ? 5000000 : isHigh ? 3000000 : 1500000;

  // Adjust for financial situation
  if (runwayBand === "desperate" || runwayBand === "critical") {
    bidStrategy = "conservative";
    maxBid = baseBid * 0.5;
    reasoning.push("[Recruitment Agent] Financial distress reduces bid capacity");
    confidence = 30;
  } else if (runwayBand === "cautious") {
    bidStrategy = "moderate";
    maxBid = baseBid * 0.75;
    reasoning.push("[Recruitment Agent] Cautious financial stance");
    confidence = 50;
  } else {
    // Comfortable runway
    if (isAmbitious && isElite) {
      bidStrategy = "aggressive";
      maxBid = baseBid * 1.5;
      reasoning.push("[Recruitment Agent] Ambitious oyakata aggressively pursues elite talent");
      confidence = 80;
    } else if (isRiskTaker && isHigh) {
      bidStrategy = "aggressive";
      maxBid = baseBid * 1.3;
      reasoning.push("[Recruitment Agent] Risk-taker aggressively pursues high talent");
      confidence = 70;
    } else if (isTraditionalist) {
      bidStrategy = "moderate";
      maxBid = baseBid * 0.9;
      reasoning.push("[Recruitment Agent] Traditionalist takes measured approach");
      confidence = 60;
    } else {
      bidStrategy = "moderate";
      maxBid = baseBid;
      reasoning.push("[Recruitment Agent] Standard bid approach");
      confidence = 55;
    }
  }

  // Cap bid based on funds
  const maxAffordable = funds * 0.3; // Max 30% of funds for recruitment
  maxBid = Math.min(maxBid, maxAffordable);

  // Rival competition adjustment
  if (rivalHeyaId) {
    const rivalHeya = getHeya(world, rivalHeyaId);
    const rivalReputation = rivalHeya?.reputation ?? 50;
    const playerHeya = getHeya(world, oyakata.heyaId);
    const playerReputation = playerHeya?.reputation ?? 50;

    if (rivalReputation > playerReputation) {
      maxBid *= 1.2; // Bid higher to outcompete
      reasoning.push("[Recruitment Agent] Increasing bid to compete with higher-reputation rival");
      confidence -= 10;
    }
  }

  // Urgency adjustment
  if (vacancyCount >= 3) {
    maxBid *= 1.15;
    reasoning.push("[Recruitment Agent] High vacancy count increases urgency");
    confidence += 10;
  }

  // Final decision
  const shouldBid = maxBid > 500000 && funds > maxBid * 2;

  if (!shouldBid) {
    reasoning.push("[Recruitment Agent] Insufficient funds or bid too low - not bidding");
  } else {
    reasoning.push(`[Recruitment Agent] Final bid: ${formatYen(maxBid)}`);
  }

  return {
    maxBid,
    shouldBid,
    bidStrategy,
    reasoning,
    confidence,
  };
}
