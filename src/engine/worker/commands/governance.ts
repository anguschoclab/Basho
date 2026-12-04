/**
 * commands/governance.ts
 * ======================
 * Governance, media, and political-capital commands.
 */

import * as governance from "@/engine/governance/services/GovernanceService";
import { resolveLoopDecision } from "@/engine/npc/decision/LoopDecisionEngine";
import { issueGovernanceRuling } from "@/engine/governance/services/ScandalService";
import { handleMediaEvent } from "@/engine/media/MediaEventService";
import { spendPoliticalCapital } from "@/engine/governance/services/ScandalService";
import {
  PoliticalFavorsService,
  type FavorType,
} from "@/engine/governance/services/PoliticalFavorsService";
import { RikishiCouncilService } from "@/engine/governance/services/RikishiCouncilService";
import { changeHeyaIchimon } from "@/engine/governance/ichimon";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { updateHeyaInWorld } from "@/engine/core/queries";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";

/**
 * V21-04 ownership gate — heya-keyed governance commands must not mutate a
 * stable outside the player's. Same convention as heya.ts's
 * rikishiOwnedByPlayer: fail-closed once a player heya exists; unguarded
 * when the world has no player heya at all.
 */
function playerOwnsHeya(world: WorldState, heyaId: Id | undefined): boolean {
  const owner = world.playerHeyaId;
  if (!owner) return true;
  return !!heyaId && heyaId === owner;
}

function rulingOwnedByPlayer(world: WorldState, rulingId: string): boolean {
  const ruling = world.economy.governanceLog?.find((r) => r.id === rulingId);
  return !!ruling && playerOwnsHeya(world, ruling.heyaId);
}

export function governanceCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    ...crisisMediaGovernanceCommands(rt),
    ...politicalGovernanceCommands(rt),
  };
}

function crisisMediaGovernanceCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    RESOLVE_CRISIS: (cmd) => {
      if (rt.world) {
        if (rt.world.decisions.pendingCrisis?.id !== cmd.crisisId)
          return { status: "rejected", reason: "no pending crisis matches the given id" };
        const impact = governance.resolveCrisis(
          rt.world,
          cmd.crisisId,
          cmd.choice as "harsh" | "cover_up"
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    RESOLVE_LOOP_DECISION: (cmd) => {
      if (rt.world) {
        const impact = resolveLoopDecision(rt.world, cmd.decisionId, cmd.optionId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    ISSUE_RULING: (cmd) => {
      if (rt.world) {
        if (!rulingOwnedByPlayer(rt.world, cmd.rulingId))
          return { status: "rejected", reason: "ruling not found or not player-owned" };
        const impact = issueGovernanceRuling(rt.world, cmd.rulingId, cmd.severity);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    HANDLE_MEDIA_EVENT: (cmd) => {
      if (rt.world) {
        if (!rulingOwnedByPlayer(rt.world, cmd.eventId))
          return { status: "rejected", reason: "media event not found or not player-owned" };
        const impact = handleMediaEvent(rt.world, cmd.eventId, cmd.choice);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    APPLY_PRESS_CONFERENCE: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const heya = rt.world.heyas.get(cmd.heyaId);
        if (!heya) return { status: "rejected", reason: "heya not found" };
        const reputation = Math.max(
          0,
          Math.min(100, (heya.reputation ?? 50) + cmd.reputationDelta)
        );
        const morale = Math.max(
          0,
          Math.min(100, (heya.welfareState?.morale ?? 50) + cmd.moraleDelta)
        );
        const welfareState = heya.welfareState
          ? { ...heya.welfareState, morale }
          : {
              welfareRisk: 0,
              activeDiet: "maintenance" as const,
              complianceState: "compliant" as const,
              weeksInState: 0,
              morale,
            };
        rt.world = updateHeyaInWorld(rt.world, cmd.heyaId, {
          reputation,
          welfareState,
        });
        const prevPressure = rt.world.economy.mediaState?.heyaPressure?.[cmd.heyaId] ?? 0;
        if (rt.world.economy.mediaState) {
          rt.world = {
            ...rt.world,
            economy: {
              ...rt.world.economy,
              mediaState: {
                ...rt.world.economy.mediaState,
                heyaPressure: {
                  ...(rt.world.economy.mediaState.heyaPressure ?? {}),
                  [cmd.heyaId]: Math.max(0, prevPressure + cmd.mediaHeatDelta),
                },
              },
            },
          };
        }
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}

function politicalGovernanceCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    SPEND_POLITICAL_CAPITAL: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = spendPoliticalCapital(rt.world, cmd.heyaId, cmd.amount);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    REQUEST_POLITICAL_FAVOR: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = PoliticalFavorsService.requestFavor(
          rt.world,
          cmd.heyaId,
          cmd.favorId as FavorType
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    PROPOSE_COUNCIL_MOTION: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = RikishiCouncilService.proposeCouncilMotion(
          rt.world,
          cmd.heyaId,
          cmd.motionType
        );
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    VOTE_COUNCIL_MOTION: (cmd) => {
      if (rt.world) {
        const impact = RikishiCouncilService.voteCouncilMotion(rt.world, cmd.motionId, cmd.vote);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    CHANGE_ICHIMON: (cmd) => {
      if (rt.world) {
        if (!playerOwnsHeya(rt.world, cmd.heyaId))
          return {
            status: "rejected",
            reason: "command is only available for a player-owned heya",
          };
        const impact = changeHeyaIchimon(rt.world, cmd.heyaId, cmd.ichimon);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}
