/**
 * commands/meta.ts
 * ================
 * Meta-game commands: bookmarks, tutorial flow, exhibitions, holidays,
 * and succession.
 */

import type { CommandResult, EngineCommand } from "@/engine/worker/types";
import { WorldCircuitService } from "@/engine/worldCircuit/WorldCircuitService";
import { runHoliday } from "@/engine/calendar/holiday";
import * as legacy from "@/engine/legacy/DynastyService";
import { addBookmark, removeBookmark, updateBookmarkNote } from "@/engine/bookmark/BookmarkService";
import {
  advanceTutorialStep as svcAdvanceTutorialStep,
  setTutorialFlag as svcSetTutorialFlag,
  finishExhibition as svcFinishExhibition,
  completeTutorial as svcCompleteTutorial,
} from "@/engine/tutorial/TutorialService";
import { createImpactBuilder, logEventImpact } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";

type Cmd<T extends EngineCommand["type"]> = Extract<EngineCommand, { type: T }>;

function playerOwnsHeya(world: { playerHeyaId?: string }, heyaId: string): boolean {
  return !world.playerHeyaId || heyaId === world.playerHeyaId;
}

function meetsExhibitionRank(rank: string | undefined, required: string | undefined): boolean {
  if (!required) return true;
  const actual = RANK_HIERARCHY[rank as keyof typeof RANK_HIERARCHY];
  const minimum = RANK_HIERARCHY[required as keyof typeof RANK_HIERARCHY];
  return !!actual && !!minimum && actual.tier <= minimum.tier;
}

function acceptExhibitionCmd(rt: WorkerRuntime, cmd: Cmd<"ACCEPT_EXHIBITION">): CommandResult {
  if (rt.world) {
    const w = rt.world;
    const pending = w.competition.pendingExhibitions ?? [];
    const invitation = pending.find((i) => i.id === cmd.invitationId);
    if (invitation) {
      if (cmd.heyaId !== invitation.heyaId || !playerOwnsHeya(w, invitation.heyaId))
        return { status: "rejected", reason: "invitation does not belong to a player-owned heya" };
      const heyaId = invitation.heyaId;
      const eligible = (r: NonNullable<ReturnType<typeof w.rikishi.get>>) =>
        r.heyaId === heyaId && !r.isRetired && meetsExhibitionRank(r.rank, invitation.requiresRank);
      // Auto-select the highest-ranked eligible active rikishi from the heya
      // if not provided; an explicit selection must satisfy the same ownership
      // and rank contract.
      const rikishiId =
        cmd.rikishiId ||
        (() => {
          const heyaRikishi = [...w.activeRikishiIds]
            .map((id) => w.rikishi.get(id))
            .filter((r): r is NonNullable<typeof r> => r !== undefined && eligible(r))
            // rankNumber 1 is the TOP of the banzuke — ascending picks strongest
            .sort((a, b) => (a.rankNumber ?? 99) - (b.rankNumber ?? 99));
          return heyaRikishi[0]?.id ?? "";
        })();
      const selected = rikishiId ? w.rikishi.get(rikishiId) : undefined;
      if (!selected || !eligible(selected))
        return {
          status: "rejected",
          reason: "no eligible rikishi satisfies the invitation rank and ownership contract",
        };
      const impact = WorldCircuitService.processExhibitionResult(
        rt.world,
        heyaId,
        rikishiId,
        invitation
      );
      rt.world = resolveImpacts(rt.world, [impact]);
      // Remove the accepted invitation through the impact pipeline rather
      // than a raw world spread.
      const remaining = (rt.world.competition.pendingExhibitions ?? []).filter(
        (i) => i.id !== cmd.invitationId
      );
      const removal = createImpactBuilder("acceptExhibition")
        .updateCompetition({ pendingExhibitions: remaining })
        .build();
      rt.world = resolveImpacts(rt.world, [removal]);
      rt.syncAndDigest();
      return { status: "applied" };
    }
    return { status: "rejected", reason: "invitation not found" };
  }
  return { status: "rejected", reason: "no world loaded" };
}

function goOnHolidayCmd(rt: WorkerRuntime, cmd: Cmd<"GO_ON_HOLIDAY">): CommandResult {
  if (rt.world) {
    // Inject playerHeyaId from the world so evaluateGates can fire.
    // HolidayDialog doesn't know the heya id; the worker does.
    const config = cmd.config.playerHeyaId
      ? cmd.config
      : { ...cmd.config, playerHeyaId: rt.world.playerHeyaId };
    const result = runHoliday(rt.world, config);
    // runHoliday returns reports[] — the last report is the final world state
    if (result && result.reports.length > 0) {
      rt.world = result.reports[result.reports.length - 1];
    }
    // Log a holiday_return event so selectHolidayDigest can surface the
    // digest on the Dashboard. Without this, the "Holiday Return Digest"
    // section never renders — the projection scans world.narrative.events.log for
    // data.eventId === "holiday_return" / data.status === "holiday_return".
    if (result) {
      const incidents = result.digest.categories.flatMap((c) =>
        c.items.map((item) => ({ type: c.id, description: item }))
      );
      const holidayEventImpact = logEventImpact(
        "MANAGEMENT_DECISION",
        "ai_decision",
        {
          status: "holiday_return",
          eventId: "holiday_return",
          target: config.target,
          daysAdvanced: result.daysAdvanced,
          summary: result.digest.headline,
          incidents,
          gateTriggered: result.gateTriggered?.gate ?? null,
          phaseOnExit: result.phaseOnExit,
        },
        "GO_ON_HOLIDAY",
        { importance: "headline" }
      );
      rt.world = resolveImpacts(rt.world, [holidayEventImpact]);
    }
    rt.syncAndDigest();
    return { status: "applied" };
  }
  return { status: "rejected", reason: "no world loaded" };
}

export function metaCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    BOOKMARK_ENTITY: (cmd) => {
      if (rt.world) {
        const impact = addBookmark(rt.world, cmd.entityType, cmd.entityId, cmd.note);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    UNBOOKMARK_ENTITY: (cmd) => {
      if (rt.world) {
        const impact = removeBookmark(rt.world, cmd.entityType, cmd.entityId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    UPDATE_BOOKMARK_NOTE: (cmd) => {
      if (rt.world) {
        const impact = updateBookmarkNote(rt.world, cmd.entityType, cmd.entityId, cmd.note);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    ADVANCE_TUTORIAL_STEP: (cmd) => {
      if (rt.world) {
        const impact = svcAdvanceTutorialStep(rt.world, cmd.step);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    SET_TUTORIAL_FLAG: (cmd) => {
      if (rt.world) {
        const impact = svcSetTutorialFlag(rt.world, cmd.flag);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    FINISH_EXHIBITION: (cmd) => {
      if (rt.world) {
        const impact = svcFinishExhibition(rt.world, cmd.flag, cmd.step);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    COMPLETE_TUTORIAL: () => {
      if (rt.world) {
        const impact = svcCompleteTutorial(rt.world);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncWorld();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    ACCEPT_EXHIBITION: (cmd) => acceptExhibitionCmd(rt, cmd),
    DECLINE_EXHIBITION: (cmd) => {
      if (rt.world) {
        const invitation = (rt.world.competition.pendingExhibitions ?? []).find(
          (i) => i.id === cmd.invitationId
        );
        if (
          !invitation ||
          cmd.heyaId !== invitation.heyaId ||
          !playerOwnsHeya(rt.world, invitation.heyaId)
        )
          return { status: "rejected", reason: "invitation not found or not player-owned" };
        const remaining = (rt.world.competition.pendingExhibitions ?? []).filter(
          (i) => i.id !== cmd.invitationId
        );
        const impact = createImpactBuilder("declineExhibition")
          .updateCompetition({ pendingExhibitions: remaining })
          .build();
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    GO_ON_HOLIDAY: (cmd) => goOnHolidayCmd(rt, cmd),
    TRIGGER_SUCCESSION: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "succession is only available for a player-owned heya",
          };
        const impact = legacy.DynastyService.triggerSuccession(
          rt.world,
          cmd.heyaId,
          cmd.successorId
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}
