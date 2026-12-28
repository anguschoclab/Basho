/**
 * yokozunaBelt.ts — W AB12 yokozuna belt renewal + shrine unveiling.
 *
 * Real sumo: before every Tokyo basho the yokozuna's white tsuna is
 * rewoven in the belt-making ceremony — pre-tournament press texture
 * unique to the Kokugikan venues. A yokozuna appearing at the rank for
 * the first time gets unveiling framing; the incumbent renewal.
 *
 * Timing note: pre_basho spans exactly 7 days (entered at
 * interimDaysRemaining crossing 8→7, exited at 0), and the weekly tick
 * cadence is continuous — exactly one weekly tick lands in every
 * pre_basho window, so emission needs no dedupe state.
 */
import type { WorldState } from "@/engine/types/world";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { rngForWorld } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import { getRikishi } from "@/engine/core/queries";
import { getBashoInfo } from "@/engine/calendar/calendar";

export function emitYokozunaBeltCoverage(world: WorldState, builder: ImpactBuilder): void {
  if (world.cyclePhase !== "pre_basho") return;
  const bashoName = world.competition?.bashoName;
  if (!bashoName) return;
  if (getBashoInfo(bashoName).location !== "Tokyo") return;

  const yokozuna = [...world.activeRikishiIds]
    .map((id) => getRikishi(world, id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined && r.rank === "yokozuna")
    .sort((a, b) => a.id.localeCompare(b.id));
  if (yokozuna.length === 0) return;

  for (const r of yokozuna) {
    const rng = rngForWorld(world, "media", `yokozuna_belt_${r.id}_${world.year}_${bashoName}`);
    // Unveiling framing only when the record shows no prior basho at the
    // rank — his first Tokyo appearance as yokozuna. Windowed history can
    // never false-positive a veteran: six basho at rank fill the window.
    const incumbent = (r.careerHistory ?? []).some((snap) => snap.rank === "yokozuna");
    const lines: PbpLine[] = [];
    const res = incumbent
      ? BardEngine.resolve(rng, "media.yokozuna_belt.renewal", { SHIKONA: r.shikona })
      : BardEngine.resolve(rng, "media.yokozuna_belt.unveiling", { SHIKONA: r.shikona });
    if (res.text) {
      lines.push({
        text: res.text,
        id: `yokozuna-belt-${r.id}-${bashoName}`,
        phase: "post_bout",
        tags: ["yokozuna_belt"],
      });
    }
    if (lines.length > 0) {
      builder.logEvent(
        "MEDIA_RESPONSE",
        "media",
        {
          status: "yokozuna_belt",
          rikishiId: r.id,
          shikona: r.shikona,
          bashoName,
          narrative: lines,
        },
        { rikishiId: r.id, heyaId: r.heyaId, importance: "minor" }
      );
    }
  }
}
