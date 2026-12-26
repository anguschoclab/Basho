/**
 * trainingCultureFeedback.ts
 * ==========================
 * Basho-end wiring for the W6.5 training-culture emergence writer. Runs for
 * EVERY heya — player and NPC alike; that universality is the parity
 * invariant: the player's stable builds its tradition from the player's own
 * actual practice and results through exactly the machinery that shapes NPC
 * stable cultures.
 *
 * Attribution inputs per heya:
 *  - practice: the stable's ACTUAL training intensity (trainingState profile)
 *  - outcome:  wins/losses of the heya's rikishi in the basho standings
 *  - yusho:    any of the heya's rikishi took a division championship
 *  - sanction: the stable is in sanctioned compliance state at basho end —
 *    the reckoning pressure applies for as long as the sanction does
 *
 * Regime shifts emit canonical narrative events — institutional texture must
 * be visible in the player-facing feed, never silent (aiSurfacing contract).
 */

import type { WorldState } from "@/engine/types/world";
import type { BashoState } from "@/engine/types/basho";
import type { Id } from "@/engine/types/common";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";

/**
 * T0 measurement instrumentation — monotonic in-process counter of
 * drift-initiated regime shifts per heya. Purely observational: no feedback
 * into simulation logic, no world state, no RNG, no save shape (the same
 * precedent as WELFARE_DIAG in tick/phases/welfare/transitions.ts).
 * Consumers treat values as monotonic counts across the process lifetime.
 *
 *   `regime_shift_initiated::<heyaId>` — a basho-feedback drift crossing
 *   initiated a one-step culture regime transition for this heya
 */
export const TRAINING_CULTURE_DIAG: Record<string, number> = {};

export function accumulateTrainingCultureFeedback(
  world: WorldState,
  basho: BashoState,
  yushoWinnerIds: ReadonlySet<Id>,
  builder: ImpactBuilder
): void {
  if (!world.heyas) return;

  for (const heya of world.heyas.values()) {
    // Aggregate the heya's outcomes from the standings table.
    let wins = 0;
    let losses = 0;
    let wonDivisionYusho = false;
    for (const r of world.rikishi.values()) {
      if (r.heyaId !== heya.id) continue;
      const line = basho.standings?.get(r.id);
      if (line) {
        wins += line.wins;
        losses += line.losses;
      }
      if (yushoWinnerIds.has(r.id)) wonDivisionYusho = true;
    }
    // No bouts → no outcome signal; drift neither validates nor indicts.
    if (wins + losses === 0) continue;

    const philosophy = heya.trainingPhilosophy ?? TrainingPhilosophyService.getDefault();
    const practiceIntensity =
      world.training?.heyaStates?.get(heya.id)?.activeProfile?.intensity ?? "balanced";
    const enteredSanction = heya.welfareState?.complianceState === "sanctioned";

    const next = TrainingPhilosophyService.accumulateBashoFeedback(philosophy, {
      practiceIntensity,
      wins,
      losses,
      wonDivisionYusho,
      enteredSanction,
    });

    // Suppress no-op writes: only land the update when culture actually
    // changed (drift moved, regime shift initiated) or the heya had no
    // philosophy at all (self-healing initialization — genesis covers the
    // fresh worlds, this covers any construction path that missed it).
    const driftChanged = (next.intensityDrift ?? 0) !== (philosophy.intensityDrift ?? 0);
    const shiftInitiated =
      next.targetIntensityBias !== undefined && philosophy.targetIntensityBias === undefined;
    const initialization = heya.trainingPhilosophy === undefined;
    if (!driftChanged && !shiftInitiated && !initialization) continue;
    const regimeShiftInitiated =
      next.targetIntensityBias !== undefined && philosophy.targetIntensityBias === undefined;

    builder.updateHeya(heya.id, { trainingPhilosophy: next });

    if (regimeShiftInitiated) {
      TRAINING_CULTURE_DIAG[`regime_shift_initiated::${heya.id}`] =
        (TRAINING_CULTURE_DIAG[`regime_shift_initiated::${heya.id}`] ?? 0) + 1;
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "narrative",
        {
          incident: "training_culture_shift",
          status: "culture_shift",
          description:
            `The training culture at ${heya.name} is shifting toward ` +
            `${next.targetIntensityBias} methods — the results of recent basho ` +
            `have forced the stable to reconsider how hard it pushes its athletes.`,
        },
        { heyaId: heya.id, importance: "notable" }
      );
    }
  }
}
