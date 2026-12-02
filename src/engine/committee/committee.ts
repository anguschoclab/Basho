// committee.ts
// =======================================================
// Generic JSA-style committee deliberation framework.
//
// Every committee in the game (banzuke composition, sansho selection,
// YDC, board election) shares one shape:
//
//   1. A mechanical baseline (baseScore) is computed by rule-bound
//      code — eligibility predicates, record math, election tallies.
//   2. The committee then deliberates: informal evidence (merits,
//      demerits) and seeded faction affinity may bend the outcome,
//      but only inside a bounded discretion cap.
//   3. The decision is a record — votes, rationale — suitable for
//      feed items, headlines, and deliberation logs.
//
// Deliberation is fully deterministic: for a given seeded RNG stream
// and identical case list, decisions are identical.
// =======================================================

import type { SeededRNG } from "@/engine/core/rng";
import type { CommitteeSpec } from "@/constants/engine/committee";

/** One case placed before the committee. */
export interface CommitteeCase {
  /** Subject under deliberation (rikishi id, candidate id, …). */
  readonly subjectId: string;
  /** Rule-bound baseline score computed by the caller. */
  readonly baseScore: number;
  /** Positive informal evidence units (yusho, sansho, kinboshi, …). */
  readonly merits: number;
  /** Negative informal evidence units (kyujo optics, scandal, …). */
  readonly demerits: number;
  /** Optional faction tag (ichimon) — enables same-faction preference. */
  readonly faction: string;
}

/** The committee's ruling on one case. */
export interface CommitteeDecision {
  readonly subjectId: string;
  /** Mechanical baseline the committee received. */
  readonly baseScore: number;
  /** Final score after bounded deliberation. */
  readonly score: number;
  /** Adjustment actually applied (score − baseScore). */
  readonly adjustment: number;
  readonly votesFor: number;
  readonly votesAgainst: number;
  /** Human-readable deliberation notes for feed items/log lines. */
  readonly rationale: string[];
  /** WS-12 — panel composition (e.g. "shimpan+press+ijiin" for sanshō). */
  readonly composition?: string;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The seated committee chairman's persona — informal deliberation weight. */
export interface CommitteeChairman {
  readonly archetype?: string;
}

/**
 * Chairman persona → per-case inclination (±1 max, consumed inside the same
 * discretion cap — the chair tilts the room, he does not get extra votes).
 *
 *   tyrant / gambler      — champions a spectacular performer (merits ≥ 2)
 *   nurturer / indulgent /
 *   strict / traditionalist — cushions a demotion (baseScore < 0)
 *   scientist / strategist — merit chair: holds faction sympathy to nil
 *
 * Returns the signed nudge and whether the faction channel is suppressed.
 */
function chairmanInfluence(
  chairman: CommitteeChairman | undefined,
  c: CommitteeCase
): { adjust: number; suppressFaction: boolean } {
  switch (chairman?.archetype) {
    case "tyrant":
    case "gambler":
      return { adjust: c.merits >= 2 ? 1 : 0, suppressFaction: false };
    case "nurturer":
    case "indulgent":
    case "strict":
    case "traditionalist":
      return { adjust: c.baseScore < 0 ? 1 : 0, suppressFaction: false };
    case "scientist":
    case "strategist":
      return { adjust: 0, suppressFaction: true };
    default:
      return { adjust: 0, suppressFaction: false };
  }
}

/**
 * Convene a committee over a list of cases.
 *
 * For each case, evidence produces a signed adjustment:
 *   merits and demerits contribute meritWeight each; a faction tag
 *   produces one seeded faction-weight nudge (the "member preference"
 *   channel — the only place politics enters, and it is bounded).
 *   The seated chairman's persona adds a ±1 inclination (P2 — informal
 *   but real influence) consumed inside the same cap.
 * The total adjustment is clamped to ±discretionCap before being
 * added to the rule-bound baseScore.
 */
export function conveneCommittee(
  spec: CommitteeSpec,
  cases: readonly CommitteeCase[],
  rng: SeededRNG,
  chairman?: CommitteeChairman
): Map<string, CommitteeDecision> {
  const out = new Map<string, CommitteeDecision>();

  for (const c of cases) {
    const rationale: string[] = [];

    let adjust = (c.merits - c.demerits) * spec.meritWeight;
    if (c.merits > 0) rationale.push(`merit evidence +${c.merits}`);
    if (c.demerits > 0) rationale.push(`demerit evidence −${c.demerits}`);

    const chair = chairmanInfluence(chairman, c);

    if (c.faction !== "none" && spec.factionWeight > 0 && !chair.suppressFaction) {
      const lean = rng.int(-1, 1) * spec.factionWeight;
      if (lean !== 0) {
        adjust += lean;
        rationale.push(`faction sympathy ${lean > 0 ? "+" : ""}${lean}`);
      }
    } else if (chair.suppressFaction && c.faction !== "none" && spec.factionWeight > 0) {
      rationale.push("chairman held faction to nil");
    }

    if (chair.adjust !== 0) {
      adjust += chair.adjust;
      rationale.push(`chairman inclination ${chair.adjust > 0 ? "+" : ""}${chair.adjust}`);
    }

    const bounded = clamp(Math.round(adjust), -spec.discretionCap, spec.discretionCap);
    if (Math.abs(adjust) > spec.discretionCap)
      rationale.push(`bounded by discretion cap ±${spec.discretionCap}`);
    if (rationale.length === 0) rationale.push("adopted mechanical baseline");

    const score = c.baseScore + bounded;
    // Votes record support FOR the decided direction. Informal deviation
    // from the mechanical baseline creates minority opposition, but a valid
    // committee decision must still carry: cap dissent below a majority.
    // This avoids the cap inversion where maximal support displayed "0–23"
    // (or "0–5" for sansho) because every member was counted as a dissenter.
    const maxDissent = Math.floor((spec.size - 1) / 2);
    const dissent = clamp(
      Math.round((Math.abs(bounded) / (spec.discretionCap || 1)) * maxDissent),
      0,
      maxDissent
    );
    const votesFor = spec.size - dissent;
    const votesAgainst = dissent;

    out.set(c.subjectId, {
      subjectId: c.subjectId,
      baseScore: c.baseScore,
      score,
      adjustment: bounded,
      votesFor,
      votesAgainst,
      rationale,
      ...(spec.composition ? { composition: spec.composition } : {}),
    });
  }

  return out;
}
