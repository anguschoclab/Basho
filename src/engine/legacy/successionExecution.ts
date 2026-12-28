/**
 * Succession execution.
 *
 * Extracted from DynastyService.ts in the Wave 6 monolith split — the
 * execution responsibility: retiring the incumbent oyakata, promoting the
 * successor, transferring elder stock, and trustee/fallback stable closure.
 * Leaf-ward by construction: execution functions are called BY the
 * orchestration (tickSuccessionCheck / checkBoardMandatedSuccession) and
 * never call back — dependency direction is orchestration → execution →
 * eligibility/aging, acyclic throughout.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type {
  Oyakata,
  SuccessionReadiness,
} from "@/engine/types/oyakata";
import {
  generateAnchoredTraits,
  applyCareerInheritance,
  selectSuccessionArchetype,
  rollManagerQuirks,
  generateRivalrySensitivity,
  type InheritanceEvidence,
} from "@/engine/npc/cognition/managerGeneration";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { retireRikishiFully } from "@/engine/lifecycle/processRetirements";
import { isYokozunaOrOzekiRank } from "@/constants/engine/rankDisplay";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { createImpactBuilder, worldWithQueuedFields } from "@/engine/core/ImpactBuilder";
import { StateImpact } from "@/engine/core/StateImpact";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import { deriveLegacyTier } from "@/engine/legacy/legacyTiers";
import { buildRetirementDynastyRecord } from "@/engine/legacy/successionAging";
import { buildSuccessionLegacyModifier } from "@/engine/npc/succession/anticipation";
import { isSummary, computeHighestRank } from "@/engine/legacy/successionEligibility";
import { getHeya, getRikishi, getHeyaRoster } from "@/engine/core/queries";
import { adjustBrandForOyakata } from "@/engine/keshoMawashi/HeyaBrandGenerator";
import type { Id } from "@/engine/types/common";
import { executeMerger, findMergerTarget } from "@/engine/economy/mergers";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { HEYA_FLOOR, PRESTIGE_COLLAPSE_BAND, MERGER_THRESHOLD } from "@/constants/engine/economic";
import { OYAKATA_MANDATORY_RETIREMENT_AGE } from "@/constants/engine/succession";
import { rngForWorld, rngFromSeed } from "@/engine/core/rng";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { ICHIMON_MIGRATION_CHANCE } from "@/constants/engine/governance";
import {
  SUCCESSION_CLOSURE_MAX_ROSTER,
  SUCCESSION_COLLAPSE_MAX_ROSTER,
  FOUNDING_GRACE_YEARS,
  SUCCESSION_CLOSURE_SANCTION_WEEKS,
} from "@/constants/engine/succession";

export function upsertSuccessorIdentity(
  builder: ImpactBuilder,
  world: WorldState,
  rikishi: Rikishi
): void {
  if (!rikishi.personId || world.personIdentities?.has(rikishi.personId)) return;
  const birthDate =
    rikishi.birthMonth && rikishi.birthDay
      ? { year: rikishi.birthYear, month: rikishi.birthMonth, day: rikishi.birthDay }
      : undefined;
  builder.upsertPersonIdentity(
    createPersonIdentity({
      id: rikishi.personId,
      seed: world.seed,
      birthYear: rikishi.birthYear,
      birthDate,
      birthplaceContext: "legacy_personnel",
      originHint: rikishi.origin,
    })
  );
}

/**
 * Builds the promoted Oyakata entity on the canonical schema (C1b — binding):
 * weighted archetype roll (never hardcoded), anchor-matrix traits with
 * career + predecessor-reign inheritance deltas, typed quirks, seeded
 * rivalrySensitivity, tick-precision tenure reset.
 */
export function buildSuccessorOyakata(
  world: WorldState,
  heyaId: string,
  successorRikishiId: string,
  successorRikishi: Rikishi,
  currentOyakata: Oyakata,
  newOyakataId: string
): Oyakata {
  const tenure = currentOyakata.tenure;
  const peak = computeHighestRank(successorRikishi);
  const peakIsStar = isYokozunaOrOzekiRank(peak);
  // A successor who never reached sekitori carries the journeyman profile.
  const neverSekitori = RANK_HIERARCHY[peak]?.isSekitori !== true;
  const injuryProne =
    (successorRikishi.consecutiveKyujo ?? 0) >= 1 ||
    (successorRikishi.injuryWeeksRemaining ?? 0) > 0;

  const rng = rngFromSeed(successorRikishiId, "oyakata", "succession");

  // careerInjuries proxy: the schema carries no longitudinal injury counter,
  // so the closest honest evidence is the count of career basho with significant
  // absences (>= 7 of 15 days — a withdrawal-scale absence, injury-dominated in
  // practice). consecutiveKyujo is the current value; career-max is unavailable.
  const careerInjuryProxy = (successorRikishi.careerHistory ?? []).filter(
    (snap) => (snap.absences ?? 0) >= 7
  ).length;
  const evidence: InheritanceEvidence = {
    careerBashoCount: (successorRikishi.careerHistory ?? []).length,
    careerInjuries: careerInjuryProxy,
    retiringWithActiveInjury: (successorRikishi.injuryWeeksRemaining ?? 0) > 0,
    consecutiveKyujo: successorRikishi.consecutiveKyujo ?? 0,
    peakIsYokozunaOrOzeki: peakIsStar,
    neverSekitori,
    foreignAtDebut: countsAsForeign(successorRikishi, world.year),
    predecessorTenure: tenure,
  };

  // C1b.1 — weighted archetype roll: house continuity ×2, situational
  // multipliers for injury/star/scandal evidence. Never hardcoded.
  const archetype = selectSuccessionArchetype(rng, currentOyakata.archetype, {
    injuryProne,
    peakIsYokozunaOrOzeki: peakIsStar,
    predecessorMajorScandals: tenure?.majorScandals ?? 0,
  });

  // C1b.2 — anchor matrix, then career-inheritance deltas before clamping.
  const traits = applyCareerInheritance(generateAnchoredTraits(rng, archetype), evidence);

  // C1b.3 — environment shapes the heir: heated-or-fierce institutional
  // rivalry elevates rivalry sensitivity.
  const heatedRivalry = isHeyaInHeatedRivalry(world, heyaId);
  const rivalrySensitivity = generateRivalrySensitivity(rng, heatedRivalry);

  // C1b.4 — typed quirks, weighted by archetype affinity.
  const quirks = rollManagerQuirks(rng, archetype);

  const week = world.calendar?.currentWeek ?? world.week ?? 0;

  return {
    id: newOyakataId,
    heyaId: heyaId,
    name: `${successorRikishi.shikona} Oyakata`,
    shikona: successorRikishi.shikona,
    formerShikona: successorRikishi.shikona,
    highestRank: successorRikishi.rank,
    age: world.year - successorRikishi.birthYear,
    yearsInCharge: 0,
    archetype,
    traits,
    rivalrySensitivity,
    quirks,
    mood: "content",
    tenure: {
      startedYear: world.year,
      startedWeek: week,
      bashoServed: 0,
      championships: 0,
      sekitoriProduced: 0,
      sanyakuProduced: 0,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
    successionReadiness: "stable",
    avatarConfig: successorRikishi.avatarConfig,
    formerRikishiId: successorRikishiId,
    personId: successorRikishi.personId,
  };
}

/**
 * Heated-or-fierce institutional rivalry check for the succession environment
 * bonus (C1b.3): any active heya-level rivalry involving this heya at heat
 * >= 40 (heated band floor) counts.
 */
function isHeyaInHeatedRivalry(world: WorldState, heyaId: string): boolean {
  const pairs = world.narrative?.rivalriesState?.heyaRivalryPairs;
  if (!pairs) return false;
  for (const pair of Object.values(pairs)) {
    if ((pair.heyaAId === heyaId || pair.heyaBId === heyaId) && (pair.heat ?? 0) >= 40) {
      return true;
    }
  }
  return false;
}

/**
 * Passes the outgoing oyakata's held myoseki to the new oyakata.
 *
 * Shares the retiree *held* (holderId) transfer straight across; shares he
 * merely *owned* but leased out (shakukabu, 借株) also reseat to the heir —
 * the lessee's borrowed-elder claim dies with the owner's retirement, so the
 * lease is vacated (status→held, leaseFee/askingPrice cleared) rather than
 * surviving the handover.
 */
export function transferElderStock(
  builder: ImpactBuilder,
  world: WorldState,
  fromOyakataId: string,
  toOyakataId: string
): void {
  // A retiree→oyakata conversion earlier in this same batch may already have
  // queued a myosekiMarket write on this builder (merit-stock mint + sale
  // transaction). Read the queued snapshot so the reseat composes onto it —
  // reverting to the pre-batch market erases the minted stock and leaves the
  // conversion oyakata a ghost with no elder name (S1-4).
  const market = worldWithQueuedFields(world, builder).economy.myosekiMarket;
  if (!market?.stocks) return;
  const nextStocks = { ...market.stocks };
  let changed = false;
  for (const [stockId, stock] of Object.entries(market.stocks)) {
    if (stock.holderId === fromOyakataId || stock.ownerId === fromOyakataId) {
      // Shakukabu (borrowed stock): a share the outgoing master owned but
      // leased out cannot follow him — the lessee's claim dies with the
      // owner's retirement and the share reverts to the heir outright.
      const leaseVacates = stock.ownerId === fromOyakataId && stock.status === "leased";
      nextStocks[stockId] = {
        ...stock,
        holderId: stock.holderId === fromOyakataId || leaseVacates ? toOyakataId : stock.holderId,
        ownerId: stock.ownerId === fromOyakataId ? toOyakataId : stock.ownerId,
        ...(leaseVacates
          ? { status: "held" as const, leaseFee: undefined, askingPrice: undefined }
          : {}),
      };
      changed = true;
    }
  }
  if (changed) {
    builder.updateEconomy({
      myosekiMarket: {
        ...market,
        history: market.history ?? [],
        stocks: nextStocks,
      },
    });
  }
}

/**
 * Retires the current Oyakata and promotes the designated successor.
 * Writes a DynastyRecord and mutates the stable's TrainingPhilosophy.
 */
/**
 * C1b.5 — compose the succession legacy modifier: the predecessor's active
 * plan family (conditional) plus the institutional residue that ALWAYS
 * writes — staff loyalty inertia scaled by tenure, cultural momentum keyed
 * on whether the reign produced a yusho for this stable.
 */
function composeSuccessionLegacyModifier(
  world: WorldState,
  heyaId: Id,
  currentOyakata: Oyakata
): ReturnType<typeof buildSuccessionLegacyModifier> {
  const predecessorPlanId = currentOyakata.memory?.activePlan?.planId;
  const reignFrom = world.year - (currentOyakata.yearsInCharge ?? 0);
  // Count the reign's championships — canon §16.4 keys champion-reign
  // momentum at exactly 3+; a single lucky yusho does not make a champion era.
  let tenureChampionships = 0;
  for (const summary of Object.values(world.history.historyIndex?.basho ?? {})) {
    if (summary.year < reignFrom || summary.year > world.year) continue;
    if (!summary.yusho) continue;
    const winnerHeya =
      world.rikishi.get(summary.yusho)?.heyaId ??
      world.historicalRikishi.get(summary.yusho)?.heyaId;
    if (winnerHeya === heyaId) {
      tenureChampionships += 1;
    }
  }
  return buildSuccessionLegacyModifier({
    predecessorYearsInCharge: currentOyakata.yearsInCharge ?? 0,
    tenureChampionships,
    predecessorPlanFamily: predecessorPlanId,
  });
}

/**
 * WS-7 — ichimon migration at succession. If the inherited share belongs to
 * another clan, the new master MAY realign (seeded — migration is a choice,
 * and real realignments are rare). The stock transfer already ran, so read
 * the queued market snapshot for the lineage.
 */
function applyIchimonMigration(
  world: WorldState,
  builder: ImpactBuilder,
  heya: Heya,
  heyaId: string,
  newOyakataId: string
): void {
  const stock = Object.values(
    worldWithQueuedFields(world, builder).economy.myosekiMarket?.stocks ?? {}
  ).find((s) => s.holderId === newOyakataId);
  if (stock?.ichimon && stock.ichimon !== heya.ichimon) {
    const roll = rngForWorld(world, "governance", `ichimon_migration_${heyaId}`).bool(
      ICHIMON_MIGRATION_CHANCE
    );
    if (roll) {
      builder.updateHeya(heyaId, { ichimon: stock.ichimon });
      builder.logEvent(
        "GOVERNANCE_RULING",
        "discipline",
        {
          incident: "ichimon_migration",
          description: `${heya.name} realigns from ${heya.ichimon ?? "unaffiliated"} to the ${stock.ichimon} ichimon under its new master — the clan lineage of his elder stock.`,
        },
        { heyaId, importance: "notable" }
      );
    }
  }
}

export function triggerSuccession(
  world: WorldState,
  heyaId: string,
  successorRikishiId: string
): StateImpact {
  const builder = createImpactBuilder("triggerSuccession");
  const heya = getHeya(world, heyaId);
  const currentOyakata = world.oyakata?.get(heya?.oyakataId ?? "");
  const successorIsActive = world.rikishi.has(successorRikishiId);
  const successorEntry =
    getRikishi(world, successorRikishiId) ?? world.historicalRikishi?.get(successorRikishiId);

  if (!heya || !currentOyakata || !successorEntry) return builder.build();

  // Succession needs a full Rikishi for rank/avatarConfig. If the entry is
  // a summary (post-year-end-summarization), load from cold storage or skip.
  if (isSummary(successorEntry)) {
    return builder.build();
  }
  const successorRikishi = successorEntry;

  // 1. Write the dynasty record for the retiring Oyakata
  const record = buildRetirementDynastyRecord(world, heya, currentOyakata);

  // The legacy modifier composes first — the philosophy evolution below
  // reads it for cultural-momentum drift resistance (C1b.5).
  const legacyModifier = composeSuccessionLegacyModifier(world, heyaId, currentOyakata);


  // 3. Update legacy tier
  const newEra = record.era;
  const newTier = deriveLegacyTier(heya, newEra);

  // 4. Create the new Oyakata entity — traits inherit from the successor's
  // career and the predecessor's reign (canon §16.3), and the predecessor's
  // plan family leaves a decaying legacyModifier on the heya.
  const newOyakataId = `oyakata_promoted_${successorRikishiId}`;
  const newOyakata = buildSuccessorOyakata(
    world,
    heyaId,
    successorRikishiId,
    successorRikishi,
    currentOyakata,
    newOyakataId
  );
  upsertSuccessorIdentity(builder, world, successorRikishi);
  builder.addOyakata(newOyakata);

  // 2. Evolve the Training Philosophy under the SUCCESSOR's archetype.
  // Pre-L5 defect: this call ran before the successor existed and received
  // the PREDECESSOR — the philosophy "evolved" toward the outgoing master's
  // own archetype, a near-no-op that made succession culturally inert. The
  // evolution now reads the successor's archetype and the freshly-composed
  // legacy modifier for cultural-momentum drift resistance (C1b.5).
  const evolvedPhilosophy = TrainingPhilosophyService.evolveForSuccessor(
    heya.trainingPhilosophy ?? TrainingPhilosophyService.getDefault(),
    newOyakata,
    legacyModifier
  );

  // The predecessor's active plan biases the successor's early planning —
  // the modifier was composed above, before the philosophy evolution that
  // consumes it.

  // 5. Full retirement cascade for the successor (only if still active):
  // retireRikishiFully handles archival + career events + roster sync.
  if (successorIsActive) {
    retireRikishiFully(world, successorRikishi, "Promoted to Oyakata", builder);
  }

  // 6. Remove the outgoing oyakata — previously they vanished from the chair
  // but remained a live oyakata entity. Exception: a stockholding elder
  // retiring at the mandatory 65 may serve the JSA as a sanyo (consultant)
  // until 70 — he stays in the registry as an emeritus advisor.
  const sanyoEligible =
    currentOyakata.age >= OYAKATA_MANDATORY_RETIREMENT_AGE &&
    (currentOyakata.elderStatus ?? "toshiyori") !== "jun_toshiyori";
  if (sanyoEligible) {
    builder.updateOyakata(currentOyakata.id, {
      isEmeritus: true,
      elderStatus: "sanyo",
      sanyoExpiryYear: world.year + (70 - currentOyakata.age),
    });
  } else {
    builder.removeOyakata(currentOyakata.id);
  }

  // 7. Elder-stock succession: the retiring oyakata's held myoseki passes to
  // the new oyakata — a succession without the chair's stock is not a real
  // handover.
  transferElderStock(builder, world, currentOyakata.id, newOyakataId);
  builder.updateHeya(heyaId, {
    dynasty: [...(heya.dynasty ?? []), record],
    trainingPhilosophy: evolvedPhilosophy,
    legacyTier: newTier,
    oyakataId: newOyakataId,
    legacyModifier,
    // The underperformance streak belonged to the predecessor's reign — the
    // successor gets his own window before the board can act on it again.
    consecutiveUnderperformanceBasho: 0,
  });

  // 7b. WS-7 — ichimon migration: a heya's clan follows the lineage of the
  // elder stock its master holds.
  applyIchimonMigration(world, builder, heya, heyaId, newOyakataId);

  // 8. The stable's brand identity drifts toward the new master's temperament
  // — a succession under a traditionalist pulls traditionLevel up, a
  // scientist/indulgent oyakata pulls it down.
  const brandId = heya.brandIdentityId;
  const brand = brandId ? world.heyaBrandIdentities?.get(brandId) : undefined;
  if (brand && world.heyaBrandIdentities) {
    const adjusted = adjustBrandForOyakata(brand, newOyakata.archetype);
    if (adjusted !== brand) {
      const nextBrands = new Map(world.heyaBrandIdentities as Map<Id, typeof brand>);
      nextBrands.set(brand.id, adjusted);
      builder.updateWorldField("heyaBrandIdentities", nextBrands);
    }
  }

  builder.logEvent(
    "LIFECYCLE_EVENT",
    "narrative",
    {
      rikishiId: successorRikishiId,
      shikona: successorRikishi.shikona,
      status: "oyakata_promotion",
      reason: `${currentOyakata.name} has reached the JSA retirement age of 65. ${successorRikishi.shikona} takes command.`,
      incident: `A new era begins at ${heya.name}.`,
    },
    { heyaId, importance: "headline" }
  );

  return builder.build();
}

/**
 * Fallback for when no eligible rikishi exists. JSA appoints a trustee.
 */
export function triggerSuccessionWithGeneric(
  world: WorldState,
  heyaId: string,
  dummyId: string
): StateImpact {
  const builder = createImpactBuilder("triggerSuccessionWithGeneric");
  const heya = getHeya(world, heyaId);
  const currentOyakata = world.oyakata?.get(heya?.oyakataId ?? "");

  if (!heya || !currentOyakata) return builder.build();

  const name = `JSA Trustee (${currentOyakata.shikona} lineage)`;

  const trusteePersonId = `person:oyakata:${dummyId}`;
  builder.upsertPersonIdentity(
    createPersonIdentity({
      id: trusteePersonId,
      seed: world.seed,
      birthYear: Math.max(1900, world.year - 45),
      birthplaceContext: "japan_domestic",
    })
  );

  // A JSA trustee is a caretaker appointment, not a career heir — generated
  // through the canonical pipeline with predecessor-continuity weighting but
  // no career evidence (there is no rikishi behind a trustee).
  const trusteeRng = rngFromSeed(dummyId, "oyakata", "trustee");
  const trusteeArchetype = selectSuccessionArchetype(trusteeRng, currentOyakata.archetype, {
    injuryProne: false,
    peakIsYokozunaOrOzeki: false,
    predecessorMajorScandals: currentOyakata.tenure?.majorScandals ?? 0,
  });
  const week = world.calendar?.currentWeek ?? world.week ?? 0;
  const newOyakata = {
    id: dummyId,
    personId: trusteePersonId,
    heyaId,
    name,
    shikona: "Trustee",
    age: 45,
    yearsInCharge: 0,
    archetype: trusteeArchetype,
    traits: generateAnchoredTraits(trusteeRng, trusteeArchetype),
    rivalrySensitivity: generateRivalrySensitivity(trusteeRng, false),
    quirks: rollManagerQuirks(trusteeRng, trusteeArchetype),
    mood: "content" as const,
    // A trustee is a caretaker: damped persona, fresh tenure clock.
    isCaretaker: true,
    tenure: {
      startedYear: world.year,
      startedWeek: week,
      bashoServed: 0,
      championships: 0,
      sekitoriProduced: 0,
      sanyakuProduced: 0,
      ozekiProduced: 0,
      yokozunaProduced: 0,
      insolvencyEvents: 0,
      majorScandals: 0,
      forcedMergers: 0,
    },
    successionReadiness: "stable" as SuccessionReadiness,
  };

  builder.addOyakata(newOyakata);
  builder.updateHeya(heyaId, {
    oyakataId: dummyId,
    // A caretaker inherits the stable, not the predecessor's firing offense —
    // the board must give him the same window any new master would get.
    consecutiveUnderperformanceBasho: 0,
  });
  // Same sanyo rule as the heir path: a stockholding elder retiring at the
  // mandatory 65 may stay in the JSA as a consultant until 70.
  if (
    currentOyakata.age >= OYAKATA_MANDATORY_RETIREMENT_AGE &&
    (currentOyakata.elderStatus ?? "toshiyori") !== "jun_toshiyori"
  ) {
    builder.updateOyakata(currentOyakata.id, {
      isEmeritus: true,
      elderStatus: "sanyo",
      sanyoExpiryYear: world.year + (70 - currentOyakata.age),
    });
  } else {
    builder.removeOyakata(currentOyakata.id);
  }
  // The chair's elder stock passes to the trustee — removing the oyakata
  // without reseating their stock leaves a dangling ownerId/holderId.
  transferElderStock(builder, world, currentOyakata.id, dummyId);

  builder.logEvent(
    "LIFECYCLE_EVENT",
    "narrative",
    {
      status: "oyakata_promotion",
      reason: `${currentOyakata.name} has retired. JSA has appointed a trustee for ${heya.name}.`,
    },
    { heyaId, importance: "headline" }
  );

  return builder.build();
}

/**
 * Closure-on-failed-succession (Miyagino precedent): when the master departs
 * with no heir, the JSA lets an ALREADY-DYING stable fold rather than
 * appointing a trustee to a corpse. The roster disperses via the standard
 * merger machinery — wrestlers are redistributed, the stable archives into
 * closedHeyas, and the master's elder stock returns to the JSA pool.
 *
 * Dying means any of:
 * - persistently sanctioned (>= SUCCESSION_CLOSURE_SANCTION_WEEKS in state),
 * - terminally insolvent AND too thin to sustain keiko (funds <=
 *   MERGER_THRESHOLD, roster <= SUCCESSION_COLLAPSE_MAX_ROSTER) — debt
 *   compounds a failing operation into death, but a functioning roster
 *   still attracts a caretaker; pure-debt closures at any roster are the
 *   post-basho insolvency review's job, not the succession door's,
 * - prestigeBand collapsed ("struggling") AND roster too thin to sustain
 *   keiko (<= SUCCESSION_COLLAPSE_MAX_ROSTER) — a functioning roster always
 *   attracts a caretaker elder in real JSA practice, so prestige collapse
 *   alone never folds a viable stable,
 * - roster too thin to sustain keiko at all (<= SUCCESSION_CLOSURE_MAX_ROSTER).
 *
 * Guards: the player heya always gets a trustee (dynasty frame — the player
 * keeps playing as the successor), and the league never drops below
 * HEYA_FLOOR via this path.
 *
 * @returns true when the stable was closed (merger merged into `builder`).
 */
export function closeIfHeirlessAndDying(
  world: WorldState,
  heya: Heya,
  builder: ImpactBuilder
): boolean {
  if (heya.id === world.playerHeyaId) return false;
  if (world.heyas.size <= HEYA_FLOOR) return false;

  const rosterSize = getHeyaRoster(world, heya.id).length;
  const persistentlySanctioned =
    heya.welfareState?.complianceState === "sanctioned" &&
    (heya.welfareState?.weeksInState ?? 0) >= SUCCESSION_CLOSURE_SANCTION_WEEKS;
  // Founding grace: a new branch's thin roster is the design, not decline —
  // inside the window only persistent sanction still counts as dying.
  const inFoundingGrace =
    heya.foundedYear !== undefined && world.year - heya.foundedYear < FOUNDING_GRACE_YEARS;
  // Viability is relative to the stable's own roster target, not an absolute
  // headcount: HEYA_ROSTER_TARGETS deliberately seeds ~15 real stables at
  // 5-9 men, so a small room holding ≥half its design roster is viable and
  // attracts a caretaker — the absolute floors (8/15) folded every healthy
  // small stable at the first succession, collapsing the league 45→10
  // stables and the demographic floor with it (probe-attrition).
  const target = getHeyaRosterTarget(heya);
  const belowCollapse = rosterSize <= Math.min(SUCCESSION_COLLAPSE_MAX_ROSTER, target / 2);
  const belowClosure = rosterSize <= Math.min(SUCCESSION_CLOSURE_MAX_ROSTER, target / 2);
  const dying =
    persistentlySanctioned ||
    (!inFoundingGrace &&
      (((heya.funds ?? 0) <= MERGER_THRESHOLD && belowCollapse) ||
        (heya.prestigeBand === PRESTIGE_COLLAPSE_BAND && belowCollapse) ||
        belowClosure));
  if (!dying) return false;

  // Branches fold back into the mother line when the parent can absorb;
  // otherwise the standard merger-target search prefers a same-ichimon stable.
  const parent = heya.branchedFromHeyaId ? getHeya(world, heya.branchedFromHeyaId) : undefined;
  // No roster cap — the mother stable can always fold a branch back in.
  // `world` here is the resolved successionBase, so a parent already
  // merged this pass is absent and parentCanAbsorb is false naturally.
  const parentCanAbsorb = parent !== undefined;
  const targetId = parentCanAbsorb ? parent.id : findMergerTarget(world, heya.id);
  if (!targetId) return false;

  // The departing master exits for real inside executeMerger — the oyakata
  // entity is removed and held elder stock returns to the JSA pool.

  builder.logEvent(
    "GOVERNANCE_RULING",
    "narrative",
    {
      incident: "stable_closure",
      heyaname: heya.name,
      heya: targetId,
      reason: "no_successor_dying_stable",
      score: rosterSize,
    },
    { heyaId: heya.id, importance: "headline" }
  );

  builder.merge(executeMerger(world, heya.id, targetId, "succession_no_heir"));
  return true;
}
