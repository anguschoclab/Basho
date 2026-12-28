/**
 * foreignTrainees.ts — W AB5 foreign-slot trainee queue mechanics.
 *
 * Real sumo: one foreigner per stable on the banzuke (post-2010 rule,
 * binding at the shindeshi kensa debut examination). A stable may still
 * sign a foreign recruit while the slot is occupied — he waits as a
 * trainee, unregistered, until the incumbent retires. Asahifuji spent
 * years as a trainee behind Isegahama's occupied slot before his record
 * rise; some trainees wait years and give up entirely.
 *
 * Two scans:
 * - scanTraineeSlotClearing (weekly, recruitment phase): when a stable's
 *   foreign usage drops below the limit — retirement, transfer, whatever
 *   the cause, the mechanism is cause-agnostic — the longest-waiting
 *   trainee registers. Waits of TRAINEE_MEDIA_WAIT_YEARS+ earn the media
 *   texture because the long wait IS the story.
 * - processTraineeDepartures (yearly boundary): trainees waiting past
 *   TRAINEE_DEPARTURE_YEARS face a seeded annual give-up roll; departure
 *   funnels through the canonical retirement removal so roster/booking
 *   cleanup stays exact.
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { rngForWorld } from "@/engine/core/rng";
import { getRikishi } from "@/engine/core/queries";
import { getForeignCountInHeya } from "@/engine/generation/talentPoolReads";
import { retireRikishiFully } from "@/engine/lifecycle/processRetirements";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  FOREIGN_RIKISHI_LIMIT_PER_HEYA,
  TRAINEE_DEPARTURE_YEARS,
  TRAINEE_DEPARTURE_BASE,
  TRAINEE_OTHER_SPORT_CHANCE,
} from "@/constants/engine/recruitment";

/** DF9 — the real-world dropout destinations, weighted by plausibility. */
const OTHER_SPORTS = ["pro wrestling", "pro wrestling", "MMA", "judo", "american football"];

/** Waits at least this long are newsworthy — the Asahifuji texture. */
const TRAINEE_MEDIA_WAIT_YEARS = 2;

function traineesByHeya(world: WorldState): Map<string, Rikishi[]> {
  const out = new Map<string, Rikishi[]>();
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (!r || r.isTrainee !== true) continue;
    const list = out.get(r.heyaId) ?? [];
    list.push(r);
    out.set(r.heyaId, list);
  }
  // Longest-waiting first; stable tiebreak by id for determinism.
  for (const list of out.values()) {
    list.sort((a, b) => (a.traineeSinceYear ?? 0) - (b.traineeSinceYear ?? 0) || a.id.localeCompare(b.id));
  }
  return out;
}

export function scanTraineeSlotClearing(world: WorldState, builder: ImpactBuilder): void {
  const rng = rngForWorld(world, "recruitment", `trainee_clear_${world.year}_${world.week}`);
  for (const [heyaId, trainees] of traineesByHeya(world)) {
    if (trainees.length === 0) continue;
    // The count read already excludes trainees — it measures registered
    // foreigners only. Clearing one trainee raises usage by one, so with
    // the canonical single-slot limit at most one clears per stable.
    if (getForeignCountInHeya(world, heyaId) >= FOREIGN_RIKISHI_LIMIT_PER_HEYA) continue;
    const trainee = trainees[0];
    const waitYears = world.year - (trainee.traineeSinceYear ?? world.year);
    // Deletion-by-explicit-undefined: entity patches clear by writing the
    // key explicitly, never by omission.
    builder.updateRikishi(trainee.id, {
      isTrainee: undefined,
      traineeSinceYear: undefined,
    } as Partial<Rikishi>);
    if (waitYears >= TRAINEE_MEDIA_WAIT_YEARS) {
      const res = BardEngine.resolve(rng, "media.signing.trainee_debut", {
        SHIKONA: trainee.shikona,
        YEARS: String(waitYears),
      });
      if (res.text) {
        builder.logEvent(
          "RECRUIT_DISCOVERED",
          "media",
          {
            status: "trainee_debut",
            rikishiId: trainee.id,
            heyaId,
            waitYears,
            narrative: [
              { text: res.text, id: res.id, phase: "post_bout" as const, tags: ["signing" as const] },
            ],
          },
          { heyaId, rikishiId: trainee.id, importance: "notable" }
        );
      }
    }
  }
}

export function processTraineeDepartures(world: WorldState, builder: ImpactBuilder): void {
  const rng = rngForWorld(world, "recruitment", `trainee_departure_${world.year}_${world.week}`);
  for (const [, trainees] of traineesByHeya(world)) {
    for (const trainee of trainees) {
      const waitYears = world.year - (trainee.traineeSinceYear ?? world.year);
      if (waitYears < TRAINEE_DEPARTURE_YEARS) continue;
      if (!rng.bool(TRAINEE_DEPARTURE_BASE)) continue;
      // He gave up waiting. The canonical removal path keeps roster cleanup
      // exact; the media note is small because the story is small.
      // DF9 — a seeded share leave for another combat sport (the real-world
      // pipeline out of sumo's lower rungs) rather than vanishing quietly.
      const otherSport = rng.bool(TRAINEE_OTHER_SPORT_CHANCE)
        ? OTHER_SPORTS[Math.floor(rng.next() * OTHER_SPORTS.length)]
        : undefined;
      const text = otherSport
        ? BardEngine.resolve(rng, "media.interim_texture.trainee_other_sport", {
            SHIKONA: trainee.shikona,
            SPORT: otherSport,
          }).text ||
          `${trainee.shikona} gave up waiting for a foreign slot and left for ${otherSport}.`
        : `${trainee.shikona} gave up waiting for a foreign slot and left the sport after ${waitYears} years as a trainee.`;
      builder.logEvent(
        "RECRUIT_DISCOVERED",
        "media",
        {
          status: "trainee_departure",
          rikishiId: trainee.id,
          heyaId: trainee.heyaId,
          waitYears,
          destination: otherSport,
          narrative: [
            {
              text,
              id: `trainee-departure-${trainee.id}`,
              phase: "post_bout" as const,
              tags: ["signing" as const],
            },
          ],
        },
        { heyaId: trainee.heyaId, rikishiId: trainee.id, importance: "minor" }
      );
      retireRikishiFully(world, trainee, "Left the sport (foreign trainee departure)", builder);
    }
  }
}
