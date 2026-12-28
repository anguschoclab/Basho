/**
 * phase01_week_recruitment.ts — Pipeline Phase: Recruitment & Talent Pool.
 * Close/Open recruitment windows, automate NPC recruitment, maintain talent pool.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { createImpactBuilder, worldWithQueuedFields } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import * as talentpool from "@/engine/generation/TalentPoolService";
import { assignMentor } from "@/engine/legacy/lineage";
import { rngFromSeed } from "@/engine/core/rng";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import {
  INTERIM_DURATION_DAYS,
  RECRUITMENT_WINDOW_CLOSES_WEEKS,
} from "@/constants/engine/recruitmentExtended";
import { DAYS_PER_WEEK } from "@/constants/engine/calendar";
import { getHeya, getRikishi } from "@/engine/core/queries";
import {
  computeReplacementGap,
  allocateVacancies,
  isPopulationCatastrophic,
  computeRescueVacancies,
} from "@/engine/generation/RecruitmentController";
import { scanTraineeSlotClearing } from "@/engine/recruitment/foreignTrainees";

export function phase01_week_recruitment(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_recruitment");

  // 1. Window Closing
  const rw = world.runtime.recruitmentWindow;
  if (rw?.isOpen && world.week >= rw.closesAtWeek) {
    builder.updateRuntime({ recruitmentWindow: { ...rw, isOpen: false } });
    if (world.playerHeyaId) {
      builder.logEvent(
        "RECRUIT_DISCOVERED",
        "narrative",
        {
          rikishiId: world.playerHeyaId,
          heyaId: world.playerHeyaId,
          status: "window_closed",
          day: world.week,
        },
        { heyaId: world.playerHeyaId }
      );
    }
  }

  // 3. Mid-Interim Openings
  if (world.cyclePhase === "interim") {
    const elapsedWeeks = Math.floor(
      (INTERIM_DURATION_DAYS - (world.runtime.interimDaysRemaining ?? 0)) / DAYS_PER_WEEK
    );
    if (elapsedWeeks === 3 && !world.runtime.recruitmentWindow?.isOpen) {
      const playerHeya = world.playerHeyaId ? getHeya(world, world.playerHeyaId) : null;

      if (playerHeya && playerHeya.welfareState?.complianceState !== "sanctioned") {
        builder.updateRuntime({
          recruitmentWindow: {
            openedAtWeek: world.week,
            closesAtWeek: world.week + RECRUITMENT_WINDOW_CLOSES_WEEKS,
            vacancies: 0,
            isOpen: true,
            phase: "mid_interim",
          },
        });
        builder.logEvent(
          "RECRUIT_DISCOVERED",
          "narrative",
          {
            rikishiId: playerHeya.id,
            heyaId: playerHeya.id,
            status: "window_opened",
            day: world.week,
            incident: "mid_interim",
          },
          { heyaId: playerHeya.id }
        );
      }
    }
  }

  // 4. NPC catastrophic backfill — L4A organic/backfill separation. The
  // system backstop fires ONLY under catastrophic demographic conditions:
  //   (a) global population strictly below 90% of the live target — the
  //       gap controller allocates league-wide as before; and/or
  //   (b) any stable below the 6-rikishi rescue floor — local catastrophe,
  //       rescued regardless of global health.
  // Everything else is organic recruitment (monthly NPC tick) governed by
  // each stable's own bid policy — the pre-L4A inversion where the weekly
  // controller force-fed every headroom heya every week is extinct.
  const backfillVacancies: Record<string, number> = {};
  if (isPopulationCatastrophic(world)) {
    const gap = computeReplacementGap(world);
    if (gap > 0) {
      for (const [heyaId, count] of Object.entries(allocateVacancies(world, gap))) {
        backfillVacancies[heyaId] = count;
      }
    }
  }
  for (const [heyaId, rescueCount] of Object.entries(computeRescueVacancies(world))) {
    backfillVacancies[heyaId] = Math.max(backfillVacancies[heyaId] ?? 0, rescueCount);
  }
  if (Object.keys(backfillVacancies).length > 0) {
    // System backfill: these vacancies are the catastrophic backstop, not an
    // organic recruiting decision — bypass per-heya bid policies so a
    // collapsing population or a skeleton roster is never hostage to a
    // "don't recruit" stance. Organic paths (monthly NPC tick) honor them.
    builder.merge(
      talentpool.fillVacanciesForNPCWithBidding(world, backfillVacancies, { systemBackfill: true })
    );
  }

  // 5. Finalize signed candidates into full Rikishi — run against the world
  // composed with everything queued so far: finalize emits a whole-field
  // `talentPool` write, and worldFields merge is last-wins, so a base-derived
  // snapshot would revert candidates the NPC fill just consumed (pool zombies).
  builder.merge(talentpool.finalizeSignedCandidates(worldWithQueuedFields(world, builder)));

  // 6. Auto-assign mentors to newly recruited rikishi
  // Note: we look at CURRENT world state, but changes will be captured in impacts
  for (const heya of world.heyas.values()) {
    const potentialMentors: string[] = [];
    const juniorsWithoutMentors: Rikishi[] = [];

    for (const id of [...new Set(heya.rikishiIds ?? [])]) {
      const r = getRikishi(world, id);
      if (r) {
        if (isSekitoriDivision(r.division) || r.stats.experience > 50) {
          potentialMentors.push(r.id);
        }
        if (!r.mentorId && r.stats.experience < 30) {
          juniorsWithoutMentors.push(r);
        }
      }
    }

    for (const junior of juniorsWithoutMentors) {
      if (!junior) continue;
      if (potentialMentors.length > 0) {
        const rng = rngFromSeed(world.seed, "lineage", `mentor-${junior.id}`);
        const mentorId = potentialMentors[Math.floor(rng.next() * potentialMentors.length)];
        if (mentorId !== junior.id) {
          const mentorResult = assignMentor(world, junior.id, mentorId);
          if (mentorResult.ok && mentorResult.impact) {
            builder.merge(mentorResult.impact);
            builder.logEvent(
              "LIFECYCLE_EVENT",
              "narrative",
              {
                rikishiId: junior.id,
                heyaId: heya.id,
                status: "mentor_assigned",
                mentorId: mentorId,
              },
              { rikishiId: junior.id, heyaId: heya.id }
            );
          }
        }
      }
    }
  }

  // W AB5 — foreign-slot trainees: a freed slot registers the longest-waiting
  // trainee. Cause-agnostic by design — retirement, transfer, whatever dropped
  // the usage count is invisible here by construction.
  scanTraineeSlotClearing(world, builder);

  return builder.build();
}
