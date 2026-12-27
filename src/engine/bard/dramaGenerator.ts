/**
 * dramaGenerator.ts
 * ==================
 * Generates "Drama Events" (Scandals, Grudges, Crises) based on world state.
 * Triggered during the daily tick.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { rngForWorld } from "@/engine/core/rng";
import {
  modelAssociationBridgeLoan,
  shouldOfferMergerSolicitation,
} from "@/engine/npc/cognition/rescueObligations";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { PREDATORY_LOAN_INTEREST, PREDATORY_LOAN_MONTHS } from "@/engine/npc/cognition/rescueObligations";
import { applyCrisisRescue } from "@/engine/npc/execution";
import { solicitMerger } from "@/engine/economy/mergers";
import { stableSort } from "@/engine/utils/sort";
import type { ActiveCrisis, CrisisType } from "@/engine/types/crises";
import { isGovernancePlayerRelevant } from "@/engine/npc/eventSurfacing";
import { getRikishi } from "@/engine/core/queries";
import { OVERSLEEP_CHANCE, OVERSLEEP_MOTIVATION_PENALTY } from "@/constants/engine/generation";
import { createLoanObject } from "@/engine/economy/loans";

/**
 * Main entry point for drama generation during a tick.
 * Returns StateImpact describing drama generation instead of mutating directly.
 */
export function processDramaTick(world: WorldState): StateImpact {
  const builder = createImpactBuilder("processDramaTick");
  const rng = rngForWorld(world, "narrative", `drama_${world.dayIndexGlobal ?? 0}`);

  // Basho-day-specific drama (oversleeping, etc.)
  const bashoDayImpact = checkBashoDayDrama(world);

  // Daily chance for drama
  if (rng.next() > 0.95) {
    const randomDramaImpact = generateRandomDrama(world);
    const triggeredImpact = checkTriggeredDrama(world);
    return mergeImpacts([builder.build(), bashoDayImpact, randomDramaImpact, triggeredImpact]);
  }

  // Specific triggers (e.g., high debt, low compliance)
  const triggeredImpact = checkTriggeredDrama(world);

  return mergeImpacts([builder.build(), bashoDayImpact, triggeredImpact]);
}

function generateRandomDrama(world: WorldState): StateImpact {
  const builder = createImpactBuilder("generateRandomDrama");
  const rng = rngForWorld(world, "narrative", `drama_random_${world.dayIndexGlobal ?? 0}`);
  const eventType = rng.int(0, 2);

  if (eventType === 0) {
    // Scandal
    const activeRikishi: Rikishi[] = [];
    for (const id of world.activeRikishiIds) {
      const r = getRikishi(world, id);
      if (r !== undefined) {
        activeRikishi.push(r);
      }
    }
    const rikishis = stableSort(activeRikishi, (x) => x.id);
    const target = rikishis[rng.int(0, rikishis.length - 1)];
    if (target) {
      const importance = isGovernancePlayerRelevant(target.heyaId, "minor");
      builder.logEvent(
        "GOVERNANCE_RULING",
        "discipline",
        {
          rikishiId: target.id,
          shikona: target.shikona,
          incident: "curfew_violation",
        },
        { heyaId: target.heyaId, importance }
      );
    }
  } else if (eventType === 1) {
    // Grudge formation
    const oyakatas = stableSort(world.oyakata.values(), (x) => x.id);
    if (oyakatas.length < 2) return builder.build();
    const a = oyakatas[rng.int(0, oyakatas.length - 1)];
    const b = oyakatas[rng.int(0, oyakatas.length - 1)];
    if (a.id !== b.id) {
      const currentGrudges = a.grudges || [];
      if (!currentGrudges.includes(b.heyaId)) {
        const newGrudges = [...currentGrudges, b.heyaId];
        builder.updateOyakata(a.id, { grudges: newGrudges });

        builder.logEvent(
          "RIVALRY_HEAT_SPIKE",
          "rivalry",
          {
            winnerRikishiId: a.id,
            loserRikishiId: b.id,
            winner: a.name,
            loser: b.name,
            shikona: a.name,
            rival: b.name,
            status: "formed",
            heat: 15,
          },
          { heyaId: a.heyaId }
        );
      }
    }
  }

  return builder.build();
}

export function checkTriggeredDrama(world: WorldState): StateImpact {
  const builder = createImpactBuilder("checkTriggeredDrama");
  const crisisImpacts: StateImpact[] = [];

  // Check for financial crisis
  let npcCrisisTriggered = false;
  for (const heya of stableSort(world.heyas.values(), (x) => x.id)) {
    if (heya.funds < 0 && !heya.riskIndicators?.financial) {
      builder.logEvent(
        "FINANCIAL_ALERT",
        "economy",
        {
          heyaname: heya.name,
          incident: "insolvency",
          money: heya.funds,
        },
        { heyaId: heya.id }
      );
      if (heya.id === world.playerHeyaId) {
        // Skip while a crisis is already open — otherwise the daily tick
        // re-fires CrisisModal and resets generatedAtWeek every day until the
        // weekly governance review flags riskIndicators.financial. The player
        // crisis lives on world.decisions.pendingCrisis, so that is the gate to check.
        if (!world.decisions.pendingCrisis && !heya.activeCrisis) {
          const crisisImpact = triggerCrisis(world, heya.id, "financial_insolvency");
          crisisImpacts.push(crisisImpact);
        }
      } else if (!heya.activeCrisis && !npcCrisisTriggered) {
        // NPC heyas get the same crisis object, resolved autonomously by the
        // weekly NPC AI phase via the CrisisAgent. Bounded: at most one NPC
        // crisis may trigger per tick; a heya with an open crisis is skipped.
        const crisisImpact = triggerCrisis(world, heya.id, "financial_insolvency");
        crisisImpacts.push(crisisImpact);
        npcCrisisTriggered = true;
      }
    }
  }

  return mergeImpacts([builder.build(), ...crisisImpacts]);
}

/**
 * Basho-day-specific drama events.
 * Checks for oversleeping incidents during active_basho.
 * Rolls RNG per active, non-injured, non-retired, non-kyujo rikishi.
 * If triggered, sets isKyujo = true (triggers fusensho via tryFusensho),
 * sets oversleptBasho flag, reduces motivation, logs GOVERNANCE_RULING event.
 */
export function checkBashoDayDrama(world: WorldState): StateImpact {
  const builder = createImpactBuilder("checkBashoDayDrama");

  if (world.cyclePhase !== "active_basho") return builder.build();
  const basho = world.competition.basho;
  if (!basho) return builder.build();

  const rng = rngForWorld(world, "narrative", `oversleeping_${world.dayIndexGlobal ?? 0}`);

  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r) continue;
    if (r.injured || r.isRetired || r.isKyujo) continue;

    if (rng.next() < OVERSLEEP_CHANCE) {
      const importance = isGovernancePlayerRelevant(r.heyaId, "minor");
      builder.updateRikishi(id, {
        isKyujo: true,
        kyujoReason: "personal",
        motivation: Math.max(0, r.motivation - OVERSLEEP_MOTIVATION_PENALTY),
        oversleptBasho: {
          bashoName: basho.bashoName,
          day: basho.day,
          year: basho.year,
        },
      });
      builder.logEvent(
        "GOVERNANCE_RULING",
        "discipline",
        {
          rikishiId: id,
          shikona: r.shikona,
          incident: "oversleeping",
          bashoName: basho.bashoName,
          day: basho.day,
          year: basho.year,
        },
        { heyaId: r.heyaId, importance }
      );
    }
  }

  return builder.build();
}

/**
 * Option effect resolvers for crises stored on `heya.activeCrisis`.
 * Stored crises are sanitized (no functions — they must survive
 * structuredClone and JSON saves), so resolution looks the effect up
 * here by option id. Keyed by crisis `type` then option id.
 */
const STORED_CRISIS_OPTION_EFFECTS: Record<
  string,
  Record<string, (world: WorldState, heyaId?: string) => StateImpact>
> = {
  financial_insolvency: {
    seek_pardon: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_seek_pardon");
      const h = targetHeyaId ? _world.heyas.get(targetHeyaId) : undefined;
      if (h && targetHeyaId) {
        b.updateHeya(targetHeyaId, {
          reputation: Math.max(0, (h.reputation ?? 50) - 15),
          politicalCapital: Math.max(0, (h.politicalCapital ?? 50) - 10),
        });
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "seek_pardon",
        prestigeCost: 15,
        resolutionSuccess: true,
        narrativeText:
          "The JSA grants a temporary reprieve, but the stable's reputation suffers greatly.",
      });
      return b.build();
    },
    bridge_loan: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_bridge_loan");
      const h = targetHeyaId ? _world.heyas.get(targetHeyaId) : undefined;
      if (h && targetHeyaId) {
        applyCrisisRescue(_world, b, h, "bailout_loan");
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "bridge_loan",
        resolutionSuccess: true,
        narrativeText: "The Association extends a repayable bridge loan — the stable's books are now governance-watched.",
      });
      return b.build();
    },
    faction_solidarity: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_faction_solidarity");
      const h = targetHeyaId ? _world.heyas.get(targetHeyaId) : undefined;
      if (h && targetHeyaId) {
        applyCrisisRescue(_world, b, h, "faction_appeal");
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "faction_solidarity",
        resolutionSuccess: true,
        narrativeText: "The ichimon answers — cash now, capital owed, and a favor to be called.",
      });
      return b.build();
    },
    supporter_drive: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_supporter_drive");
      const h = targetHeyaId ? _world.heyas.get(targetHeyaId) : undefined;
      if (h && targetHeyaId) {
        applyCrisisRescue(_world, b, h, "sponsor_drive");
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "supporter_drive",
        resolutionSuccess: true,
        narrativeText: "The koenkai digs deep — but the donors' patience visibly thins.",
      });
      return b.build();
    },
    merger_solicitation: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_merger_solicitation");
      if (targetHeyaId) {
        // Route through the canonical merger machinery — a real strategic
        // outcome, not a death spiral of repeated grants.
        b.merge(solicitMerger(_world, targetHeyaId));
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "merger_solicitation",
        resolutionSuccess: true,
        narrativeText: "The stable begins quiet talks about absorption — the era is ending.",
      });
      return b.build();
    },
    emergency_loan: (_world: WorldState, targetHeyaId?: string) => {
      const b = createImpactBuilder("crisis_emergency_loan");
      const h = targetHeyaId ? _world.heyas.get(targetHeyaId) : undefined;
      if (h && targetHeyaId) {
        // C12.4 — predatory terms exact: 30% interest, 12 months, private
        // creditor. The debt is real and recorded (V18-S7-2).
        const rng = rngForWorld(_world, "economy", `crisis_loan_${targetHeyaId}_${_world.week}`);
        const loan = createLoanObject(
          _world,
          targetHeyaId,
          {
            loanType: "benefactor",
            interestRate: PREDATORY_LOAN_INTEREST,
            providerName: "Loan Sharks",
            stringsAttached: ["loan_shark_terms", "private_creditor"],
            principal: 10_000_000,
            months: PREDATORY_LOAN_MONTHS,
          },
          rng
        );
        b.updateHeya(targetHeyaId, {
          funds: (h.funds ?? 0) + 10_000_000,
          activeLoans: [...(h.activeLoans ?? []), loan],
          scandalScore: (h.scandalScore ?? 0) + 10,
          reputation: Math.max(0, (h.reputation ?? 50) - 5),
        });
      }
      b.logEvent("GOVERNANCE_RULING", "narrative", {
        incident: "crisis_resolved",
        choice: "emergency_loan",
        resolutionSuccess: true,
        narrativeText: "You secure the funds, but the stable's future is heavily mortgaged.",
      });
      return b.build();
    },
  },
};

/**
 * Resolve the effect generator for an option of a crisis that was stored
 * in world state (functions are stripped before storing). Returns the
 * option's own generator when present (live registry objects), else the
 * stored-crisis lookup by type + option id.
 */
export function storedCrisisOptionEffect(
  crisis: ActiveCrisis,
  optionId: string
): ((world: WorldState, heyaId?: string) => StateImpact) | undefined {
  const own = crisis.options.find((o) => o.id === optionId)?.impactGenerator;
  if (own) return own;
  return crisis.type ? STORED_CRISIS_OPTION_EFFECTS[crisis.type]?.[optionId] : undefined;
}

export function triggerCrisis(world: WorldState, heyaId: string, type: CrisisType): StateImpact {
  const builder = createImpactBuilder("triggerCrisis");
  const rng = rngForWorld(world, "narrative", `crisis_${heyaId}_${world.week}`);

  let crisis: ActiveCrisis | undefined;

  if (type === "financial_insolvency") {
    // Options are stored sans `impactGenerator` — the crisis lands on
    // `heya.activeCrisis` inside world state and must survive
    // structuredClone (worker sync) + JSON persistence. Effects are
    // re-resolved via STORED_CRISIS_OPTION_EFFECTS by option id.
    crisis = {
      id: rng.uuid("CRISIS"),
      type: "financial_insolvency",
      title: "Imminent Bankruptcy",
      description:
        "The stable's funds are dangerously close to zero. Creditors are demanding immediate action before forcing liquidation.",
      severity: "critical",
      generatedAtWeek: world.week,
      options: [
        {
          id: "bridge_loan",
          label: "Association Bridge Loan",
          description:
            "Borrow from the Sumo Association at 8% over 24 months — repayable, JSA-creditor, and failure-to-pay feeds governance review.",
        },
        {
          id: "faction_solidarity",
          label: "Ichimon Solidarity",
          description:
            "Appeal to your ichimon for ¥10,000,000 — they will owe you nothing less than political capital and a future favor.",
        },
        {
          id: "supporter_drive",
          label: "Emergency Supporter Drive",
          description:
            "Squeeze the koenkai for stopgap funds — donor fatigue and member erosion follow; the well runs dry for months.",
        },
        {
          id: "emergency_loan",
          label: "Take Predatory Loan",
          description: "Borrow ¥10,000,000 from loan sharks at exorbitant interest rates.",
        },
      ],
    };

    // C12.6 — merger-solicitation: when the stable is past the point where
    // credit can save it, the honest exit is on the table. Exact predicate:
    // desperate runway AND total obligations strictly over 24 months of burn
    // AND no rescue path affordable (bridge loan unavailable under the
    // mutual-exclusion rule).
    const heya = world.heyas.get(heyaId);
    if (heya && crisis) {
      const weekly = calculateHeyaWeeklyFinances(heya, world);
      const monthlyBurn = Math.max(1, weekly.expenses * 4);
      const totalObligations = (heya.activeLoans ?? []).reduce((s, l) => s + l.remainingBalance, 0);
      const bridgeEligible = modelAssociationBridgeLoan(heya.funds ?? 0, heya).eligible;
      if (
        shouldOfferMergerSolicitation({
          runwayBand: heya.runwayBand ?? "comfortable",
          monthlyBurn,
          totalObligations,
          anyRescueAffordable: bridgeEligible,
        })
      ) {
        crisis.options.push({
          id: "merger_solicitation",
          label: "Solicit Merger",
          description:
            "Approach a stronger stable about absorption — the stable's debts and obligations have outrun any credible rescue.",
        });
      }
    }
  }

  if (crisis) {
    // Player crises surface on world.decisions.pendingCrisis — the only field the
    // CrisisModal gate (useCrisisDetection), the sim halt (shouldBlockTick),
    // and RESOLVE_CRISIS resolution all read. heya.activeCrisis is the
    // NPC-autonomous surface; a player crisis written there was invisible,
    // never halted the sim, and could not be resolved (V18-S7-2).
    if (heyaId === world.playerHeyaId) {
      builder.updateDecisions({ pendingCrisis: crisis });
    } else {
      builder.updateHeya(heyaId, { activeCrisis: crisis });
    }
    builder.logEvent(
      "GOVERNANCE_RULING",
      "narrative",
      {
        incident: "crisis_triggered",
        reason: crisis.type,
      },
      { heyaId, importance: "headline" }
    );
  }

  return builder.build();
}
