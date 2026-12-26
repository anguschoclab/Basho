/**
 * phase01_basho_npc_tactics.ts
 * ============================
 * Pipeline Phase (Daily during active_basho) — NPC mid-basho tactics.
 *
 * Runs BEFORE phase01_basho_bouts inside the `active_basho` block of
 * tickDaily, so it executes under both advanceOneDay and advanceDaysFast
 * (the daily-micro gate does not cover it).
 *
 * Responsibilities:
 *   1. Day-of kyujo calls — an injured NPC rikishi scheduled to fight today
 *      may be withdrawn by the oyakata. Player rikishi are never touched.
 *   2. Basho posture — a banded per-heya stance (conservative/standard/
 *      aggressive) written to world.training?.bashoNpcPosture and consumed by
 *      chooseNpcSideTactic during bout resolution.
 *
 * Determinism: all randomized edges use seeded RNG streams keyed by
 * bashoId + day + rikishiId.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { Id } from "@/engine/types/common";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import { createImpactBuilder, ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { getRikishi } from "@/engine/core/queries";
import { rngFromSeed } from "@/engine/core/rng";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { RETIREMENT_INJURY_WEEKS_THRESHOLD } from "@/constants/engine/career";

type BashoPosture = "conservative" | "standard" | "aggressive";

const NPC_KYUJO_LABEL = "npc_basho_kyujo";

/** Win total that secures kachi-koshi; losses >= this is make-koshi. */
const KACHI_KOSHI_WINS = 8;
const MAKE_KOSHI_LOSSES = 8;

function oyakataFor(world: WorldState, heyaId: Id): Oyakata | undefined {
  const heya = world.heyas.get(heyaId);
  return heya?.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
}

/** Compute a banded basho posture for one NPC stable. */
export function computeBashoPosture(world: WorldState, heyaId: Id, entrantIds: Id[]): BashoPosture {
  const oyakata = oyakataFor(world, heyaId);
  const archetype = oyakata?.archetype ?? "strategist";
  const traits = oyakata?.traits;
  const basho = world.competition.basho;

  const entrants: Rikishi[] = [];
  let injured = 0;
  for (let i = 0; i < entrantIds.length; i++) {
    const r = getRikishi(world, entrantIds[i]);
    if (r) {
      entrants.push(r);
      if (r.injured || r.isKyujo) {
        injured++;
      }
    }
  }
  const injuryRatio = entrants.length ? injured / entrants.length : 0;

  // Conservative: welfare-first archetypes or a battered roster.
  if (
    archetype === "nurturer" ||
    archetype === "strict" ||
    (traits?.welfareSensitivity ?? 0.5) >= 0.7 ||
    injuryRatio >= 0.4
  ) {
    return "conservative";
  }

  // Aggressive: hard-driving archetypes, or late-basho contenders.
  if (archetype === "tyrant" || archetype === "gambler" || (traits?.riskTolerance ?? 0.5) >= 0.75) {
    return "aggressive";
  }
  if (basho && basho.day >= 13) {
    const leaderWinsByDivision = new Map<string, number>();
    for (const [rikishiId, rec] of basho.standings) {
      const division = getRikishi(world, rikishiId)?.division;
      if (!division) continue;
      leaderWinsByDivision.set(
        division,
        Math.max(leaderWinsByDivision.get(division) ?? 0, rec.wins)
      );
    }
    const contender = entrants.some((r) => {
      const rec = basho.standings.get(r.id);
      const maxWins = leaderWinsByDivision.get(r.division) ?? 0;
      return rec && maxWins > 0 && rec.wins >= maxWins - 1;
    });
    if (contender) return "aggressive";
  }

  return "standard";
}

/**
 * Day-of kyujo evaluation for one injured rikishi. Returns true when the
 * oyakata withdraws them before today's bout.
 */
export function shouldWithdrawInjuredToday(
  world: WorldState,
  rikishi: Rikishi,
  oyakata: Oyakata | undefined,
  posture: BashoPosture
): boolean {
  const basho = world.competition.basho;
  if (!basho) return false;

  const severity = rikishi.injuryStatus?.severity ?? (rikishi.injured ? "moderate" : "none");
  if (severity === "none") return false;

  const record = basho.standings.get(rikishi.id) ?? { wins: 0, losses: 0 };
  const recordDecided = record.wins >= KACHI_KOSHI_WINS || record.losses >= MAKE_KOSHI_LOSSES;
  const compassion = oyakata?.traits?.welfareSensitivity ?? 0.5;
  const archetype = oyakata?.archetype ?? "strategist";

  // Serious injuries always withdraw — real stables don't risk them.
  if (severity === "serious") return true;

  if (severity === "moderate") {
    if (compassion >= 0.6 || archetype === "nurturer") return true;
    // Conservative stables rest moderates — but hard drivers (tyrant/gambler)
    // fight through while the record is still live.
    const hardDriver = archetype === "tyrant" || archetype === "gambler";
    if (posture === "conservative" && !hardDriver) return true;
    if (archetype === "strict") return true;
    // Already make-koshi or safely kk: nothing to gain, rest them.
    if (recordDecided) return true;
    // Senshuraku rest: final days with nothing decided by welfare-minded stables.
    if (basho.day >= 14 && archetype !== "tyrant" && compassion >= 0.5) return true;
    return false;
  }

  // Minor injuries: a confirmed make-koshi ends the cost-benefit regardless
  // of the day — real stables stop risking aggravation once the record is
  // lost (the day-13 gate left the withdrawal path dead in practice, part
  // of why measured fusensho rates sat at 0.04–0.13% of bouts).
  if (record.losses >= MAKE_KOSHI_LOSSES) return true;
  if (posture === "conservative" && recordDecided) return true;

  return false;
}

export function phase01_basho_npc_tactics(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_basho_npc_tactics");
  if (world.cyclePhase !== "active_basho") return builder.build();
  const basho = world.competition.basho;
  if (!basho) return builder.build();

  evaluateNpcMorningKyujo(world, builder);
  return builder.build();
}

/**
 * The NPC day-of morning evaluation, shared with `resolveMorningOfDay`
 * (the interactive basho path never runs this phase — `advanceBashoDay`
 * must invoke the same evaluation or NPC withdrawals and postures would
 * diverge between interactive and batch play). Idempotent: re-running the
 * same day skips already-kyujo rikishi and re-rolls identical seeds.
 *
 *   1. Per-heya basho posture (conservative/standard/aggressive).
 *   2. Day-of kyujo calls — the withdraw/compete matrix per injured NPC
 *      entrant. Injured rikishi who stay entered fight with penalties.
 */
export function evaluateNpcMorningKyujo(world: WorldState, builder: ImpactBuilder): void {
  const basho = world.competition.basho;
  if (!basho) return;

  // Heyas with entrants fighting today.
  const todays = (basho.matches ?? []).filter((m) => m.day === basho.day && !m.result);
  const entrantsByHeya = new Map<Id, Id[]>();
  for (const m of todays) {
    for (const rid of [m.eastRikishiId, m.westRikishiId]) {
      const r = getRikishi(world, rid);
      if (!r?.heyaId) continue;
      const list = entrantsByHeya.get(r.heyaId) ?? [];
      list.push(rid);
      entrantsByHeya.set(r.heyaId, list);
    }
  }

  const postures: Record<Id, BashoPosture> = { ...(world.training?.bashoNpcPosture ?? {}) };
  const playerHeyaId = world.playerHeyaId;

  for (const [heyaId, entrants] of entrantsByHeya) {
    if (heyaId === playerHeyaId) continue;

    const oyakata = oyakataFor(world, heyaId);
    const posture = computeBashoPosture(world, heyaId, entrants);
    postures[heyaId] = posture;

    // Day-of kyujo calls for entrants hurt before their bout.
    for (const rid of entrants) {
      const r = getRikishi(world, rid);
      if (!r || r.isKyujo || r.isRetired) continue;
      if (!r.injured && !r.injuryStatus?.isInjured) continue;

      if (!shouldWithdrawInjuredToday(world, r, oyakata, posture)) continue;

      // Deterministic confirmation gate for borderline moderate cases — the
      // stream is keyed per rikishi+day so rerunning the day can't flip it.
      const severity = r.injuryStatus?.severity ?? "moderate";
      const certSeverity = severity === "none" ? "moderate" : severity;
      if (severity === "moderate") {
        const rng = rngFromSeed(
          `${world.seed}:${basho.id ?? "basho"}:d${basho.day}:${rid}`,
          "ai",
          NPC_KYUJO_LABEL
        );
        const record = basho.standings.get(rid) ?? { wins: 0, losses: 0 };
        const decided = record.wins >= KACHI_KOSHI_WINS || record.losses >= MAKE_KOSHI_LOSSES;
        if (!decided && posture !== "conservative" && rng.next() < 0.15) continue;
      }

      builder.updateRikishi(rid, {
        isKyujo: true,
        kyujoReason: "injury",
        medicalCertificate: {
          injury: r.injuryStatus?.type ?? "unknown",
          severity: certSeverity,
          treatmentWeeks: r.injuryWeeksRemaining,
          submittedDate: world.calendar?.currentWeek ?? world.week,
        },
      });
      builder.logEvent(
        "MEDICAL_REPORT",
        "injury",
        {
          rikishiId: rid,
          heyaId,
          bashoDay: basho.day,
          severity: certSeverity,
          posture,
        },
        { heyaId, rikishiId: rid, importance: "minor" }
      );
    }
  }

  evaluateMidBashoIntaiAnnouncements(world, builder, playerHeyaId);

  builder.updateTraining({ bashoNpcPosture: postures });
}

/** Earliest basho day an intai announcement plausibly lands (needs the
 *  make-koshi to be real — real announcements cluster days 10-14). */
const MID_BASHO_INTAI_MIN_DAY = 10;
/** Youngest age at which a sekitori pulls the plug mid-basho on a lost record. */
const MID_BASHO_INTAI_MIN_AGE = 30;

/**
 * Mid-basho intai announcements (P1) — real stables don't wait for the
 * post-basho batch to announce a done career. Two day-of triggers:
 *
 *   (a) Career-ending injury — the medical certificate is in; the announcement
 *       follows the withdrawal by a day or two, not the basho by a week.
 *   (b) An aging sekitori already make-koshi late in the meet — he pulls the
 *       plug rather than fight out a dead tournament (Kisenosato pattern).
 *
 * The announcement is a feed event + `pendingIntaiReason` flag only — roster
 * resolution (ceremony, records, vacancies) stays in the post-basho batch,
 * which honors the flagged reason unconditionally.
 */
function evaluateMidBashoIntaiAnnouncements(
  world: WorldState,
  builder: ImpactBuilder,
  playerHeyaId: Id | undefined
): void {
  const basho = world.competition.basho;
  if (!basho) return;

  for (const [rid, standing] of basho.standings) {
    const r = getRikishi(world, rid);
    if (!r || r.isRetired || r.pendingIntaiReason) continue;
    if (r.heyaId === playerHeyaId) continue;

    const careerEnding =
      (r.injured || r.injuryStatus?.isInjured) &&
      r.injuryStatus?.severity === "serious" &&
      (r.injuryWeeksRemaining ?? 0) > RETIREMENT_INJURY_WEEKS_THRESHOLD;

    let reason: string | null = null;
    if (careerEnding) {
      reason = "Career-Ending Injury";
    } else if (
      basho.day >= MID_BASHO_INTAI_MIN_DAY &&
      (standing?.losses ?? 0) >= MAKE_KOSHI_LOSSES &&
      (r.division === "makuuchi" || r.division === "juryo") &&
      world.year - r.birthYear >= MID_BASHO_INTAI_MIN_AGE
    ) {
      // The same deterministic retirement evaluation the post-basho batch runs —
      // only rikishi the engine would actually retire get to announce.
      reason = checkRetirement(r, world.year, world.seed, world.dayIndexGlobal ?? 0);
    }
    if (!reason) continue;

    builder.updateRikishi(rid, {
      pendingIntaiReason: reason,
      isKyujo: true,
      kyujoReason: "intai",
    });
    builder.logEvent(
      "BASHO_STATUS",
      "narrative",
      {
        status: "intai_announced",
        shikona: r.shikona,
        rikishiId: rid,
        incident: "Intai Announcement",
        day: basho.day,
        reason,
        narrative: [
          {
            text: `${r.shikona} announced his retirement (intai) on day ${basho.day} — ${reason}.`,
            id: `intai-${rid}-${basho.id ?? world.year}`,
            phase: "post_bout" as const,
            tags: ["retirement", "basho"] as const,
          },
        ],
      },
      { rikishiId: rid, heyaId: r.heyaId, importance: "major" }
    );
  }
}
