/**
 * src/engine/attendance/attendanceNarrative.ts
 * ============================================
 * Day-finalization adapter for the interactive/tick basho path: appends the
 * day's immutable crowd facts, then mints milestone / streak-end narrative
 * events for meaningful crossings only.
 *
 * Kept out of AttendanceService proper — the pure model never emits events,
 * so the fast simulator can finalize crowds without generating UI headlines.
 * This adapter is the production caller's narrative layer.
 */

import type { WorldState } from "@/engine/types/world";
import {
  ATTENDANCE_MILESTONE_HEADLINE_DAYS,
  ATTENDANCE_STREAK_END_HEADLINE_DAYS,
  ATTENDANCE_STREAK_END_MIN_DAYS,
} from "@/constants/engine/attendance";
import { appendAttendanceDay, detectStreakMilestone } from "@/engine/attendance/AttendanceService";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { rngForWorld } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";

/**
 * Finalize the current day's crowd and emit narrative for meaningful streak
 * events. Returns the world unchanged when no basho carries attendance.
 */
export function finalizeDayAttendanceWithNarrative(world: WorldState, day: number): WorldState {
  let currentWorld = world;
  const basho = currentWorld.competition.basho;
  if (!basho) return currentWorld;

  const before = basho.attendance;
  const prevSellout =
    before && before.days.length > 0
      ? before.days[before.days.length - 1].selloutStreakAfter
      : (before?.enteringSelloutStreakDays ?? 0);
  const prevFullHouse =
    before && before.days.length > 0
      ? before.days[before.days.length - 1].fullHouseStreakAfter
      : (before?.enteringFullHouseStreakDays ?? 0);
  const withCrowd = appendAttendanceDay(currentWorld, basho);
  currentWorld = {
    ...currentWorld,
    competition: { ...currentWorld.competition, basho: withCrowd },
  };

  // Milestone narrative — only configured crossings, never ordinary days.
  const entry = withCrowd.attendance?.days.find((d) => d.day === day);
  if (!entry) return currentWorld;

  const selloutMilestone = detectStreakMilestone(prevSellout, entry.selloutStreakAfter);
  const fullHouseMilestone = detectStreakMilestone(prevFullHouse, entry.fullHouseStreakAfter);
  const milestone = fullHouseMilestone ?? selloutMilestone;
  if (milestone !== undefined) {
    const templatePath = fullHouseMilestone
      ? "attendance.streak_milestone"
      : "attendance.sellout_milestone";
    const milestoneRng = rngForWorld(currentWorld, "attendance", `milestone-${day}`);
    const narrative = BardEngine.resolve(milestoneRng, templatePath, {
      STREAK: milestone,
    }).text;
    const milestoneImpact = createImpactBuilder("attendanceMilestone")
      .logEvent(
        "BASHO_STATUS",
        "basho",
        {
          status: "attendance_milestone",
          incident: fullHouseMilestone ? "full_house_streak" : "sellout_streak",
          day,
          score: milestone,
          narrative,
        },
        { importance: milestone >= ATTENDANCE_MILESTONE_HEADLINE_DAYS ? "headline" : "major" }
      )
      .build();
    currentWorld = resolveImpacts(currentWorld, [milestoneImpact]);
  }

  // Streak endings are narrative beats too — but only when the fallen
  // streak was meaningful, or every lukewarm basho would generate noise.
  const fullHouseEnded =
    prevFullHouse >= ATTENDANCE_STREAK_END_MIN_DAYS &&
    entry.fullHouseStreakAfter === 0 &&
    milestone === undefined;
  const selloutEnded =
    prevSellout >= ATTENDANCE_STREAK_END_MIN_DAYS &&
    entry.selloutStreakAfter === 0 &&
    milestone === undefined;
  if (fullHouseEnded || selloutEnded) {
    const fallen = fullHouseEnded ? prevFullHouse : prevSellout;
    const endRng = rngForWorld(currentWorld, "attendance", `streak-end-${day}`);
    const narrative = BardEngine.resolve(endRng, "attendance.streak_ended", {
      STREAK: fallen,
    }).text;
    const endImpact = createImpactBuilder("attendanceStreakEnd")
      .logEvent(
        "BASHO_STATUS",
        "basho",
        {
          status: "attendance_streak_ended",
          incident: fullHouseEnded ? "full_house_streak" : "sellout_streak",
          day,
          score: fallen,
          narrative,
        },
        { importance: fallen >= ATTENDANCE_STREAK_END_HEADLINE_DAYS ? "headline" : "major" }
      )
      .build();
    currentWorld = resolveImpacts(currentWorld, [endImpact]);
  }

  return currentWorld;
}
