/**
 * useRecapDerived.ts
 *
 * Derived recap state — intai ceremony queue, banzuke reveal
 * entries, key bouts, and grouped narrative events.
 */

import { useState, useMemo, useCallback } from "react";
import type { WorldState } from "@/presenters/uiDigest";
import type { EngineEvent } from "@/engine/types/events";
import type { BashoResult } from "@/engine/types/basho";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { selectKeyBouts } from "@/presenters/projections/recapProjections";
import { buildBanzukeRevealEntries } from "@/presenters/projections/recapBanzukeRevealProjections";
import { getHeya, getRikishi, getRikishiAnywhere } from "@/presenters/reads";
import { projectRikishi } from "@/presenters/rikishi";
import {
  getBashoWrapEvents,
  groupEventsByNarrative,
  getPrestigeChanges,
  toNarrativeGroupedEvents,
} from "@/components/recap/recapEventGroups";

export function useRecapDerived(
  world: WorldState | null | undefined,
  lastBasho: BashoResult | undefined
) {
  const [intaiQueue, setIntaiQueue] = useState<{ rikishi: UIRikishi; reason: string }[]>([]);
  const [currentIntaiIndex, setCurrentIntaiIndex] = useState(0);

  // Player retirements are a pure derivation of the world log. The queue is
  // interactive state (the user steps through ceremonies and clears it), so
  // adoption happens as a render adjustment keyed on derivation identity —
  // the exact semantics of the original effect: any world/lastBasho identity
  // change that still yields retirements re-populates the queue and resets
  // the ceremony index; a derivation with no retirements never clears an
  // in-flight queue.
  const derivedRetirements = useMemo(() => {
    const playerRetirements: { rikishi: UIRikishi; reason: string }[] = [];
    if (!world || !world.playerHeyaId || !lastBasho) return playerRetirements;

    const retirementEvents = (world.narrative.events?.log || []).filter(
      (e: EngineEvent) => e.category === "career" && (e.type as string).includes("RETIRE")
    );

    for (const event of retirementEvents) {
      if (event.rikishiId) {
        const rikishi = getRikishiAnywhere(world, event.rikishiId);
        // Retirement ceremony runs before year-end summarization, so the entry
        // is still a full Rikishi. Guard against summaries defensively.
        if (rikishi && "stats" in rikishi && rikishi.heyaId === world.playerHeyaId) {
          playerRetirements.push({
            rikishi: projectRikishi(rikishi, world),
            reason: event.summary || (event.type) || "Retirement",
          });
        }
      }
    }
    return playerRetirements;
  }, [world, lastBasho]);

  // Content-key gating rather than array identity: upstream history indexing
  // does not guarantee stable object identities across renders, and identity
  // gating would re-populate (or loop) on every render. The key changes only
  // when the retirement roster or basho actually changes — which also means
  // an unrelated world refresh no longer resets ceremony progress, and a
  // cleared queue stays cleared for the same logical retirements.
  const retirementsKey =
    derivedRetirements.length === 0
      ? ""
      : `${lastBasho?.bashoNumber ?? "x"}:` +
        derivedRetirements.map((r) => `${r.rikishi.id}#${r.reason}`).join("|");
  const [prevRetirementsKey, setPrevRetirementsKey] = useState<string | null>(null);
  if (retirementsKey !== prevRetirementsKey) {
    setPrevRetirementsKey(retirementsKey);
    if (derivedRetirements.length > 0) {
      setIntaiQueue(derivedRetirements);
      setCurrentIntaiIndex(0);
    }
  }

  // Generate banzuke comparison data using real banzuke comparison
  const banzukeEntries = useMemo(
    () => buildBanzukeRevealEntries(world, lastBasho),
    [world, lastBasho]
  );

  const keyMoments = useMemo(() => (world ? selectKeyBouts(world) : []), [world]);
  const getRikishiForBout = useCallback(
    (id: string) => {
      if (!world) return null;
      const r = getRikishi(world, id);
      return r ? projectRikishi(r, world) : null;
    },
    [world]
  );

  const events = world?.narrative.events?.log || [];
  const bashoEvents = getBashoWrapEvents(events, lastBasho?.bashoNumber);
  const groupedEvents = groupEventsByNarrative(bashoEvents);
  const prestigeChanges = world ? getPrestigeChanges(world) : [];
  const narrativeGroupedEvents = toNarrativeGroupedEvents(groupedEvents);

  // Yokozuna deliberation ceremony (T0.3 burn-down): surface the council
  // scene when this basho's wrap events contain a PROMOTION_DELIBERATION.
  // Verdict is read back from the rikishi's CURRENT rank — promoted iff
  // they actually made yokozuna; otherwise deferred. The engine's
  // deliberation flow never produces a hard "denied" — controversial
  // cases defer instead.
  const deliberation = useMemo(() => {
    if (!world) return null;
    const event = [...bashoEvents]
      .reverse()
      .find((e) => (e.type as string) === "PROMOTION_DELIBERATION");
    const rikishiId = (event?.data as { rikishiId?: string } | undefined)?.rikishiId;
    if (!event || !rikishiId) return null;
    const r = getRikishiAnywhere(world, rikishiId);
    if (!r || !("stats" in r)) return null;
    const data = event.data as { status?: string; score?: number; threshold?: number };
    const heya = r.heyaId ? getHeya(world, r.heyaId) : undefined;
    const verdict = r.rank === "yokozuna" ? ("promoted" as const) : ("deferred" as const);
    const reasoning = [
      data.status === "controversial"
        ? "Public heat fell short of the council's threshold — deliberation deferred."
        : "Public support met the council's threshold.",
      `Media heat: ${Math.round(data.score ?? 0)} (threshold ${data.threshold ?? "—"}).`,
      verdict === "promoted"
        ? "The candidate's back-to-back tournament results carried the vote."
        : "The council will re-convene after the next tournament.",
    ];
    return {
      id: `${rikishiId}-${lastBasho?.bashoNumber ?? "x"}`,
      rikishi: projectRikishi(r, world),
      heyaName: heya?.name ?? "Independent",
      isPlayerRikishi: r.heyaId === world.playerHeyaId,
      verdict,
      reasoning,
    };
  }, [world, bashoEvents, lastBasho]);

  return {
    intaiQueue,
    currentIntaiIndex,
    advanceIntai: () =>
      currentIntaiIndex < intaiQueue.length - 1
        ? setCurrentIntaiIndex(currentIntaiIndex + 1)
        : (setIntaiQueue([]), setCurrentIntaiIndex(0)),
    banzukeEntries,
    keyMoments,
    getRikishiForBout,
    prestigeChanges,
    narrativeGroupedEvents,
    deliberation,
  };
}
