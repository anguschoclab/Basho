/**
 * src/engine/prestige/prestigeSystem.ts
 *
 * Handles stable prestige decay, stature band updates, and reputation drift.
 * Based on Constitution A3.4.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { PrestigeBand } from "@/engine/types/narrative";
import { getHeyaRoster } from "@/engine/core/queries";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";

export const PRESTIGE_ORDER: PrestigeBand[] = [
  "unknown",
  "struggling",
  "modest",
  "respected",
  "elite",
];

/**
 * Get the index of a prestige band in the canonical order.
 */
export function bandIndex(b: PrestigeBand): number {
  return PRESTIGE_ORDER.indexOf(b);
}

/**
 * Compute stature band based on roster rank composition.
 */
export function computeStatureBand(world: WorldState, heya: Heya): Heya["statureBand"] {
  let maxRankWeight = 0;
  let rosterScore = 0;
  const RANK_WEIGHT: Record<string, number> = {
    yokozuna: 100,
    ozeki: 80,
    sekiwake: 60,
    komusubi: 50,
    maegashira: 30,
    juryo: 15,
    makushita: 8,
    sandanme: 4,
    jonidan: 2,
    jonokuchi: 1,
  };

  const roster = getHeyaRoster(world, heya.id);
  for (const r of roster) {
    const w = RANK_WEIGHT[r.rank] ?? 5;
    rosterScore += w;
    if (w > maxRankWeight) maxRankWeight = w;
  }

  const avgScore = roster.length > 0 ? rosterScore / roster.length : 0;

  if (maxRankWeight >= 100 && avgScore >= 40) return "legendary";
  if (maxRankWeight >= 60 && avgScore >= 30) return "powerful";
  if (avgScore >= 20) return "established";
  if (avgScore >= 10) return "rebuilding";
  if (roster.length >= 3) return "fragile";
  return "new";
}

/**
 * Post-basho prestige decay and recalculation.
 * Per A3.4:
 * - Elite stables must maintain performance or erode.
 * - Multi-basho stagnation accelerates decay.
 * - Yūshō/sanshō provide upward shifts.
 * - Small stables face extra fragility.
 *
 * Returns StateImpact describing prestige changes instead of mutating state.
 */
export function runPrestigeDecay(world: WorldState): StateImpact {
  const lastBasho = world.history.ledger[world.history.ledger.length - 1];
  if (!lastBasho) {
    return createImpactBuilder("prestigeDecay").build();
  }

  const builder = createImpactBuilder("prestigeDecay");

  // Loop-invariant prize lists — one Set each instead of four linear scans
  // per roster member.
  const junYushoSet = new Set(lastBasho.junYusho);
  const ginoShoSet = new Set(lastBasho.ginoSho ?? []);
  const kantoShoSet = new Set(lastBasho.kantosho ?? []);
  const shukunShoSet = new Set(lastBasho.shukunsho ?? []);

  for (const heya of world.heyas.values()) {
    let totalWins = 0;
    let totalLosses = 0;
    let hasYusho = false;
    let hasJunYusho = false;
    let sanshoPrizeCount = 0;
    let sekitoriCount = 0;

    const roster = getHeyaRoster(world, heya.id);
    for (const r of roster) {
      totalWins += r.currentBashoWins ?? 0;
      totalLosses += r.currentBashoLosses ?? 0;

      if (lastBasho.yusho === r.id) hasYusho = true;
      if (junYushoSet.has(r.id)) hasJunYusho = true;
      if (ginoShoSet.has(r.id)) sanshoPrizeCount++;
      if (kantoShoSet.has(r.id)) sanshoPrizeCount++;
      if (shukunShoSet.has(r.id)) sanshoPrizeCount++;

      if (isSekitoriDivision(r.division)) sekitoriCount++;
    }

    const totalBouts = totalWins + totalLosses;
    const winRate = totalBouts > 0 ? totalWins / totalBouts : 0.5;

    const currentIdx = bandIndex(heya.prestigeBand);
    let shift = 0;

    // === Positive prestige gains ===
    if (hasYusho) shift += 2;
    else if (hasJunYusho) shift += 1;
    if (sanshoPrizeCount >= 2) shift += 1;
    else if (sanshoPrizeCount === 1) shift += winRate >= 0.55 ? 1 : 0;
    if (winRate >= 0.65 && totalBouts >= 10) shift += 1;

    // === Prestige decay — passive erosion for average/poor performance ===
    if (winRate < 0.4 && totalBouts >= 10) shift -= 1;
    if (winRate < 0.3 && totalBouts >= 10) shift -= 1; // double penalty for terrible basho

    // === Elite erosion — must maintain excellence ===
    if (heya.prestigeBand === "elite") {
      if (!hasYusho && !hasJunYusho && winRate < 0.55) shift -= 1;
      if (sekitoriCount === 0) shift -= 1; // no sekitori = severe erosion
    }

    // === Multi-basho stagnation check ===
    if (heya.prestigeBand === "unknown" && winRate < 0.5 && !hasYusho) {
      shift = Math.min(shift, 0);
    }
    if (heya.prestigeBand === "struggling" && winRate < 0.45 && !hasJunYusho && !hasYusho) {
      shift = Math.min(shift, 0);
    }

    // === Small stable fragility ===
    if (roster.length < 5 && heya.prestigeBand !== "unknown") {
      shift -= 1;
    }

    // Apply clamped shift
    const newIdx = Math.max(0, Math.min(PRESTIGE_ORDER.length - 1, currentIdx + shift));
    const newBand = PRESTIGE_ORDER[newIdx];

    if (newBand !== heya.prestigeBand) {
      // Queue event in impact instead of calling EventBus directly
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "prestige_shift",
          status: newBand,
          reason: heya.prestigeBand, // previous band
          score: Math.round(winRate * 100),
        },
        {
          heyaId: heya.id,
          importance: Math.abs(shift) >= 2 ? "major" : "notable",
        }
      );
      // Queue heya update for prestigeBand
      builder.updateHeya(heya.id, { prestigeBand: newBand });
    }

    // Queue heya update for statureBand
    builder.updateHeya(heya.id, { statureBand: computeStatureBand(world, heya) });

    // Reputation drift
    const reputationDelta = shift * 5;
    const newReputation = Math.max(0, Math.min(100, (heya.reputation ?? 50) + reputationDelta));
    // Queue heya update for reputation
    builder.updateHeya(heya.id, { reputation: newReputation });
  }

  return builder.build();
}
