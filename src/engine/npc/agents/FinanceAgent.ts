/**
 * FinanceAgent.ts
 * ==============
 * Worker agent for handling financial decisions.
 * Decides on investments, myoseki purchases, and financial risk management.
 */

import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { MyosekiStock } from "@/engine/types/myoseki";
import { stableSort } from "@/engine/utils/sort";
import { L1_INTERIM_RESERVE_TARGET_MONTHS } from "@/engine/npc/cognition/stateAssessment";
import { formatYen } from "@/lib/engineUtils";

export interface FinanceAgentContext {
  oyakata: Oyakata;
  world: WorldState;
  runwayBand: string;
  funds: number;
  monthlyBurn: number;
  /** Own-stable entity — loan books read here for the prepayment channel. */
  heya?: import("@/engine/types/heya").Heya;
}

export interface FinanceAgentResult {
  shouldBuyMyoseki: boolean;
  myosekiId?: string;
  shouldInvestInFacilities: boolean;
  facilityType?: string;
  shouldBuildReserves: boolean;
  reserveTarget: number;
  /** L3 — loan prepayment: the canonical prepayLoan machinery is player-
   *  reachable; NPCs evaluate it here. Target is the highest-interest active
   *  loan, only when paying it off leaves the reserve floor intact. */
  prepayLoanId?: string;
  /** WS5 — desperate stables proactively seek rescue rather than waiting for
   *  the basho-end governance review. */
  shouldSeekRescue: boolean;
  rescueMenu?: "sponsor_drive" | "bailout_loan" | "faction_appeal";
  reasoning: string[];
  riskLevel: "conservative" | "moderate" | "aggressive";
}

/** Myoseki purchase evaluation — prestige-tier, clan-caucus, and cheapness
 *  scoring over affordable available stock. Extracted module-level for the
 *  function-length budget; behavior identical to the legacy inline block.
 *  NB: the retired monthly stack's "style alignment" heuristic is deliberately
 *  NOT ported — generateMyosekiMarket never populates bonusType, so no real
 *  stock ever carried one and the term was vacuous in production. */
function evaluateMyosekiPurchase(
  world: FinanceAgentContext["world"],
  oyakata: FinanceAgentContext["oyakata"],
  funds: number,
  runwayMonths: number,
  riskLevel: "conservative" | "moderate" | "aggressive",
  isRiskTaker: boolean,
  isAmbitious: boolean,
  reasoning: string[]
): { shouldBuy: boolean; prioritized: MyosekiStock[] } {
  if (!world.economy.myosekiMarket || riskLevel === "conservative") {
    reasoning.push("[Finance Agent] Conservative stance or no market available - skipping myoseki");
    return { shouldBuy: false, prioritized: [] };
  }
  const minRunwayMonths = isRiskTaker ? 6 : 12;
  if (runwayMonths <= minRunwayMonths || !isAmbitious) {
    reasoning.push("[Finance Agent] Insufficient runway or ambition for myoseki purchase");
    return { shouldBuy: false, prioritized: [] };
  }
  const stocks = stableSort(Object.values(world.economy.myosekiMarket.stocks), (x) => x.id);

  // Filter and prioritize stocks
  const affordableStocks = stocks.filter(
    (s) => s.status === "available" && s.askingPrice && s.askingPrice < funds * 0.5
  );

  // Clan-quota elections: a share tagged to the buyer's own ichimon
  // grows that clan's electorate AND counts toward the stable's own
  // slate score — the only stock that helps both races. Value it more
  // in the run-up to the biennial vote (elections resolve even years).
  const myClan = world.heyas.get(oyakata.heyaId)?.ichimon;
  const electionCycleBonus = world.year % 2 === 1 ? 10 : 20;
  const prioritized = affordableStocks.sort((a, b) => {
    let scoreA = 0;
    let scoreB = 0;
    // Prefer elite stocks for ambitious oyakata
    if (a.prestigeTier === "elite") scoreA += 30;
    if (b.prestigeTier === "elite") scoreB += 30;
    if (a.prestigeTier === "respected") scoreA += 15;
    if (b.prestigeTier === "respected") scoreB += 15;
    // Same-clan tags feed the caucus vote that seats the board.
    if (a.ichimon && a.ichimon === myClan) scoreA += electionCycleBonus;
    if (b.ichimon && b.ichimon === myClan) scoreB += electionCycleBonus;
    // Prefer cheaper options for moderate
    scoreA += (funds - (a.askingPrice || 0)) / 1000000;
    scoreB += (funds - (b.askingPrice || 0)) / 1000000;
    return scoreB - scoreA;
  });

  if (prioritized.length > 0) {
    const selected = prioritized[0];
    reasoning.push(
      `[Finance Agent] Targeting myoseki: ${selected.id} (${formatYen(selected.askingPrice || 0)})`
    );
    return { shouldBuy: true, prioritized };
  }
  reasoning.push("[Finance Agent] No affordable myoseki available");
  return { shouldBuy: false, prioritized };
}

/**
 * Finance Worker: Handles financial investment decisions
 * Evaluates runway, ambition, and risk appetite to determine financial strategy
 */
export function spawnFinanceAgent(ctx: FinanceAgentContext): FinanceAgentResult {
  const reasoning: string[] = [];
  const { oyakata, world, runwayBand, funds, monthlyBurn } = ctx;

  const isAmbitious = oyakata.traits.starBias > 0.6;
  const isRiskTaker = oyakata.traits.riskTolerance > 0.6;
  const isTraditionalist = oyakata.traits.identityRigidity > 0.7;
  const isScientist = oyakata.archetype === "scientist";

  let riskLevel: "conservative" | "moderate" | "aggressive";
  let shouldInvestInFacilities = false;
  let shouldBuildReserves = false;
  let facilityType: string | undefined;
  let reserveTarget: number;

  // Determine risk level based on personality and runway
  if (runwayBand === "desperate" || runwayBand === "critical") {
    riskLevel = "conservative";
    reasoning.push("[Finance Agent] Critical runway forces conservative stance");
  } else if (isRiskTaker && isAmbitious && runwayBand === "comfortable") {
    riskLevel = "aggressive";
    reasoning.push("[Finance Agent] High risk appetite with comfortable runway enables aggression");
  } else if (isTraditionalist) {
    riskLevel = "conservative";
    reasoning.push("[Finance Agent] Traditionalist approach selected");
  } else {
    riskLevel = "moderate";
    reasoning.push("[Finance Agent] Balanced financial approach");
  }

  // Calculate runway in months
  const runwayMonths = monthlyBurn > 0 ? funds / monthlyBurn : 999;

  // Myoseki purchase decision
  const myosekiEval = evaluateMyosekiPurchase(
    world,
    oyakata,
    funds,
    runwayMonths,
    riskLevel,
    isRiskTaker,
    isAmbitious,
    reasoning
  );
  const { shouldBuy: shouldBuyMyoseki, prioritized } = myosekiEval;

  // Facility investment decision
  if (runwayMonths > 12 && (isScientist || isAmbitious)) {
    shouldInvestInFacilities = true;
    if (isScientist) {
      facilityType = "recovery";
      reasoning.push("[Finance Agent] Scientist archetype prioritizes recovery facilities");
    } else if (isTraditionalist) {
      facilityType = "training";
      reasoning.push("[Finance Agent] Traditionalist prioritizes training facilities");
    } else {
      facilityType = "nutrition";
      reasoning.push("[Finance Agent] Defaulting to nutrition facilities");
    }
  }

  // Reserve building decision
  if (runwayMonths < 6 || riskLevel === "conservative") {
    shouldBuildReserves = true;
    reserveTarget = monthlyBurn * 6; // 6 months runway target
    reasoning.push(
      `[Finance Agent] Building reserves to ${reserveTarget.toLocaleString("en-US")} for safety`
    );
  } else {
    reserveTarget = monthlyBurn * 3; // 3 months runway target
    reasoning.push(
      `[Finance Agent] Maintaining ${reserveTarget.toLocaleString("en-US")} reserve target`
    );
  }

  // L3 — loan prepayment: positive-interest debt is a recurring drag the
  // canonical player path can clear early; NPCs evaluate it with the same
  // arithmetic. Prepay only when the payoff leaves the reserve floor intact
  // and runway is at least comfortable — never a distressed liquidation.
  let prepayLoanId: string | undefined;
  const interestLoans = (ctx.heya?.activeLoans ?? []).filter((l) => l.interestRate > 0);
  if (
    interestLoans.length > 0 &&
    (runwayBand === "comfortable" || runwayBand === "secure")
  ) {
    const target = [...interestLoans].sort(
      (a, b) => b.interestRate - a.interestRate || (a.id < b.id ? -1 : 1)
    )[0];
    // Same reserve floor the rest of the system derives from — the L1 interim
    // target constant, not a local magic number.
    const reserveFloor = monthlyBurn * L1_INTERIM_RESERVE_TARGET_MONTHS;
    if (funds - target.remainingBalance >= reserveFloor) {
      prepayLoanId = target.id;
      reasoning.push(
        `[Finance Agent] Prepaying ${target.providerName} loan — interest drag cleared while reserve holds`
      );
    }
  }

  // WS5 — crisis rescue menu (canon §14.8): a desperate stable chooses how to
  // beg — persona determines the path. Deterministic, no rng.
  let shouldSeekRescue = false;
  let rescueMenu: FinanceAgentResult["rescueMenu"];
  if (runwayBand === "desperate" || runwayBand === "critical") {
    shouldSeekRescue = true;
    if (isAmbitious) {
      rescueMenu = "sponsor_drive";
      reasoning.push("[Finance Agent] Rescue: ambitious oyakata drives sponsor recruitment");
    } else if (isTraditionalist) {
      rescueMenu = "faction_appeal";
      reasoning.push("[Finance Agent] Rescue: traditionalist appeals to ichimon benefactors");
    } else {
      rescueMenu = "bailout_loan";
      reasoning.push("[Finance Agent] Rescue: requesting a bailout loan");
    }
  }

  reasoning.push(`[Finance Agent] Final strategy: ${riskLevel} risk level`);
  reasoning.push(`[Finance Agent] Current runway: ${runwayMonths.toFixed(1)} months`);

  return {
    shouldBuyMyoseki,
    myosekiId: shouldBuyMyoseki ? prioritized?.[0]?.id : undefined,
    shouldInvestInFacilities,
    facilityType,
    shouldBuildReserves,
    reserveTarget,
    prepayLoanId,
    shouldSeekRescue,
    rescueMenu,
    reasoning,
    riskLevel,
  };
}
