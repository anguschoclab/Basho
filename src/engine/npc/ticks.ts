import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { Id } from "@/engine/types/common";
import { getAvailableStables } from "@/engine/core/selectors";
import { stableSort } from "@/engine/utils/sort";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getManagerPersona } from "@/engine/npc/personas/NPCPersonaService";
import { evaluateFinanceStrategy } from "@/engine/npc/strategy/NPCFinanceCalculator";
import { getRecruitmentStrategy } from "@/engine/npc/strategy/npcRecruitmentStrategy";
import { getRetirementStrategy } from "@/engine/npc/strategy/npcRetirementStrategy";
import { getSponsorStrategy } from "@/engine/npc/strategy/npcSponsorStrategy";
import { evaluateGovernanceStrategy } from "@/engine/npc/strategy/NPCGovernanceCalculator";
import * as talentpool from "@/engine/generation/TalentPoolService";
import { getRikishi, getHeyaRoster } from "@/engine/core/queries";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { WEIGHT_JOURNEY_STALL_THRESHOLD } from "@/engine/training/WeightJourney";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";

/** Skeleton-crew floor for the insolvency exodus — matches the intake-rescue
 * floor in evaluateVacancies so a stable can always shrink to viability. */
const EXODUS_ROSTER_FLOOR = 6;

/**
 * Monthly NPC tick — runs once per in-game month for every non-player stable.
 * Handles weight-journey stall detection (low funds), vacancy-driven recruitment,
 * and related monthly NPC maintenance. Returns a `StateImpact` for the caller
 * to apply; does not mutate `world` in place.
 */
export function tickMonthlyNPC(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickMonthlyNPC");
  const playerHeyaId = world.playerHeyaId;
  const vacanciesByHeyaId: Record<Id, number> = {};
  let hasVacancies = false;

  const candidateHeyas = getAvailableStables(world).filter(
    (h) => h.id !== playerHeyaId && h.oyakataId && world.oyakata.has(h.oyakataId)
  );

  const sortedHeyas = stableSort(candidateHeyas, (h) => h.id);

  for (const heya of sortedHeyas) {
    const oyakata = world.oyakata.get(heya.oyakataId ?? "");
    if (!oyakata) continue;

    // Check for stalled weight journeys due to low funds
    if (heya.funds < WEIGHT_JOURNEY_STALL_THRESHOLD) {
      for (const rikishiId of heya.rikishiIds ?? []) {
        const r = getRikishi(world, rikishiId);
        if (r?.weightJourney?.stalled === true) {
          builder.logEvent(
            "FINANCIAL_ALERT",
            "economy",
            {
              decision: "weight_journey_funding_awareness",
              heyaId: heya.id,
              rikishiId,
              funds: heya.funds,
            },
            { heyaId: heya.id, importance: "notable" }
          );
          break;
        }
      }
    }

    builder.merge(evaluateFinanceStrategy({ world, heya, oyakata }));

    // Insolvency exodus at the JSA-critical tier (LOAN_ISSUANCE_THRESHOLD):
    // a stable that deep in the red can't feed unsalaried deshi — real
    // stables shed mouths until the burn stops. One retires per monthly
    // tick; the skeleton floor keeps enough men to field a training room.
    // Sekitori are JSA-paid and never leave this way.
    if (heya.funds < LOAN_ISSUANCE_THRESHOLD) {
      const roster = getHeyaRoster(world, heya.id);
      const unsalaried = roster.filter((r) => !isSekitoriDivision(r.division));
      if (roster.length > EXODUS_ROSTER_FLOOR && unsalaried.length > 0) {
        const oldest = unsalaried.reduce((a, b) =>
          (a.age ?? world.year - a.birthYear) >= (b.age ?? world.year - b.birthYear) ? a : b
        );
        builder.retireRikishi(oldest.id, world.year, "Financial Hardship");
      }
    }

    const sponsorStrat = getSponsorStrategy(oyakata.archetype);
    builder.merge(sponsorStrat.evaluateSponsorRecruitment(world, heya, oyakata));

    const retirementStrat = getRetirementStrategy(oyakata.archetype);
    builder.merge(retirementStrat.evaluateRetirements(world, heya, oyakata));

    const recruitmentStrat = getRecruitmentStrategy(oyakata.archetype);
    const { impact: recruitmentImpact, count: vacancies } = recruitmentStrat.evaluateVacancies(
      world,
      heya,
      oyakata
    );
    builder.merge(recruitmentImpact);

    builder.merge(evaluateGovernanceStrategy({ world, heya, oyakata }));

    if (vacancies > 0) {
      vacanciesByHeyaId[heya.id] = vacancies;
      hasVacancies = true;
    }
  }

  if (hasVacancies) {
    builder.merge(talentpool.fillVacanciesForNPCWithBidding(world, vacanciesByHeyaId));
  }

  return builder.build();
}

/**
 * Yearly NPC tick — runs at the year boundary for every non-player stable.
 * Currently surfaces high-ambition/weak-roster rebuild signals as narrative
 * events; returns a `StateImpact` for the caller to apply.
 */
export function tickYear(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickYear");

  for (const heya of getAvailableStables(world)) {
    if (heya.id === world.playerHeyaId) continue;
    const persona = getManagerPersona(world, heya.id);

    if (persona.traits.ambition > 70 && persona.perception.rosterStrengthBand === "weak") {
      builder.logEvent(
        "NPC_MANAGER_DECISION",
        "narrative",
        {
          year: world.year ?? DEFAULT_START_YEAR,
          strategy: "rebuild",
          ambition: persona.traits.ambition,
        },
        { heyaId: heya.id, importance: "minor" }
      );
    }
  }

  return builder.build();
}
