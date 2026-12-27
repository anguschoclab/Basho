/**
 * phase01_week_health.ts
 * ======================
 * Pipeline Phase: Weekly Health Checks.
 *
 * Responsibilities:
 * 1. Roll for new injuries for all active rikishi.
 * 2. Advance recovery for already injured rikishi.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { DeepPartial } from "@/engine/types/common";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  rollWeeklyInjury,
  SERIOUS_INJURY_DERAIL_MIN,
  SERIOUS_INJURY_DERAIL_MAX,
  SERIOUS_INJURY_DERAIL_FLOOR,
} from "@/engine/health/InjuryService";
import { tickRikishiRecovery } from "@/engine/health/RecoveryService";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { getHeyaStaffBonuses } from "@/engine/economy/staff";
import type { InjurySeverity, InjuryBodyArea, InjuryType } from "@/engine/health/BodyDefinitions";
import { getRikishi } from "@/engine/core/queries";
import { recordGomenfuda } from "@/engine/governance/services/GomenfudaService";
import { hasActiveCouncilPolicy } from "@/engine/governance/services/RikishiCouncilService";
import { tickSeriousIllness } from "@/engine/health/SeriousIllnessService";
import { tickMinorIllness } from "@/engine/health/MinorIllnessService";

interface CurrentInjury {
  id: string;
  severity: InjurySeverity;
  area: InjuryBodyArea;
  type: InjuryType;
  weeksOut: number;
  weekOccurred: number;
}

interface RikishiWithFatigue extends Rikishi {
  currentInjury?: CurrentInjury;
}

export function phase01_week_health(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_health");
  const reenteredIds: string[] = [];

  for (const id of world.activeRikishiIds) {
    const rikishi = getRikishi(world, id);
    if (!rikishi) continue;

    let r: RikishiWithFatigue = { ...rikishi };
    if (r.injuryStatus) r.injuryStatus = { ...r.injuryStatus };
    let changed = false;

    if (r.injured) {
      // tickRikishiRecovery is pure — adopt the returned rikishi so partial
      // recovery progress is persisted.
      const wasKyujo = r.isKyujo;
      r = processRecovery(world, r, builder);
      if (
        wasKyujo &&
        !r.isKyujo &&
        world.cyclePhase === "active_basho" &&
        world.competition.basho
      ) {
        reenteredIds.push(id);
      }
      changed = true;
    } else if (world.cyclePhase !== "active_basho") {
      changed = processInjuryRoll(world, r, builder);
    }

    // Serious-illness onset/progression runs outside the injury gate —
    // diagnoses land mid-basho too (the Kaizen precedent), and the illness
    // kyujo is reconciled off the remaining card by the day-of logic.
    if (tickSeriousIllness(world, r, builder)) {
      changed = true;
    }

    // W AB7 — seasonal minor illness: onset/decrement/expiry. Runs off the
    // same weekly cadence; never interacts with the injury or serious-
    // illness channels (the service itself enforces no-stacking).
    if (tickMinorIllness(world, r, builder)) {
      changed = true;
    }

    if (changed) {
      // Minimal-patch conversion (D6 write-volume extinction): the full-clone
      // write cost ~168 leaves per injured rikishi per week at 96% no-op.
      // `r` is a shallow clone chain, so any key the mutation steps did not
      // reassign still carries the exact base reference (scalars compare by
      // value) — strict !== is a precise reassignment detector. Fresh-cloned
      // nested objects (injuryStatus) may write once extra when content is
      // coincidentally identical — semantically safe, tiny volume cost.
      // Keys reassigned to undefined write explicit undefined, the same
      // clear semantics the full write had under entity-patch merge.
      const patch: Record<string, unknown> = {};
      for (const key of Object.keys(r) as Array<keyof Rikishi>) {
        if (r[key] !== rikishi[key]) patch[key] = r[key];
      }
      if (Object.keys(patch).length > 0) {
        builder.updateRikishi(id, patch as DeepPartial<Rikishi>);
      }
    }
  }

  if (reenteredIds.length > 0 && world.competition.basho) {
    const nextMap = { ...(world.competition.basho.reenteredOnDay ?? {}) };
    for (const rid of reenteredIds) {
      nextMap[rid] = world.competition.basho.day;
    }
    builder.updateCompetition({
      basho: {
        ...world.competition.basho,
        reenteredOnDay: nextMap,
      },
    });
  }

  return builder.build();
}

// --- Helper Functions ---

function processRecovery(world: WorldState, r: Rikishi, builder: ImpactBuilder): Rikishi {
  const staffBonuses = getHeyaStaffBonuses(world, r.heyaId);
  // activeModifiers.recoveryMultiplier is derived from the PLAYER heya's
  // facilities/nutrition (phase02_context) — apply it to player rikishi only;
  // NPC heyas heal via their own staff bonuses alone.
  const activeModifiers = world.transientContext?.activeModifiers;
  const recoveryMultiplier =
    r.heyaId === world.playerHeyaId ? (activeModifiers?.recoveryMultiplier ?? 1.0) : 1.0;
  // Combine staff medical bonus with facility/nutrition-derived recoveryMultiplier
  // plus §3 Rikishi-kai dohyo_safety protocol bonus (+5% recovery).
  const councilSafetyMult = hasActiveCouncilPolicy(world, "dohyo_safety") ? 1.05 : 1.0;
  const effectiveRecoveryMult = staffBonuses.medical * recoveryMultiplier * councilSafetyMult;
  const { recovered, rikishi: updated } = tickRikishiRecovery(r, effectiveRecoveryMult);

  if (recovered) {
    // Clear the stale injury record — tickRikishiRecovery resets flags but
    // does not touch currentInjury.
    updated.currentInjury = undefined;
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "injury",
      {
        rikishiId: r.id,
        heyaId: r.heyaId,
        shikona: r.shikona || r.name,
        status: "recovery",
      },
      { rikishiId: r.id, heyaId: r.heyaId }
    );
  }

  return updated;
}

function processInjuryRoll(
  world: WorldState,
  r: RikishiWithFatigue,
  builder: ImpactBuilder
): boolean {
  const seededRng = RNGRegistry.getSystemRNG(world, "health", `tick::${r.id}::${world.week}`);
  const fatigue = r.fatigue ?? 0;
  const result = rollWeeklyInjury({ rng: seededRng, rikishi: r, fatigue });

  if (result) {
    r.injured = true;
    r.injuryWeeksRemaining = result.weeksOut;
    r.currentInjury = {
      id: seededRng.uuid("IJ"),
      severity: result.severity,
      area: result.area,
      type: result.type,
      weeksOut: result.weeksOut,
      weekOccurred: world.week ?? 0,
    };
    // Welfare's serious-injury gates read injuryStatus.severity — without this
    // write every phase-rolled injury was invisible to compliance pressure.
    r.injuryStatus = {
      type: result.type,
      isInjured: true,
      severity: result.severity,
      location: result.area,
      weeksRemaining: result.weeksOut,
      weeksToHeal: result.weeksOut,
    };

    // Career derailment — serious injuries permanently shave the reachable
    // ceiling, compounding on recurrence (same mechanic as in-bout).
    if (result.severity === "serious" && r.potential) {
      const prior = r.potential.injuryDerailment ?? 1.0;
      const loss =
        SERIOUS_INJURY_DERAIL_MIN +
        seededRng.next() * (SERIOUS_INJURY_DERAIL_MAX - SERIOUS_INJURY_DERAIL_MIN);
      r.potential = {
        ...r.potential,
        injuryDerailment: Math.max(SERIOUS_INJURY_DERAIL_FLOOR, prior * (1 - loss)),
      };
    }

    builder.logEvent(
      "LIFECYCLE_EVENT",
      "injury",
      {
        rikishiId: r.id,
        heyaId: r.heyaId,
        shikona: r.shikona || r.name,
        status: "injury",
        severity: result.severity,
        reason: result.area,
        score: result.weeksOut,
      },
      { rikishiId: r.id, heyaId: r.heyaId }
    );

    // Post gomenfuda (apology notice) when a rikishi is injured before a basho
    // and will miss the upcoming tournament.
    if (world.cyclePhase === "pre_basho" || world.cyclePhase === "interim") {
      const heya = world.heyas.get(r.heyaId);
      if (heya) {
        const bashoName = world.competition.bashoName ?? "upcoming";
        const gomenfudaImpact = recordGomenfuda(world, heya, r, bashoName, "injury");
        builder.merge(gomenfudaImpact);
      }
    }

    return true;
  }

  return false;
}
