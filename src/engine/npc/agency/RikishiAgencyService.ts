/**
 * RikishiAgencyService.ts — WS4 rikishi-level agency.
 *
 * Rikishi are actors: this module derives a weekly disposition from real,
 * visible state (motivation, stress, momentum, mentorship, deny/grant
 * history), generates threshold-crossed requests, and escalates ignored
 * unrest into incidents via canonical paths (reportScandal / welfare risk).
 * Pure + deterministic — callers commit via ImpactBuilder.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type {
  RikishiAgencyState,
  RikishiRequest,
  RikishiRequestType,
} from "@/engine/npc/agency/types";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { clamp } from "@/engine/utils/math";
import {
  REQUEST_COOLDOWN_WEEKS,
  REST_FATIGUE_THRESHOLD,
  INTENSITY_MOTIVATION_THRESHOLD,
  INTENSITY_FATIGUE_MAX,
  TRANSFER_SATISFACTION_MAX,
  TRANSFER_RESTLESSNESS_THRESHOLD,
  RETIREMENT_AGE_MIN,
  RETIREMENT_SATISFACTION_MAX,
  MENTOR_MAX_AGE,
  DISPUTE_MOMENTUM_MAX,
  DISPUTE_RESTLESSNESS_THRESHOLD,
  INCIDENT_RESTLESSNESS_THRESHOLD,
  INCIDENT_STRESS_THRESHOLD,
  FORM_STRESS_LOSS_THRESHOLD,
  FORM_STRESS_WIN_THRESHOLD,
  FORM_STRESS_MAX_DELTA,
  SATISFACTION_MOMENTUM_SCALE,
} from "@/constants/engine/rikishiAgency";
import { getEarlyShikonaMotivationBoost } from "@/engine/generation/FightingNameEarly";
import { canonicalMomentum } from "@/engine/utils/momentum";

export { REQUEST_COOLDOWN_WEEKS };

/** Fold visible rikishi state into a banded disposition. Pure + deterministic. */
export function deriveDisposition(world: WorldState, r: Rikishi): RikishiAgencyState {
  const prev = r.agency;
  const motivation = (r.motivation ?? 50) + getEarlyShikonaMotivationBoost(r);
  const stress = r.behavior?.stress ?? 0;
  const momentum = canonicalMomentum(r.momentum);
  const granted = prev?.grantedCount ?? 0;

  // D23 — forgiveness decay: deniedCount is memory of RECENT treatment, not
  // a permanent record. Each weekly evaluation with no fresh denial (same-week
  // denials exempt; idempotent within a week via lastEvaluatedWeek) sheds one
  // remembered denial. The sanction-trap anatomy showed the permanent
  // denied × 12 restlessness floor kept the transfer-denial loop
  // self-sustaining no matter how thoroughly a stable reformed — remediation
  // was never rewarded. Ongoing mistreatment still feeds the incident machine
  // through the live stress coupling; only the eternal memory is removed.
  const week = world.week ?? world.calendar?.currentWeek ?? 0;
  const rawDenied = prev?.deniedCount ?? 0;
  const alreadyEvaluatedThisWeek = prev?.lastEvaluatedWeek === week;
  const deniedThisWeek = prev?.lastDeniedWeek != null && week - prev.lastDeniedWeek < 1;
  const denied =
    rawDenied > 0 && !alreadyEvaluatedThisWeek && !deniedThisWeek
      ? rawDenied - 1
      : rawDenied;

  const satisfaction = clamp(
    Math.round(
      50 +
        (motivation - 50) * 0.5 -
        Math.max(0, stress - 30) * 0.6 +
        momentum * SATISFACTION_MOMENTUM_SCALE +
        (r.mentorId ? 8 : 0) -
        denied * 6 +
        granted * 4
    ),
    0,
    100
  );
  const restlessness = clamp(
    Math.round(stress * 0.45 + (100 - satisfaction) * 0.4 + denied * 12),
    0,
    100
  );
  const loyaltyBand =
    satisfaction >= 65
      ? "loyal"
      : satisfaction >= 45
        ? "wavering"
        : satisfaction >= 25
          ? "restless"
          : "discontent";

  return {
    satisfaction,
    restlessness,
    loyaltyBand,
    deniedCount: denied,
    grantedCount: granted,
    lastRequestWeek: prev?.lastRequestWeek,
    lastEvaluatedWeek: world.week ?? world.calendar?.currentWeek,
    lastDeniedWeek: prev?.lastDeniedWeek,
  };
}

/**
 * W4 — form-driven weekly stress: the vestigial stress system's natural
 * source AND sink. Losing form accrues scaled by depth, winning form
 * relieves, the 45–55 deadband keeps the median rikishi flat, and the whole
 * dynamic freezes while kyujo (injury time is form-neutral — the denial/
 * grant/incident channels still move stress during absence). Pure and
 * deterministic; the caller applies the once-weekly guard and writes
 * minimal-patch. Relief-on-wins is what makes stress mean-reverting
 * instead of a second ratchet: a rikishi whose form turns heals no matter
 * how the stress was acquired.
 */
export function nextFormStress(r: Rikishi): number {
  const current = r.behavior?.stress ?? 0;
  if (r.isKyujo) return current;
  // Momentum's steady-state domain is the [-5, +5] integrator band
  // (MOMENTUM_MIN/MAX; the basho-end update steps +-1-2 per tournament).
  // Genesis initializes 50 and descends into the band over the first basho —
  // high transient values read as maximal relief, a benign no-op against the
  // clamp since fresh rikishi carry no stress overhang.
  const momentum = r.momentum ?? 0;
  let delta = 0;
  if (momentum <= FORM_STRESS_LOSS_THRESHOLD) {
    // -2/-3 -> +1, -4/-5 -> +2: deep losing integration accrues fastest
    delta = Math.min(FORM_STRESS_MAX_DELTA, Math.ceil((Math.abs(momentum) - 1) / 2));
  } else if (momentum >= FORM_STRESS_WIN_THRESHOLD) {
    delta = -Math.min(FORM_STRESS_MAX_DELTA, Math.ceil((momentum - 1) / 2));
  }
  return clamp(current + delta, 0, 100);
}

/** Deterministic request rules — (condition, type, banded reason). */
const REQUEST_RULES: Array<{
  type: RikishiRequestType;
  reason: string;
  when: (r: Rikishi, d: RikishiAgencyState, world: WorldState) => boolean;
}> = [
  {
    type: "request_rest",
    reason: "fatigue",
    when: (r) => (r.fatigue ?? 0) >= REST_FATIGUE_THRESHOLD,
  },
  {
    type: "seek_transfer",
    reason: "discontent",
    when: (_r, d) =>
      d.loyaltyBand === "discontent" && d.restlessness >= TRANSFER_RESTLESSNESS_THRESHOLD,
  },
  {
    type: "seek_transfer",
    reason: "low_satisfaction",
    when: (_r, d) => d.satisfaction <= TRANSFER_SATISFACTION_MAX && d.restlessness >= 55,
  },
  {
    type: "retirement_consideration",
    reason: "career_wind_down",
    // Age truth is world.year - birthYear engine-wide. The pre-cleanup rule
    // read r.age — a derived artifact populated at genesis/intake and mirrored
    // annually, but unreliable for mid-year construction paths, stale up to a
    // year intra-year, and absent in non-canonical pipelines. Canonical
    // computation at point of use removes the dependency entirely.
    when: (r, d, world) =>
      world.year - (r.birthYear ?? world.year) >= RETIREMENT_AGE_MIN &&
      d.satisfaction <= RETIREMENT_SATISFACTION_MAX,
  },
  {
    type: "request_intensity",
    reason: "high_motivation",
    when: (r) =>
      (r.motivation ?? 0) >= INTENSITY_MOTIVATION_THRESHOLD &&
      (r.fatigue ?? 0) <= INTENSITY_FATIGUE_MAX,
  },
  {
    type: "tactic_dispute",
    reason: "losing_streak",
    when: (r, d) =>
      canonicalMomentum(r.momentum) <= DISPUTE_MOMENTUM_MAX &&
      d.restlessness >= DISPUTE_RESTLESSNESS_THRESHOLD,
  },
  {
    type: "mentor_request",
    reason: "development",
    when: (r, d, world) =>
      !r.mentorId &&
      !RANK_HIERARCHY[r.rank]?.isSekitori &&
      world.year - r.birthYear <= MENTOR_MAX_AGE &&
      d.satisfaction >= 40,
  },
];

/** Membership key for a pending request — one (rikishi, type) pair per key. */
export function pendingRequestKey(q: Pick<RikishiRequest, "rikishiId" | "type">): string {
  return `${q.rikishiId}:${q.type}`;
}

/**
 * New requests this rikishi raises this week. Threshold crossing + cooldown +
 * no duplicate pending type. Deterministic (no rng).
 *
 * `pendingKeys` is a caller-maintained Set of pendingRequestKey() covering all
 * requests already pending plus every request generated earlier this pass —
 * the caller adds the returned requests' keys so later rikishi see them.
 */
export function generateRequests(
  world: WorldState,
  r: Rikishi,
  disposition: RikishiAgencyState,
  pendingKeys: ReadonlySet<string>
): RikishiRequest[] {
  const week = world.week ?? world.calendar?.currentWeek ?? 0;
  if (
    disposition.lastRequestWeek != null &&
    week - disposition.lastRequestWeek < REQUEST_COOLDOWN_WEEKS
  ) {
    return [];
  }
  const out: RikishiRequest[] = [];
  for (const rule of REQUEST_RULES) {
    if (pendingKeys.has(`${r.id}:${rule.type}`)) continue;
    // Two rules can share a type (e.g. seek_transfer: discontent +
    // low_satisfaction) — `out` must be consulted too or both fire in one
    // call and mint the same deterministic id `${r.id}-${type}-w${week}`.
    if (out.some((q) => q.type === rule.type)) continue;
    if (!rule.when(r, disposition, world)) continue;
    out.push({
      id: `${r.id}-${rule.type}-w${week}`,
      rikishiId: r.id,
      heyaId: r.heyaId,
      type: rule.type,
      createdWeek: week,
      reason: rule.reason,
    });
  }
  return out;
}

/** Unrest severe enough to risk an incident this week? */
export function shouldEscalate(r: Rikishi, d: RikishiAgencyState): boolean {
  return (
    d.restlessness >= INCIDENT_RESTLESSNESS_THRESHOLD &&
    (r.behavior?.stress ?? 0) >= INCIDENT_STRESS_THRESHOLD &&
    d.deniedCount >= 1
  );
}
