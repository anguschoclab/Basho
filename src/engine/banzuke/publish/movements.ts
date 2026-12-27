import type { WorldState } from "@/engine/types/world";
import type { BashoState } from "@/engine/types/basho";
import type { BashoPerformance, BanzukeEntry } from "@/engine/types/banzuke";
import type { MovementEvent } from "@/engine/types/banzuke";
import { updateBanzuke } from "@/engine/banzuke/banzukeOps";
import { generateKeshoForPromotions } from "@/engine/keshoMawashi/KeshoMawashiPipeline";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { getRikishi } from "@/engine/core/queries";
import { generateBanzukeMovementNarrative } from "@/engine/banzuke/banzukeMovementNarrative";
import { assignDohyoIriStyle } from "@/engine/governance/ceremonies/dohyoIri";
import { assignYokozunaAttendants } from "@/engine/governance/ceremonies/yokozunaAttendants";
import { emitSekitoriPresser } from "@/engine/banzuke/publish/sekitoriPresser";
import { emitDebutMilestones } from "@/engine/banzuke/publish/debutMilestones";
import { emitBanzukeDigest } from "@/engine/media/banzukeDigest";

type Builder = ReturnType<typeof createImpactBuilder>;
type BanzukeResult = ReturnType<typeof updateBanzuke>;
type PerfMap = Map<string, BashoPerformance>;

/**
 * Post-updateBanzuke narrative + ceremony stage: kesho-mawashi impacts,
 * ozeki promotion narratives, yokozuna dohyo-iri style + attendant
 * assignment, and banzuke movement narrative events.
 */
export function applyMovementEvents(
  world: WorldState,
  lastBasho: BashoState,
  result: BanzukeResult,
  perfMap: PerfMap,
  newBanzukeByRikishiId: Map<string, BanzukeEntry>,
  eventsByRikishiId: Map<string, MovementEvent>,
  builder: Builder
): void {
  // Generate kesho-mawashi for promoted rikishi and apply impacts
  const keshoImpacts = generateKeshoForPromotions(world, result.events);
  builder.merge(keshoImpacts);

  // Ozeki promotion narrative (4.2): log narrative events for new ozeki promotions
  for (const evt of result.events) {
    if (evt.kind !== "promotion") continue;
    const newEntry = newBanzukeByRikishiId.get(evt.rikishiId);
    if (!newEntry || newEntry.position.rank !== "ozeki") continue;
    const promotedRikishi = getRikishi(world, evt.rikishiId);
    if (!promotedRikishi) continue;
    const perf = perfMap.get(evt.rikishiId);
    builder.logEvent(
      "BASHO_STATUS",
      "promotion",
      {
        status: "ozeki_promotion",
        description: `${promotedRikishi.shikona} has been promoted to Ozeki — a new pillar of the sumo world.`,
        rikishiId: evt.rikishiId,
        wins: perf?.wins ?? 0,
        losses: perf?.losses ?? 0,
        yusho: perf?.yusho ?? false,
        from: evt.from,
      },
      { rikishiId: evt.rikishiId, heyaId: promotedRikishi.heyaId, importance: "headline" }
    );
  }

  // Yokozuna promotion: assign dohyo-iri ceremony style (Gap 5)
  for (const evt of result.events) {
    if (evt.kind !== "promotion") continue;
    const newEntry = newBanzukeByRikishiId.get(evt.rikishiId);
    if (!newEntry || newEntry.position.rank !== "yokozuna") continue;
    const promotedRikishi = getRikishi(world, evt.rikishiId);
    if (!promotedRikishi) continue;
    const styleUpdate = assignDohyoIriStyle(promotedRikishi, "yokozuna", world.seed ?? "default");
    if (styleUpdate.dohyoIriStyle) {
      builder.updateRikishi(evt.rikishiId, styleUpdate);
      builder.logEvent(
        "BASHO_STATUS",
        "promotion",
        {
          status: "dohyo_iri_assignment",
          description: `${promotedRikishi.shikona} has been assigned the ${styleUpdate.dohyoIriStyle} dohyo-iri style.`,
          rikishiId: evt.rikishiId,
          dohyoIriStyle: styleUpdate.dohyoIriStyle,
        },
        { rikishiId: evt.rikishiId, heyaId: promotedRikishi.heyaId, importance: "headline" }
      );

      // Assign tachimochi and tsuyuharai attendants for the new yokozuna
      const attendantImpact = assignYokozunaAttendants(
        { ...promotedRikishi, dohyoIriStyle: styleUpdate.dohyoIriStyle },
        world
      );
      builder.merge(attendantImpact);
    }
  }

  // Banzuke movement narrative (4.1): generate narrative lines for notable promotions/demotions
  const movementNarratives = generateBanzukeMovementNarrative(
    result.events,
    world,
    `${world.seed}-${lastBasho.bashoName}-banzuke`
  );
  for (const narrative of movementNarratives) {
    const narrativeRikishi = getRikishi(world, narrative.rikishiId);
    // Phase 6: Enrich BASHO_STATUS event data with MovementEvent fields
    const movementEvt = eventsByRikishiId.get(narrative.rikishiId);
    builder.logEvent(
      "BASHO_STATUS",
      "promotion",
      {
        status: "banzuke_movement",
        description: narrative.text,
        rikishiId: narrative.rikishiId,
        from: movementEvt?.from,
        to: movementEvt?.to,
        kind: movementEvt?.kind,
        isJumpPromotion: movementEvt?.isJumpPromotion,
        isSanyakuPromotion: movementEvt?.isSanyakuPromotion,
        isSekitoriPromotion: movementEvt?.isSekitoriPromotion,
      },
      { rikishiId: narrative.rikishiId, heyaId: narrativeRikishi?.heyaId, importance: "notable" }
    );
  }

  // W AA11 — sekitori promotion press conferences (makushita → juryo).
  emitSekitoriPresser(world, result.events, builder);

  // W AB2 — write-once fastest-rise/pace counters (makuuchi + sekitori debuts).
  emitDebutMilestones(world, newBanzukeByRikishiId, builder);

  // W AB1/AB8 — banzuke-day analysis digest. Runs after the debut-milestone
  // writes so record_watch/debutant lines see this publish's first-time
  // entrants through the builder's effective reads.
  emitBanzukeDigest(world, result.events, newBanzukeByRikishiId, builder, {
    bashoId: `${lastBasho.bashoName}-${world.year}`,
  });

  // Banzuke committee commentary: surface deliberation notes for movers whose
  // cases involved exercised discretion (merit/demerit/faction nudge) or a
  // contested vote — the committee's judgment is news, the baseline is not.
  for (const evt of result.events) {
    const decision = result.deliberations.get(evt.rikishiId);
    if (!decision) continue;
    if (decision.adjustment === 0 && decision.votesAgainst === 0) continue;
    const mover = getRikishi(world, evt.rikishiId);
    builder.logEvent(
      "BASHO_STATUS",
      "banzuke_committee",
      {
        status: "committee_deliberation",
        title: "Banzuke Committee",
        summary: `Banzuke committee (${decision.votesFor}–${decision.votesAgainst}): ${decision.rationale.join("; ")}.`,
        description: `Banzuke committee (${decision.votesFor}–${decision.votesAgainst}): ${decision.rationale.join("; ")}.`,
        rikishiId: evt.rikishiId,
        from: evt.from,
        to: evt.to,
        adjustment: decision.adjustment,
        votesFor: decision.votesFor,
        votesAgainst: decision.votesAgainst,
      },
      { rikishiId: evt.rikishiId, heyaId: mover?.heyaId, importance: "notable" }
    );
  }
}
