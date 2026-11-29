import type { WorldState } from "@/engine/types/world";
import type { MovementEvent } from "@/engine/types/banzuke";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import type { Rikishi } from "@/engine/types/rikishi";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngForWorld } from "@/engine/core/rng";
import { getHeya, getRikishi } from "@/engine/core/queries";
import type { createImpactBuilder } from "@/engine/core/ImpactBuilder";

type Builder = ReturnType<typeof createImpactBuilder>;

const SEKITORI_DIVISIONS = new Set(["juryo", "makuuchi"]);
const ELEVATED_DEBUT_DIVISIONS = new Set(["sandanme", "makushita"]);

/**
 * W AA11 — sekitori promotion presser: for each makushita → juryo promotee,
 * emit a press-conference BASHO_STATUS event carrying the promotee's quote,
 * the stablemaster's comment, and situational lines (sibling pair, second
 * stint, father's name, amateur pedigree, honored pledge).
 */
export function emitSekitoriPresser(
  world: WorldState,
  events: MovementEvent[],
  builder: Builder
): void {
  for (const evt of events) {
    if (evt.kind !== "promotion" || !evt.isSekitoriPromotion) continue;
    const rikishi = getRikishi(world, evt.rikishiId);
    if (!rikishi) continue;
    const rng = rngForWorld(world, "narrative", `sekitori_presser_${rikishi.id}`);
    const lines: PbpLine[] = [];
    const tokens = { SHIKONA: rikishi.shikona, rikishiId: rikishi.id };
    const push = (path: string, suffix: string, extra: Record<string, string> = {}) => {
      const res = BardEngine.resolve(rng, path, { ...tokens, ...extra });
      if (!res.text) return;
      lines.push({
        text: res.text,
        id: `presser-${rikishi.id}-${suffix}`,
        phase: "post_bout",
        tags: ["sekitori_presser"],
      });
    };

    // The promotee's own statement — always.
    push("events.narrative.sekitori_presser.quote", "quote");

    // The stablemaster's comment — weight directive when a gain program runs.
    const heya = getHeya(world, rikishi.heyaId);
    const oyakata = heya ? world.oyakata.get(heya.oyakataId) : undefined;
    if (oyakata) {
      push(
        rikishi.weightJourney && !rikishi.weightJourney.stalled
          ? "events.narrative.sekitori_presser.master_weight_directive"
          : "events.narrative.sekitori_presser.master",
        "master",
        { OYAKATA: oyakata.name }
      );
    }

    // Sibling pair — a sibling already in the paid ranks.
    const sekitoriSiblings = (rikishi.siblingIds ?? [])
      .map((id) => getRikishi(world, id))
      .filter((s): s is Rikishi => !!s && SEKITORI_DIVISIONS.has(s.division ?? ""));
    if (sekitoriSiblings.length > 0) {
      // N = count of tracked sibling pairs now both sekitori, including this one.
      const pairKeys = new Set<string>();
      for (const r of world.rikishi.values()) {
        for (const sid of r.siblingIds ?? []) {
          const sib = world.rikishi.get(sid);
          if (!sib) continue;
          if (SEKITORI_DIVISIONS.has(r.division ?? "") && SEKITORI_DIVISIONS.has(sib.division ?? "")) {
            pairKeys.add([r.id, sid].sort().join(":"));
          }
        }
      }
      push("events.narrative.sekitori_presser.sibling_pair", "sibling", {
        SIBLING: sekitoriSiblings[0].shikona,
        N: String(pairKeys.size),
      });
      // Brother pace — how many basho the sibling took to reach sekitori.
      const brotherBasho = sekitoriSiblings[0].careerHistory?.length;
      if (brotherBasho && brotherBasho > 0) {
        push("events.narrative.sekitori_presser.brother_pace", "brother", {
          SIBLING: sekitoriSiblings[0].shikona,
          N: String(brotherBasho),
        });
      }
    }

    // Second stint — returning to the paid ranks after a demotion.
    const hadPriorSekitori = (rikishi.careerHistory ?? []).some((h) =>
      SEKITORI_DIVISIONS.has(h.division)
    );
    if (hadPriorSekitori) {
      push("events.narrative.sekitori_presser.second_stint", "second");
    }

    // Father's name — inherited the stablemaster father's shikona.
    if (rikishi.isSonOfStablemaster || rikishi.shikonaInheritedFrom) {
      push("events.narrative.sekitori_presser.father_coach", "father", {
        INHERITED: rikishi.shikonaInheritedFrom ?? "",
      });
    }

    // Amateur pedigree — elevated debut (tsukedashi proxy).
    const debutDivision = rikishi.careerHistory?.[0]?.division;
    if (debutDivision && ELEVATED_DEBUT_DIVISIONS.has(debutDivision)) {
      push("events.narrative.sekitori_presser.amateur_pedigree", "amateur", {
        DIVISION: debutDivision,
      });
    }

    // Pledge honored — AA13 made a sekitori pledge earlier this year.
    if (rikishi.pledge?.goal === "sekitori") {
      push("events.narrative.sekitori_presser.pledge_honored", "pledge");
    }

    if (lines.length === 0) continue;
    builder.logEvent(
      "BASHO_STATUS",
      "promotion",
      {
        status: "sekitori_presser",
        incident: "Sekitori Promotion Press Conference",
        shikona: rikishi.shikona,
        rikishiId: rikishi.id,
        narrative: lines,
        from: evt.from,
        to: evt.to,
      },
      { rikishiId: rikishi.id, heyaId: rikishi.heyaId, importance: "notable" }
    );
  }
}
