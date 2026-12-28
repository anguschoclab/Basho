/**
 * phase06_yearly_boundary.ts
 * ==========================
 * Pipeline Phase: Yearly Institutional Updates.
 *
 * Responsibilities:
 * 1. Process Hall of Fame inductions.
 * 2. Refresh talent pool.
 * 3. Age staff members and advance career phases.
 * 4. Record era shifts and decade boundaries.
 */

import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import {
  createImpactBuilder,
  type ImpactBuilder,
  worldWithQueuedFields,
} from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { emitYearTurnTexture } from "@/engine/media/interimTexture";
import type { StateImpact } from "@/engine/core/StateImpact";
import { processYearEndInduction, createEmptyHallOfFame } from "@/engine/history/hallOfFame";
import { tickYear } from "@/engine/npc/ticks";
// Avatar aging/promotion is derived at render time — see avatarGenerator.deriveAvatarStage.
import { processYearlyEraDrift } from "@/engine/history/EraDriftService";
import { InfrastructureService } from "@/engine/economy/InfrastructureService";
import { GlobalCupService } from "@/engine/economy/GlobalCupService";
import { HistoryService } from "@/engine/history/HistoryService";
import { runElections } from "@/engine/governance/services/ScandalService";
import { DynastyService } from "@/engine/legacy/DynastyService";
import { WorldCircuitService } from "@/engine/worldCircuit/WorldCircuitService";
import { generateYearlyIntake, getYouthAcademy } from "@/engine/recruitment/YouthAcademyService";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import { TalentPoolService } from "@/engine/generation/TalentPoolService";
import {
  performKanrekiCeremony,
  isEligibleForKanreki,
} from "@/engine/governance/ceremonies/kanrekiCeremony";
import { getRikishi } from "@/engine/core/queries";
import { boundHistoryArrays } from "@/engine/tick/phases/boundHistoryArrays";
import { ageDurableEvents } from "@/engine/events/durableEventAging";
import { runRetiredRikishiSummarization } from "@/engine/history/archival";
import { evaluateObjectives, issueYearlyObjectives } from "@/engine/objectives/ObjectivesService";
import { checkYearlyAchievements } from "@/engine/achievements/AchievementService";
import { processTraineeDepartures } from "@/engine/recruitment/foreignTrainees";

export function phase06_yearly_boundary(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase06_yearly_boundary");
  const boundaries = world.transientContext?.boundaries;
  // 0.2 Global Cup — initialize on Jan 1 year boundary.
  // Advancement runs via phase_global_cup_advance in the off-season pipeline.
  if (boundaries?.yearBoundary && !world.competition.globalCup?.isActive) {
    const cupImpact = GlobalCupService.initializeTournament(world);
    builder.merge(cupImpact);
  }

  // Only proceed with heavy yearly tasks on the actual Jan 1st boundary
  if (!boundaries?.yearBoundary) return builder.build();

  // 0. Era Drift & Meta Evolution (E6)
  const eraImpact = processYearlyEraDrift(world);
  builder.merge(eraImpact);

  // DF11/DF12 — year-turn institutional texture: museum exhibitions for
  // recently retired legends, memorial anniversaries on the Buddhist
  // cadence. The phase cadence guarantees exactly one emission per year.
  emitYearTurnTexture(world, builder);

  // 0.0 Youth Academy — yearly intake generation
  for (const heya of world.heyas.values()) {
    if (getYouthAcademy(heya)) {
      builder.merge(generateYearlyIntake(world, heya.id));
    }
  }

  // 0.1 Infrastructure Construction Tick (P2)
  const infraImpact = InfrastructureService.processCompletionTick(world);
  builder.merge(infraImpact);

  // 0.3 Phase 5: Legacy & World Circuit
  // Oyakata aging + heir loans resolved a phase earlier in
  // phase06_oyakata_prep — tickSuccessionCheck reads the phase-input world,
  // so both must land in currentWorld before this point (aging queued here
  // would be invisible to the check: v10 exits all landed at 66).
  builder.merge(DynastyService.tickSuccessionCheck(world));

  // World Circuit invitations — per-heya appends compose through merge, so
  // the expired-entry sweep must be ONE absolute write here. At apply time
  // worldFields land before arrayAppends: result = pruned base + fresh batch.
  for (const heyaId of world.heyas.keys()) {
    builder.merge(WorldCircuitService.generateYearlyInvitations(world, heyaId));
  }
  if (world.competition.pendingExhibitions?.some((i) => i.expiresAtWeek < (world.week ?? 0))) {
    builder.updateCompetition({
      pendingExhibitions: (world.competition.pendingExhibitions ?? []).filter(
        (i) => i.expiresAtWeek >= (world.week ?? 0)
      ),
    });
  }

  // 0.4 JSA Board Elections (Phase 4: Bi-Annual)
  if (world.year % 2 === 0) {
    // Elections must read the same resolved base succession used: tenure and
    // director identity belong to the incoming master, not the predecessor
    // whose removal is still only queued inside this phase's impact batch.
    const electionBase = resolveImpacts(world, [builder.build()]);
    const electionImpact = runElections(electionBase);
    builder.merge(electionImpact);
  }

  // 1. Hall of Fame Inductions
  const inductees = processHallOfFameInductions(builder, world);

  // 2. Talent Pool Refresh
  if (world.recruitment.talentPool) {
    builder.merge(TalentPoolService.tickTalentPoolYear(world));
  }

  // 3. NPC Yearly Logic
  builder.merge(tickYear(world));

  // 3a. Player objectives (T1.1): resolve expired objectives against the
  // closing year, then issue the next year's set. Career mode only —
  // sandbox clears active objectives (no fail states by design).
  builder.merge(evaluateObjectives(world));
  builder.merge(issueYearlyObjectives(world));
  builder.merge(checkYearlyAchievements(world));

  // 4. Staff Aging
  ageStaff(builder, world);

  // 5. Rikishi Avatar Aging & Physical Aging + Records (fused — B2.1)
  ageRikishiAndUpdateRecords(builder, world);

  // Phase 5 Depth: Training Philosophy Drift
  driftTrainingPhilosophies(builder, world);

  // 7. Logging & Era Check
  const newYear = world.year;
  const isDecadeBoundary = newYear % 10 === 0;
  const hofNames = inductees.map((i) => i.shikona);
  builder.logEvent("BASHO_STATUS", "narrative", {
    status: "meta_shift",
    incident: isDecadeBoundary ? "decade_boundary" : "year_boundary",
    day: newYear,
    score: hofNames.length,
    reason: hofNames.length > 0 ? hofNames.join("|") : "None",
  });

  // 8. Increment Authoritative Year (E4/C5)
  const nextYear = (world.year ?? DEFAULT_START_YEAR) + 1;
  builder.updateWorldField("year", nextYear);
  builder.updateWorldField("calendar", {
    ...world.calendar,
    currentWeek: world.calendar?.currentWeek ?? 1,
  });

  // Bound history arrays to prevent unbounded growth (B2.5)
  boundArrays(builder, world);

  // D27-R1 — age durable events past the hot horizon into cold storage.
  // The tail is write-only accumulation (consumer audit: every hot reader
  // uses small recent windows; the one unbounded-scan consumer — kanreki
  // uniqueness — is denormalized inside the aging pass). Fires exactly once
  // per year inside the yearBoundary gate.
  ageDurableEvents(world, builder);

  // Retired-rikishi summarization: convert full Rikishi in historicalRikishi to
  // compact RetiredRikishiSummary entries at the year boundary. This fires in
  // BOTH the player flow AND AutoSim (since both advance days through the tick
  // pipeline). Full career detail is preserved in cold storage (archived at
  // retirement time via processRetirements / governanceReview). Idempotent — entries
  // already marked isSummary are skipped.
  builder.merge(runRetiredRikishiSummarization(world));

    // W AB5 — foreign-slot trainees past the waiting-years threshold face the
  // annual give-up roll; departures funnel through the canonical removal.
  processTraineeDepartures(world, builder);

  return builder.build();
}

/** Hall of Fame inductions — clones the HoF for the mutative induction pass. */
function processHallOfFameInductions(builder: ImpactBuilder, world: WorldState) {
  const currentHoF = world.history.hallOfFame || createEmptyHallOfFame();
  const clonedHoF = {
    ...currentHoF,
    inductees: [...currentHoF.inductees],
    inducted: { ...currentHoF.inducted },
  };

  // Temporarily expose the clone through the nested history segment for the
  // mutative induction pass. processYearEndInduction still treats the HoF as
  // mutable internal scratch state; the controlled mutation must land on this
  // clone, never on the input world's object.
  const mockWorld = {
    ...world,
    history: { ...world.history, hallOfFame: clonedHoF },
  };
  const inductees = processYearEndInduction(mockWorld);

  builder.updateHistory({ hallOfFame: mockWorld.history.hallOfFame });

  for (const inductee of inductees) {
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "career",
      {
        rikishiId: inductee.rikishiId,
        shikona: inductee.shikona,
        status: "hof_induction",
        reason: inductee.category,
        score: inductee.stats.yushoCount ?? 0,
      },
      { rikishiId: inductee.rikishiId }
    );
  }
  return inductees;
}

/** Staff aging + career-phase advancement. */
function ageStaff(builder: ImpactBuilder, world: WorldState): void {
  if (!world.staff) return;
  // Per-entity writes — never a whole-map worldField write. A whole-map write
  // is last-write-wins across the batch and clobbers (or is clobbered by) any
  // same-batch per-staff writer (contract progression, staff events); granular
  // staffUpdates compose under deep batch union (§3 defect-class extinction).
  for (const [id, staff] of world.staff) {
    const age = staff.age + 1;
    const yearsAtBeya = staff.yearsAtBeya + 1;

    let careerPhase = staff.careerPhase;
    if (careerPhase === "apprentice" && age >= 30) careerPhase = "established";
    else if (careerPhase === "established" && age >= 45) careerPhase = "senior";
    else if (careerPhase === "senior" && age >= 55) careerPhase = "declining";
    else if (careerPhase === "declining" && age >= 65) careerPhase = "retired";

    builder.updateStaff(id, { age, yearsAtBeya, careerPhase });
  }
}

/** Rikishi age/avatar updates + all-time records + kanreki (fused — B2.1). */
function ageRikishiAndUpdateRecords(builder: ImpactBuilder, world: WorldState): void {
  if (!world.rikishi) return;
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r) continue; // Skip retired rikishi - they don't need avatar updates

    // All-Time Records (fused from separate loop — B2.1)
    // updateAllTimeRecords snapshots world.records absolutely — compose on
    // the records already queued on this builder so every qualifying
    // rikishi lands on the leaderboard, not just the last one merged (S1-6).
    if (r.careerWins > 100 || r.rank === "yokozuna") {
      builder.merge(HistoryService.updateAllTimeRecords(worldWithQueuedFields(world, builder), r));
    }

    // Kanreki ceremony — rare 60th-year dohyo-iri for yokozuna
    if (isEligibleForKanreki(r, world)) {
      builder.merge(performKanrekiCeremony(world, r));
    }
  }
}

/**
 * Oyakata avatar aging & tenure. Uses updateOyakata per entity so we don't
 * overwrite collections.oyakataToAdd from DynastyService.tickSuccessionCheck
 * via updateWorldField.
 */
/** Per-heya training-philosophy drift (Phase 5 depth). */
function driftTrainingPhilosophies(builder: ImpactBuilder, world: WorldState): void {
  if (!world.heyas) return;
  for (const heya of world.heyas.values()) {
    if (heya.trainingPhilosophy) {
      const drifted = TrainingPhilosophyService.tickPhilosophyDrift(heya.trainingPhilosophy);
      if (drifted !== heya.trainingPhilosophy) {
        builder.updateHeya(heya.id, { trainingPhilosophy: drifted });
      }
    }
  }
}

/** Bound history arrays to prevent unbounded growth (B2.5). */
function boundArrays(builder: ImpactBuilder, world: WorldState): void {
  const bounded = boundHistoryArrays(world);
  if (bounded.history.ledger !== world.history.ledger) {
    builder.updateHistory({ ledger: bounded.history.ledger });
  }
  if (bounded.history.awardLog && bounded.history.awardLog !== world.history.awardLog) {
    builder.updateHistory({ awardLog: bounded.history.awardLog });
  }
  if (
    bounded.economy.governanceLog &&
    bounded.economy.governanceLog !== world.economy.governanceLog
  ) {
    builder.updateEconomy({ governanceLog: bounded.economy.governanceLog });
  }
  if (
    bounded.economy.encouragementLog &&
    bounded.economy.encouragementLog !== world.economy.encouragementLog
  ) {
    builder.updateEconomy({ encouragementLog: bounded.economy.encouragementLog });
  }
  if (
    bounded.history.almanacSnapshots &&
    bounded.history.almanacSnapshots !== world.history.almanacSnapshots
  ) {
    builder.updateHistory({ almanacSnapshots: bounded.history.almanacSnapshots });
  }
}
