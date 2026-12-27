/**
 * MinorIllnessService.ts — W AB7 seasonal minor illness.
 *
 * The fever-misses-training texture: bounded, seasonal, never dramatic.
 * While `minorIllness.weeksRemaining > 0` the rikishi's weekly training
 * stat growth is suspended (growth multiplier 0.0) — nothing else: no
 * kyujo, no bout effect, no condition-channel interaction.
 *
 * Incidence: per-rikishi weekly seeded roll, winter-weighted for the
 * Nov–Feb cold months. No stacking — injured, seriously-ill, or already
 * minorly-ill rikishi never contract.
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { rngForWorld } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  MINOR_ILLNESS_WEEKLY_CHANCE,
  MINOR_ILLNESS_WINTER_MULT,
} from "@/constants/engine/health";

const SEKITORI_DIVISIONS = new Set(["juryo", "makuuchi"]);
/** Basho-month winter band — November through February. */
const WINTER_MONTHS = new Set([11, 12, 1, 2]);
/** Cosmetic illness flavors — copy texture only, no mechanical difference. */
const ILLNESS_TYPES = ["cold", "fever", "influenza"] as const;

/** Weekly contraction chance for a civil month — pure, exported for the
 *  multiplier-application contract test. */
export function minorIllnessWeeklyChance(month: number): number {
  return WINTER_MONTHS.has(month)
    ? MINOR_ILLNESS_WEEKLY_CHANCE * MINOR_ILLNESS_WINTER_MULT
    : MINOR_ILLNESS_WEEKLY_CHANCE;
}

/**
 * Weekly minor-illness tick for one rikishi — mutates the caller's shallow
 * clone (the health phase's diff-patch writer propagates reassignments,
 * including the explicit-undefined expiry clear). Returns whether anything
 * changed.
 *
 * Media discipline: exactly one note per onset, and only for sekitori
 * contracting inside the pre-basho window — the "will he be fit for day 1"
 * texture. Lower-division and off-season cases are silent.
 */
export function tickMinorIllness(
  world: WorldState,
  r: Rikishi,
  builder: ImpactBuilder
): boolean {
  if (r.isRetired || r.deceased) return false;

  if (r.minorIllness) {
    if (r.minorIllness.weeksRemaining <= 1) {
      r.minorIllness = undefined;
    } else {
      r.minorIllness = { ...r.minorIllness, weeksRemaining: r.minorIllness.weeksRemaining - 1 };
    }
    return true;
  }

  // No stacking — injury absence and serious illness preclude the minor roll.
  if (r.injured || r.seriousIllness) return false;

  const month = world.calendar?.month ?? 1;
  const rng = rngForWorld(world, "health", `minorIllness::${r.id}::${world.week}`);
  if (rng.next() >= minorIllnessWeeklyChance(month)) return false;

  const type = ILLNESS_TYPES[rng.int(0, ILLNESS_TYPES.length - 1)];
  const weeksRemaining = rng.int(1, 2);
  r.minorIllness = {
    type,
    weeksRemaining,
    onsetYear: world.year,
    onsetMonth: month,
  };

  if (SEKITORI_DIVISIONS.has(r.division) && world.cyclePhase === "pre_basho") {
    const mediaRng = rngForWorld(world, "media", `minorIllness::${r.id}::${world.week}`);
    const res = BardEngine.resolve(mediaRng, "media.keiko.illness", {
      SHIKONA: r.shikona,
    });
    if (res.text) {
      const line: PbpLine = {
        text: res.text,
        id: `minor-illness-${r.id}-${world.week}`,
        phase: "post_bout",
        tags: ["minor_illness"],
      };
      builder.logEvent(
        "MEDICAL_REPORT",
        "injury",
        {
          status: "minor_illness",
          incident: "Minor Illness",
          narrative: [line],
        },
        { heyaId: r.heyaId, rikishiId: r.id, importance: "minor" }
      );
    }
  }
  return true;
}
