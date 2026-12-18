/**
 * Inter-heya heir loans (JSA reality): when a viable stable approaches the
 * mandatory-retirement cliff with no qualifying successor, a seasoned
 * sekitori from a sister stable transfers in to inherit the chair — the
 * real-world pattern of stables borrowing elders rather than folding or
 * taking a caretaker.
 *
 * Runs as its own pipeline phase immediately BEFORE phase06_yearly_boundary:
 * the phase's impact resolves into currentWorld before DynastyService's
 * check executes, so the transferred heir reads as a roster member (and
 * alumnus) to findEligibleSuccessors — a natural heir, not a trustee.
 *
 * Mirrors DynastyService.findEligibleSuccessors / closeIfHeirlessAndDying —
 * that module is user-owned, so the predicates are replicated here rather
 * than imported.
 */
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Rank } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import { getHeyaRoster, getRikishi } from "@/engine/core/queries";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import { isSekitoriDivision, isYokozunaOrOzekiRank } from "@/constants/engine/rankDisplay";
import {
  INHERIT_MAKUUCHI_BASHO,
  INHERIT_SEKITORI_BASHO,
  LOAN_ISSUANCE_THRESHOLD,
} from "@/constants/engine/economic";
import {
  SUCCESSION_CLOSURE_MAX_ROSTER,
  SUCCESSION_CLOSURE_SANCTION_WEEKS,
  SUCCESSION_INSOLVENCY_EVENTS,
  SUCCESSION_MAJOR_SCANDALS,
  SUCCESSION_UNDERPERFORMANCE_BASHO,
  OYAKATA_MANDATORY_RETIREMENT_AGE,
} from "@/constants/engine/succession";

/** A borrowed heir is an established veteran — the inherit bar already
 * demands ~2 years at sekitori, so a 26+ donor is a plausible early chair.
 * Real JSA heirs land in the mid-30s — the donor sort prefers that band. */
const HEIR_LOAN_MIN_AGE = 26;
const HEIR_LOAN_PRIME_AGE = 36;
/** Nor one at the retirement cliff himself — a loaned heir must give the
 * stable years of runway before the succession gate re-fires. */
const HEIR_LOAN_MAX_AGE = 58;
/** Window where a loan lands in time: the boundary at which the master's
 * post-increment age reaches 65 fires this very tick. */
const HEIR_LOAN_TRIGGER_AGE = 64;

function isSummary(entry: unknown): entry is RetiredRikishiSummary {
  return (
    !!entry && typeof entry === "object" && (entry as { isSummary?: unknown }).isSummary === true
  );
}

/** Diagnostic counters for the heir-loan funnel — same pattern as
 * INTAKE_DIAG in TalentPoolNPCRecruitment. Keys:
 *   `trigger`           heyas hitting the age cliff / jun expiry this pass
 *   `hqh_*`             which hasQualifiedHeir clause satisfied the gate
 *   `blocked_not_viable`  heirless but roster below the viability floor
 *   `donor_skip_*`      per-filter donor rejections
 *   `donor_found`       receiver passed all gates and a donor matched
 *   `loan_executed`     transfer actually written
 */
export const HEIRLOAN_DIAG: Record<string, number> = {};
function diag(key: string, n = 1): void {
  HEIRLOAN_DIAG[key] = (HEIRLOAN_DIAG[key] ?? 0) + n;
}

function computeHighestRank(rikishi: Rikishi | RetiredRikishiSummary): Rank {
  if (isSummary(rikishi)) return rikishi.peakRank;
  let best: Rank = rikishi.rank;
  let bestTier = RANK_HIERARCHY[best]?.tier ?? 99;
  for (const snap of rikishi.careerHistory ?? []) {
    const tier = RANK_HIERARCHY[snap.rank as Rank]?.tier ?? 99;
    if (tier < bestTier) {
      best = snap.rank;
      bestTier = tier;
    }
  }
  return best;
}

/** WS-6 inherit bar — mirrors DynastyService. careerHistory is truncated
 * to the last 6 basho, so the bar reads the lifetime counters and falls
 * back to the window only for legacy objects that predate them. */
function meetsInheritBar(r: Rikishi): boolean {
  let windowSekitori = 0;
  let windowMakuuchi = 0;
  for (const h of r.careerHistory ?? []) {
    if (h.division === "makuuchi" || h.division === "juryo") windowSekitori++;
    if (h.division === "makuuchi") windowMakuuchi++;
  }
  const sekitoriBasho = r.sekitoriBashoCount ?? windowSekitori;
  const makuuchiBasho = r.makuuchiBashoCount ?? windowMakuuchi;
  return makuuchiBasho >= INHERIT_MAKUUCHI_BASHO || sekitoriBasho >= INHERIT_SEKITORI_BASHO;
}

/** Mirror of DynastyService.findEligibleSuccessors (non-summary viable pool).
 * `exclude` hides rikishi already committed elsewhere (the loan being
 * evaluated, plus loans queued earlier in this same pass). */
function hasQualifiedHeir(world: WorldState, heya: Heya, exclude?: Set<string>): boolean {
  let hasMakushitaFallback = false;
  for (const rid of world.activeRikishiIds) {
    if (exclude?.has(rid)) continue;
    const r = getRikishi(world, rid);
    if (!r) continue;
    const member = r.heyaId === heya.id;
    const alumnus = r.heyaHistory?.some((h) => h.heyaId === heya.id) ?? false;
    if (member && isSekitoriDivision(r.division) && meetsInheritBar(r)) {
      diag("hqh_member_sekitori");
      return true;
    }
    if (!member && alumnus && meetsInheritBar(r)) {
      diag("hqh_alumnus");
      return true;
    }
    if (member && r.division === "makushita" && (r.rankNumber ?? 99) <= 10) {
      hasMakushitaFallback = true;
    }
  }
  if (hasMakushitaFallback) {
    diag("hqh_makushita");
    return true;
  }
  const chairedRikishiIds = new Set<string>();
  for (const o of world.oyakata?.values() ?? []) {
    if (o.formerRikishiId) chairedRikishiIds.add(o.formerRikishiId);
  }
  for (const [id, r] of world.historicalRikishi ?? new Map()) {
    if (chairedRikishiIds.has(id)) continue;
    // Mirror findEligibleSuccessors: a legend at/past the mandatory age is
    // not a viable successor — without this exclusion the gate reads every
    // geriatric unchaired yokozuna/ozeki as an heir forever, blocking loans
    // exactly when no real heir exists (succession applies the age bar and
    // correctly rejects him, so the stable closes instead of being rescued).
    if (!isSummary(r) && world.year - r.birthYear >= OYAKATA_MANDATORY_RETIREMENT_AGE) continue;
    if (!isSummary(r) && isYokozunaOrOzekiRank(computeHighestRank(r))) {
      diag("hqh_legend");
      return true;
    }
  }
  return false;
}

/** Mirror of closeIfHeirlessAndDying's viability bar — a dying stable folds
 * instead of receiving a borrowed heir. */
function isViableForLoan(world: WorldState, heya: Heya): boolean {
  if (heya.id === world.playerHeyaId) return false;
  const persistentlySanctioned =
    heya.welfareState?.complianceState === "sanctioned" &&
    (heya.welfareState?.weeksInState ?? 0) >= SUCCESSION_CLOSURE_SANCTION_WEEKS;
  if (persistentlySanctioned) return false;
  const rosterSize = getHeyaRoster(world, heya.id).length;
  const target = getHeyaRosterTarget(heya);
  return rosterSize > Math.min(SUCCESSION_CLOSURE_MAX_ROSTER, target / 2);
}

interface DonorCandidate {
  rikishi: Rikishi;
  sameIchimon: boolean;
  age: number;
  sekitoriBasho: number;
}

/** Master is under no succession pressure — years of runway before the
 * age cliff and no board trigger in reach. */
function masterHasRunway(master: Oyakata, heya: Heya): boolean {
  if ((master.age ?? 0) >= HEIR_LOAN_TRIGGER_AGE - 2) return false;
  const tenure = master.tenure;
  const stillInsolvent = (heya.funds ?? 0) < LOAN_ISSUANCE_THRESHOLD;
  if ((tenure?.insolvencyEvents ?? 0) >= SUCCESSION_INSOLVENCY_EVENTS && stillInsolvent) return false;
  if ((tenure?.majorScandals ?? 0) >= SUCCESSION_MAJOR_SCANDALS) return false;
  if ((heya.consecutiveUnderperformanceBasho ?? 0) >= SUCCESSION_UNDERPERFORMANCE_BASHO) return false;
  return true;
}

/**
 * A donating stable must not be left heirless itself: keep it when it has
 * another qualifying heir or its master has years of runway left.
 */
function donorHeyaKeepsDepth(
  world: WorldState,
  donorHeya: Heya,
  donorId: string,
  pendingLoans: Set<string>
): boolean {
  const master = world.oyakata?.get(donorHeya.oyakataId || "");
  // A donor stable under no succession pressure always has runway to spare;
  // one facing its own exit (age cliff or board) must keep a qualified heir
  // behind — lending its only heir would just move the collapse next door.
  if (master && masterHasRunway(master, donorHeya)) return true;
  const exclude = new Set(pendingLoans);
  exclude.add(donorId);
  return hasQualifiedHeir(world, donorHeya, exclude);
}

function findDonor(
  world: WorldState,
  heya: Heya,
  pendingLoans: Set<string>
): DonorCandidate | undefined {
  let best: DonorCandidate | undefined;
  for (const rid of world.activeRikishiIds) {
    const r = getRikishi(world, rid);
    if (!r || r.heyaId === heya.id || r.heyaId === world.playerHeyaId) continue;
    if (pendingLoans.has(r.id)) continue;
    if (r.heyaHistory?.some((h) => h.heyaId === heya.id)) continue;
    // Slot-consuming foreigners can't take an elder chair and would tie up
    // the receiving stable's one foreign slot — domestic heirs only.
    if (countsAsForeign(r, world.year)) {
      diag("donor_skip_foreign");
      continue;
    }
    if (!meetsInheritBar(r)) continue;
    diag("donor_bar_pass");
    const age = r.age ?? world.year - (r.birthYear ?? world.year);
    if (age < HEIR_LOAN_MIN_AGE || age >= HEIR_LOAN_MAX_AGE) {
      diag("donor_skip_age");
      continue;
    }
    const donorHeya = r.heyaId ? world.heyas.get(r.heyaId) : undefined;
    if (!donorHeya || !donorHeyaKeepsDepth(world, donorHeya, r.id, pendingLoans)) {
      diag("donor_skip_depth");
      continue;
    }
    let sekitoriBasho = 0;
    for (const h of r.careerHistory ?? []) {
      if (h.division === "makuuchi" || h.division === "juryo") sekitoriBasho++;
    }
    const candidate: DonorCandidate = {
      rikishi: r,
      sameIchimon: !!heya.ichimon && donorHeya.ichimon === heya.ichimon,
      age,
      sekitoriBasho,
    };
    // Same-ichimon first, then closest to prime inheritor age (~36), then
    // deepest sekitori record — the receiver wants real tenure runway, not
    // the donor's most senior veteran.
    if (
      !best ||
      Number(candidate.sameIchimon) > Number(best.sameIchimon) ||
      (candidate.sameIchimon === best.sameIchimon &&
        (Math.abs(candidate.age - HEIR_LOAN_PRIME_AGE) < Math.abs(best.age - HEIR_LOAN_PRIME_AGE) ||
          (candidate.age === best.age && candidate.sekitoriBasho > best.sekitoriBasho)))
    ) {
      best = candidate;
    }
  }
  return best;
}

/**
 * For each viable stable whose master hits the retirement gate at this
 * boundary without a qualifying heir, loan in a seasoned sekitori heir.
 */
export function planHeirLoans(world: WorldState): StateImpact {
  const builder = createImpactBuilder("planHeirLoans");
  if (!world.oyakata || !world.heyas) return builder.build();

  // Transfers write into this impact but resolve only after the phase ends —
  // a rikishi already loaned this pass must be invisible to the next heya's
  // donor search, and a donor stable must not lend its whole qualified depth.
  const pendingLoans = new Set<string>();

  for (const heya of world.heyas.values()) {
    if (heya.id === world.playerHeyaId) continue;
    const oyakata = world.oyakata.get(heya.oyakataId || "");
    if (!oyakata || oyakata.retirementYear) continue;

    const hitsAgeCliff = (oyakata.age ?? 0) >= HEIR_LOAN_TRIGGER_AGE;
    const junExpired =
      oyakata.elderStatus === "jun_toshiyori" &&
      world.year >= (oyakata.elderExpiryYear ?? Number.POSITIVE_INFINITY);
    // Board-mandated exit imminent — mirrors checkBoardMandatedSuccession's
    // triggers. The closure autopsy (10yr, diagnostic seed) measured every
    // one of 13 closures as a forced-early exit: masters forced out at
    // 56-63 by insolvency/scandal/underperformance never saw a rescue
    // window because the loan trigger was age-gated, and the failures
    // recorded as succession_no_heir masked their financial causation.
    // Real ichimon arrange successors for viable stables before the axe —
    // the clan's collective interest in the stable's survival.
    const tenure = oyakata.tenure;
    const stillInsolvent = (heya.funds ?? 0) < LOAN_ISSUANCE_THRESHOLD;
    const boardImminent =
      ((tenure?.insolvencyEvents ?? 0) >= SUCCESSION_INSOLVENCY_EVENTS && stillInsolvent) ||
      (tenure?.majorScandals ?? 0) >= SUCCESSION_MAJOR_SCANDALS ||
      (heya.consecutiveUnderperformanceBasho ?? 0) >= SUCCESSION_UNDERPERFORMANCE_BASHO;
    if (!hitsAgeCliff && !junExpired && !boardImminent) continue;
    diag("trigger");
    if (boardImminent && !hitsAgeCliff && !junExpired) diag("trigger_board");

    if (hasQualifiedHeir(world, heya)) continue;
    diag("heirless");
    if (!isViableForLoan(world, heya)) {
      diag("blocked_not_viable");
      continue;
    }
    const donor = findDonor(world, heya, pendingLoans);
    if (!donor) {
      diag("blocked_no_donor");
      continue;
    }
    diag("donor_found");

    const heir = donor.rikishi;
    const donorHeya = heir.heyaId ? world.heyas.get(heir.heyaId) : undefined;
    if (!donorHeya) continue;
    const history = [...(heir.heyaHistory ?? [])];
    const last = history.length - 1;
    if (last >= 0 && history[last].leaveWeek === undefined) {
      history[last] = { ...history[last], leaveWeek: world.week };
    }
    history.push({ heyaId: heya.id, joinWeek: world.week });

    builder.updateRikishi(heir.id, { heyaId: heya.id, heyaHistory: history });
    // Roster writes must compose on QUEUED rikishiIds, not the frozen
    // pre-pass arrays — a second loan from the same donor would otherwise
    // spread the stale list and resurrect the first heir on its roster
    // (ghost entry / double-ownership — the governanceReview queued-funds
    // pattern, V22-34).
    const queuedDonorIds =
      builder.build().entities?.heyaUpdates?.get(donorHeya.id)?.rikishiIds ??
      donorHeya.rikishiIds ??
      [];
    builder.updateHeya(donorHeya.id, {
      rikishiIds: queuedDonorIds.filter((id) => id !== heir.id),
    });
    const queuedReceiverIds =
      builder.build().entities?.heyaUpdates?.get(heya.id)?.rikishiIds ?? heya.rikishiIds ?? [];
    builder.updateHeya(heya.id, {
      rikishiIds: [...queuedReceiverIds, heir.id],
    });
    builder.logEvent(
      "GOVERNANCE_RULING",
      "narrative",
      {
        incident: "heir_loan",
        heyaId: heya.id,
        rikishiId: heir.id,
        shikona: heir.shikona || heir.name,
        reason: `${heir.shikona || heir.name} transfers from ${donorHeya.name} to ${heya.name} as designated heir — the stable's master ${
          hitsAgeCliff || junExpired
            ? "reaches mandatory retirement"
            : "is forced out by the board"
        } with no successor.`,
      },
      { heyaId: heya.id, importance: "notable" }
    );
    pendingLoans.add(heir.id);
    diag("loan_executed");
  }

  return builder.build();
}
