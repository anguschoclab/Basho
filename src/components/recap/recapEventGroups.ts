/**
 * recapEventGroups.ts
 *
 * Event-grouping helpers for RecapPage — wrap-phase filtering,
 * narrative grouping, prestige changes, and the shape transform
 * NarrativeSummary expects.
 */

import type { WorldState } from "@/presenters/uiDigest";
import type { EngineEvent } from "@/engine/types/events";
import type { AvatarRenderData } from "@/engine/types/avatar";
import { getHeya } from "@/presenters/reads";
import { resolveAvatar, oyakataStageInput } from "@/presenters/projections/avatarProjections";
import { resolveEventText } from "@/presenters/eventText";

/** Committee deliberation events — surfaced in the recap regardless of phase/category. */
function isCommitteeEvent(e: EngineEvent): boolean {
  return (
    e.category === "banzuke_committee" ||
    e.data?.status === "committee_deliberation" ||
    e.data?.status === "sansho_committee"
  );
}

/** Events belonging to the basho wrap-up phase (optionally one basho). */
export function getBashoWrapEvents(events: EngineEvent[], bashoNumber?: number): EngineEvent[] {
  return events
    .filter(
      (e) =>
        (e.phase === "basho_wrap" ||
          e.category === "basho" ||
          e.category === "career" ||
          e.category === "promotion" ||
          isCommitteeEvent(e)) &&
        (bashoNumber === undefined || e.bashoNumber === bashoNumber)
    )
    .slice(-50);
}

/** Group wrap-phase events into narrative buckets. */
export function groupEventsByNarrative(events: EngineEvent[]) {
  const groups = {
    yusho: [] as EngineEvent[],
    promotions: [] as EngineEvent[],
    retirements: [] as EngineEvent[],
    injuries: [] as EngineEvent[],
    governance: [] as EngineEvent[],
    ydcAccountability: [] as EngineEvent[],
    pressConference: [] as EngineEvent[],
    sponsors: [] as EngineEvent[],
    committee: [] as EngineEvent[],
    other: [] as EngineEvent[],
  };
  for (const e of events) {
    if (isCommitteeEvent(e)) groups.committee.push(e);
    else if (e.type.includes("YUSHO") || e.type.includes("CHAMPIONSHIP")) groups.yusho.push(e);
    else if (
      e.category === "promotion" ||
      e.type.includes("PROMOTION") ||
      e.type.includes("DEMOTION")
    )
      groups.promotions.push(e);
    else if (e.type.includes("RETIRE") || e.category === "career") groups.retirements.push(e);
    else if (e.category === "injury") groups.injuries.push(e);
    else if (
      e.type.includes("GOVERNANCE") &&
      e.data?.status &&
      typeof e.data.status === "string" &&
      [
        "praise",
        "warning",
        "demand_reflection",
        "encouragement",
        "absence_criticism",
        "private_cynicism",
        // W AA15 — chairman-bias + agenda variants
        "comeback_resolve",
        "aspiration",
        "biased_praise",
        "dissent",
        "fan_etiquette",
      ].includes(e.data.status)
    )
      groups.ydcAccountability.push(e);
    else if (e.category === "discipline" || e.type.includes("GOVERNANCE"))
      groups.governance.push(e);
    else if (e.data?.incident === "Post-Basho Press Conference") groups.pressConference.push(e);
    else if (e.category === "sponsor") groups.sponsors.push(e);
    else groups.other.push(e);
  }
  return groups;
}

/** Recent prestige/stature changes resolved to their heya, with the stable's oyakata portrait. */
export function getPrestigeChanges(world: WorldState): Array<{
  heya: { id: string; name: string; prestigeBand: string; reputation: number };
  change: string;
  oyakataAvatar?: AvatarRenderData;
}> {
  const changes: Array<{
    heya: { id: string; name: string; prestigeBand: string; reputation: number };
    change: string;
    oyakataAvatar?: AvatarRenderData;
  }> = [];
  if (!world) return changes;
  const prestige_events = (world.narrative.events?.log || [])
    .filter(
      (e: EngineEvent) =>
        e.type.includes("PRESTIGE") || e.type.includes("STATURE") || e.category === "milestone"
    )
    .slice(-20);
  for (const e of prestige_events) {
    if (e.heyaId) {
      const heya = getHeya(world, e.heyaId);
      if (heya) {
        const oyakata = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
        changes.push({
          heya,
          change: resolveEventText(e).summary,
          oyakataAvatar: oyakata
            ? resolveAvatar({
                id: oyakata.id,
                stored: oyakata.avatarConfig,
                seedAliases: oyakata.formerRikishiId ? [oyakata.formerRikishiId] : [],
                ...oyakataStageInput(oyakata),
              })
            : undefined,
        });
      }
    }
  }
  return changes;
}

/** Transform EngineEvent groups into the shape expected by NarrativeSummary. */
export function toNarrativeGroupedEvents(groupedEvents: ReturnType<typeof groupEventsByNarrative>) {
  return {
    promotions: groupedEvents.promotions.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
      type: e.type,
    })),
    retirements: groupedEvents.retirements.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
    })),
    governance: groupedEvents.governance.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
    })),
    ydcAccountability: groupedEvents.ydcAccountability.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
      status: (e.data?.status as string) ?? "—",
      chairmanName: e.data?.chairmanName as string | undefined,
      references: e.data?.references as string[] | undefined,
      publicStatement: e.data?.publicStatement as string | undefined,
      privateSentiment: e.data?.privateSentiment as string | undefined,
    })),
    pressConference: groupedEvents.pressConference.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
      narrative: e.data?.narrative as { text: string; id: string }[] | undefined,
    })),
    committee: groupedEvents.committee.map((e) => ({
      title: resolveEventText(e).title,
      summary: resolveEventText(e).summary,
      status: (e.data?.status as string) ?? "committee_deliberation",
      votesFor: e.data?.votesFor as number | undefined,
      votesAgainst: e.data?.votesAgainst as number | undefined,
    })),
  };
}
