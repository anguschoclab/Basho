/**
 * PersonnelAgent.ts
 * =================
 * Worker agent for roster-culling decisions — the two channels folded in
 * from the retired monthly NPC stack (L2 monthly/weekly convergence):
 *
 * 1. **Stagnation culling** — an ambitious oyakata with a full roster sheds
 *    an aging low-power veteran to open space for high-potential recruits
 *    (ported verbatim from FORCE_RETIRE_STAGNANT_RULE, including the
 *    foreign-slot retention multiplier on the release-ordering key).
 * 2. **Insolvency exodus** — a stable below the JSA-critical loan tier
 *    cannot feed unsalaried deshi; the oldest unsalaried rikishi retires
 *    into financial hardship (ported verbatim from the tickMonthlyNPC
 *    inline exodus). Sekitori are JSA-paid and never leave this way.
 *
 * Evaluation only — execution is kernel-arbitrated and dispatched through
 * executeAgentDecisions like every other domain.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import { getRikishi, getHeyaRoster } from "@/engine/core/queries";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { foreignRetentionMultiplier } from "@/engine/npc/ForeignSlotPolicy";
import { LOAN_ISSUANCE_THRESHOLD } from "@/constants/engine/economic";

/** Skeleton-crew floor for the insolvency exodus — matches the intake-rescue
 * floor so a stable can always shrink to viability. */
export const EXODUS_ROSTER_FLOOR = 6;

/** Canonical-scale port of the legacy 0-100 `isAmbitious(70)` gate. */
const FORCE_RETIRE_AMBITION_THRESHOLD = 0.7;
/** Legacy roster-pressure trigger: culling only when the stable is full. */
const FORCE_RETIRE_ROSTER_SIZE = 15;

export interface PersonnelAgentContext {
  /** Exact own-ledger assessment band, computed fresh per review (C2 rule 1).
   *  Never read heya.runwayBand — that is the weekly-published fog channel
   *  for cross-heya perception and lags the settled position. */
  exactRunwayBand: string;
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
}

export interface PersonnelAgentResult {
  shouldForceRetire: boolean;
  forceRetireTargetId?: Id;
  shouldInsolvencyExodus: boolean;
  exodusTargetId?: Id;
  /** L3 — austerity staff release: lowest-skill non-coach when wage drag is
   *  survival-relevant. Coaches are the skeleton crew — never targeted. */
  fireStaffId?: Id;
  reasoning: string[];
}

/**
 * Stagnation-culling candidate ordering — the exact release key from the
 * retired monthly rule: age strictly over 32, lowest foreign-adjusted power
 * retires first. §9.3 sunk-cost retention: foreign-slot rikishi get a
 * retention bonus so a heya clears equivalent natives first.
 */
export function forceRetireCandidates(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata
): Rikishi[] {
  return [...new Set(heya.rikishiIds ?? [])]
    .map((id) => getRikishi(world, id))
    .filter((r): r is Rikishi => !!r && world.year - r.birthYear > 32)
    .sort(
      (a, b) =>
        (a.stats.power ?? 50) * foreignRetentionMultiplier(a, oyakata, world.year) -
        (b.stats.power ?? 50) * foreignRetentionMultiplier(b, oyakata, world.year)
    );
}

/**
 * Insolvency-exodus target — the exact monthly-stack selection: oldest
 * unsalaried rikishi (ties broken by first reduction ordering, preserved).
 */
export function insolvencyExodusTarget(world: WorldState, heya: Heya): Rikishi | undefined {
  const roster = getHeyaRoster(world, heya.id);
  const unsalaried = roster.filter((r) => !isSekitoriDivision(r.division));
  if (roster.length <= EXODUS_ROSTER_FLOOR || unsalaried.length === 0) return undefined;
  return unsalaried.reduce((a, b) =>
    world.year - a.birthYear >= world.year - b.birthYear ? a : b
  );
}

export function spawnPersonnelAgent(ctx: PersonnelAgentContext): PersonnelAgentResult {
  const reasoning: string[] = [];
  const { world, heya, oyakata } = ctx;

  // ── Stagnation culling ────────────────────────────────────────────────
  let shouldForceRetire = false;
  let forceRetireTargetId: Id | undefined;
  const rosterSize = new Set(heya.rikishiIds ?? []).size;
  if (
    (oyakata.traits.starBias ?? 0) > FORCE_RETIRE_AMBITION_THRESHOLD &&
    rosterSize >= FORCE_RETIRE_ROSTER_SIZE
  ) {
    const candidates = forceRetireCandidates(world, heya, oyakata);
    if (candidates.length > 0) {
      shouldForceRetire = true;
      forceRetireTargetId = candidates[0].id;
      reasoning.push(
        "[Personnel Agent] Ambitious oyakata clearing roster space for high-potential talent pool recruits."
      );
    }
  }

  // ── Insolvency exodus ─────────────────────────────────────────────────
  let shouldInsolvencyExodus = false;
  let exodusTargetId: Id | undefined;
  if (heya.funds < LOAN_ISSUANCE_THRESHOLD) {
    const target = insolvencyExodusTarget(world, heya);
    if (target) {
      shouldInsolvencyExodus = true;
      exodusTargetId = target.id;
      reasoning.push(
        "[Personnel Agent] Stable below the JSA-critical tier cannot feed unsalaried deshi — oldest shed."
      );
    }
  }

  // ── Austerity staff release (L3) ──────────────────────────────────────
  // Runway-critical stables shed non-essential wage drag. Coaches are the
  // skeleton crew a functioning stable cannot operate without — never
  // targeted. One per review at most; the staff cooldown spaces them further.
  let fireStaffId: Id | undefined;
  const runwayCritical = ctx.exactRunwayBand === "critical" || ctx.exactRunwayBand === "desperate";
  if (runwayCritical && (heya.staffIds ?? []).length > 1) {
    const staffers = (heya.staffIds ?? [])
      .map((sid) => world.staff.get(sid))
      .filter(
        (s): s is NonNullable<typeof s> =>
          s !== undefined && s.role !== "technique_coach" && s.role !== "conditioning_coach"
      );
    if (staffers.length > 0) {
      const target = [...staffers].sort(
        (a, b) => (a.skill ?? 5) - (b.skill ?? 5) || (a.id < b.id ? -1 : 1)
      )[0];
      fireStaffId = target.id;
      reasoning.push(
        `[Personnel Agent] Wage drag unsustainable — releasing ${target.name ?? target.id} (${target.role}).`
      );
    }
  }

  return { shouldForceRetire, forceRetireTargetId, shouldInsolvencyExodus, exodusTargetId, fireStaffId, reasoning };
}
