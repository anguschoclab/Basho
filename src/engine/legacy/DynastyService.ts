/**
 * DynastyService.ts
 * =================
 * Orchestrates multi-generational stable succession.
 * (Phase 5: The Legacy Engine)
 *
 * Design decisions applied:
 * - Successor can be designated at any time (no age lock)
 * - Succession is forced when Oyakata age >= 70
 * - "Dynasty" legacyTier grants +5% training multiplier
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { StateImpact } from "@/engine/core/StateImpact";
import { endIronmanCareer, expireSanyoAdvisors } from "@/engine/legacy/successionAging";
import { isSummary, findEligibleSuccessors } from "@/engine/legacy/successionEligibility";
import {
  triggerSuccession,
  triggerSuccessionWithGeneric,
  closeIfHeirlessAndDying,
} from "@/engine/legacy/successionExecution";
import { getRikishi } from "@/engine/core/queries";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";
import { OYAKATA_MANDATORY_RETIREMENT_AGE } from "@/constants/engine/succession";

import {
  SUCCESSION_INSOLVENCY_EVENTS,
  SUCCESSION_MAJOR_SCANDALS,
  SUCCESSION_UNDERPERFORMANCE_BASHO,
} from "@/constants/engine/succession";

/** WS5 — canon §16.1 non-age triggers apply to every heya, including the
 * player's: repeated insolvency, major scandals, or chronic
 * underperformance force a board-mandated succession. The player keeps
 * playing as the successor (dynasty frame); warnings surface via
 * projectManagerCareer's successionRisk fractions.
 * Returns true when the caller should move on to the next heya. */
function checkBoardMandatedSuccession(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  builder: ImpactBuilder,
  successionBase: () => WorldState
): boolean {
  const tenure = oyakata.tenure;
  // Insolvency only forces the master out while the stable is still
  // drowning — a heya that took bailouts then recovered (sekitori income,
  // koenkai growth) has already answered the board's confidence question.
  const stillInsolvent = (heya.funds ?? 0) < LOAN_ISSUANCE_THRESHOLD;
  const insolvencyDriven =
    (tenure?.insolvencyEvents ?? 0) >= SUCCESSION_INSOLVENCY_EVENTS && stillInsolvent;
  const reason = insolvencyDriven
    ? "repeated insolvency — the board lost confidence"
    : (tenure?.majorScandals ?? 0) >= SUCCESSION_MAJOR_SCANDALS
      ? "accumulated major scandals"
      : (heya.consecutiveUnderperformanceBasho ?? 0) >= SUCCESSION_UNDERPERFORMANCE_BASHO
        ? "chronic underperformance"
        : undefined;

  if (!reason) return false;
  if (endIronmanCareer(world, builder, heya, oyakata, reason)) return true;
  const base = successionBase();
  const eligible = findEligibleSuccessors(base, heya.id);
  builder.logEvent(
    "GOVERNANCE_RULING",
    "discipline",
    {
      incident: "forced_succession",
      status: "warning",
      reason: `${oyakata.name} is forced to step down: ${reason}.`,
      heyaId: heya.id,
    },
    { heyaId: heya.id, importance: "major" }
  );
  // Same viability filter as the age path: a summary-only successor
  // makes triggerSuccession a silent no-op — pick the first FULL
  // candidate, else fall through to the generic trustee.
  const viable = eligible.find((sid) => {
    const entry = getRikishi(base, sid) ?? base.historicalRikishi?.get(sid);
    return entry && !isSummary(entry);
  });
  let transferred = false;
  if (viable) {
    builder.merge(triggerSuccession(base, heya.id, viable));
    transferred = true;
  } else if (!closeIfHeirlessAndDying(base, heya, builder)) {
    const dummyId = `oyakata_trustee_${heya.id}_${world.year}`;
    builder.merge(triggerSuccessionWithGeneric(base, heya.id, dummyId));
    transferred = true;
  }
  // A stable handed over for insolvency gets its terminal debt settled
  // as a condition of the transfer — the incoming regime's backers
  // (or JSA receivership for a trustee) absorb the write-down. Without
  // it `stillInsolvent` stays true, the new master re-ticks the same
  // trigger, and the stable churns successions while its roster drains
  // to the fold line (10-yr probe: 13 succession_no_heir closures).
  if (transferred && insolvencyDriven) {
    builder.updateHeya(heya.id, { funds: LOAN_ISSUANCE_THRESHOLD });
  }
  return false;
}

function tickSuccessionCheck(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickSuccessionCheck");

  // Succession producers snapshot absolute world fields (myosekiMarket,
  // records, bloodlineRegistry) from the world they receive. Resolve the
  // batch accumulated so far so each succession sees the earlier ones —
  // under last-wins merge the next reseat would otherwise drop every elder
  // stock transfer but its own (S1-5). It also keeps findEligibleSuccessors
  // honest: a rikishi promoted earlier in this same check is already retired
  // in the resolved base and cannot be picked for a second stable.
  const successionBase = (): WorldState => resolveImpacts(world, [builder.build()]);

  for (const [_heyaId, heya] of world.heyas) {
    const oyakata = world.oyakata?.get(heya.oyakataId || "");
    if (!oyakata) continue;

    // Sandbox mode: the player heya is exempt from all succession paths
    // (age cliff, readiness transitions, and board-mandated triggers).
    if (heya.id === world.playerHeyaId && world.settings?.careerMode === "sandbox") continue;

    const age = oyakata.age;

    // 1. Soft Readiness (60-65)
    // Readiness reaches 100 at age 65 (JSA Rules)
    const readinessValue = Math.max(0, Math.min(100, (age - 55) * 10));
    const readiness: "stable" | "transitioning" | "mandatory" =
      age >= OYAKATA_MANDATORY_RETIREMENT_AGE
        ? "mandatory"
        : age >= 60
          ? "transitioning"
          : "stable";

    if (oyakata.successionReadiness !== readiness) {
      builder.updateOyakata(oyakata.id, { successionReadiness: readiness });
      builder.logEvent(
        "GOVERNANCE_RULING",
        "discipline",
        {
          incident: "succession_readiness_update",
          status: age >= 62 ? "warning" : "info",
          reason: `${oyakata.name} is ${age} years old. Mandatory retirement at 65 (JSA).`,
          score: readinessValue,
        },
        { heyaId: heya.id }
      );
    }

    // Jun-toshiyori expiry: a temporary elder who never acquired stock must
    // step down when the appointment lapses (JSA grace period exhausted).
    const junExpired =
      oyakata.elderStatus === "jun_toshiyori" &&
      world.year >= (oyakata.elderExpiryYear ?? Number.POSITIVE_INFINITY);

    // Forced succession at 65, or at jun-toshiyori expiry
    if ((age >= OYAKATA_MANDATORY_RETIREMENT_AGE || junExpired) && !oyakata.retirementYear) {
      if (
        endIronmanCareer(
          world,
          builder,
          heya,
          oyakata,
          junExpired ? "jun-toshiyori appointment expired" : "mandatory retirement at 65 (JSA)"
        )
      ) {
        continue;
      }
      const base = successionBase();
      const eligible = findEligibleSuccessors(base, heya.id);
      // triggerSuccession no-ops on summarized successors — pick the first
      // FULL candidate, else fall through to the generic trustee path
      // (V16-B33: previously the oyakata survived past 65 forever).
      const viable = eligible.find((sid) => {
        const entry = getRikishi(base, sid) ?? base.historicalRikishi?.get(sid);
        return entry && !isSummary(entry);
      });
      if (viable) {
        builder.merge(triggerSuccession(base, heya.id, viable));
      } else if (closeIfHeirlessAndDying(base, heya, builder)) {
        // Stable folded — roster dispersed by the merger.
      } else {
        // Fallback: Generate a generic oyakata if no rikishi is eligible
        const dummyId = `oyakata_trustee_${heya.id}_${world.year}`;
        builder.merge(triggerSuccessionWithGeneric(base, heya.id, dummyId));
      }
      continue;
    }

    if (!oyakata.retirementYear) {
      if (checkBoardMandatedSuccession(world, heya, oyakata, builder, successionBase)) {
        continue;
      }
    }
  }

  expireSanyoAdvisors(world, builder);

  return builder.build();
}

/**
 * Namespace preserving the public DynastyService.* surface.
 */
export const DynastyService = {
  tickSuccessionCheck,
  triggerSuccession,
  triggerSuccessionWithGeneric,
};
