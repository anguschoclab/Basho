/**
 * commands/recruitment.ts
 * =======================
 * Talent-pool scouting, candidate offers/poaching, scouting investment,
 * and academy construction/management commands.
 */

import * as talentpool from "@/engine/generation/TalentPoolService";
import { poachCandidate } from "@/engine/generation/CandidatePoolService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { setScoutingInvestment } from "@/engine/recruitment/scoutingStore";
import {
  buildYouthAcademy,
  upgradeYouthAcademy,
  investInAcademy,
  hireAcademyStaff,
  promoteIntake,
} from "@/engine/recruitment/YouthAcademyService";
import { WorldCircuitService, manageAcademy } from "@/engine/worldCircuit/WorldCircuitService";
import { sendScout } from "@/engine/recruitment/scoutMissions";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import { standardCommand } from "@/engine/worker/commands/standard";

export function recruitmentCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    OFFER_CONTRACT: (cmd) => {
      if (rt.world) {
        // Ownership gate — offers register the heya as a competing suitor and
        // move the candidate to in_talks; only the player's stable may bid.
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const result = talentpool.offerCandidate(
          rt.world,
          cmd.candidateId,
          cmd.heyaId,
          cmd.offerType ?? "standard",
          cmd.interest ?? "high"
        );
        if (result.ok && result.impact) {
          rt.world = resolveImpacts(rt.world, [result.impact]);
          rt.syncAndDigest();
          return { status: "applied" };
        } else {
          rt.post({ type: "ERROR", message: result.reason || "Offer failed" });
          return { status: "rejected", reason: result.reason || "Offer failed" };
        }
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    SCOUT_POOL: (cmd) => {
      if (rt.world) {
        const result = talentpool.scoutPool(rt.world, cmd.pool, {
          revealCount: cmd.revealCount,
        });
        if (result.impact) {
          rt.world = resolveImpacts(rt.world, [result.impact]);
          rt.syncAndDigest();
          return { status: "applied" };
        } else {
          rt.post({
            type: "ERROR",
            message: ("reason" in result ? String(result.reason) : "") || "Scout failed",
          });
          return {
            status: "rejected",
            reason: ("reason" in result ? String(result.reason) : "") || "Scout failed",
          };
        }
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    SCOUT_CANDIDATE: (cmd) => {
      if (rt.world) {
        const result = talentpool.scoutCandidate(rt.world, cmd.candidateId, {
          effort: cmd.effort,
        });
        if (result.ok && result.impact) {
          rt.world = resolveImpacts(rt.world, [result.impact]);
          rt.syncAndDigest();
          return { status: "applied" };
        } else {
          rt.post({
            type: "ERROR",
            message: ("reason" in result ? String(result.reason) : "") || "Scout failed",
          });
          return {
            status: "rejected",
            reason: ("reason" in result ? String(result.reason) : "") || "Scout failed",
          };
        }
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    POACH_CANDIDATE: (cmd) => {
      if (rt.world) {
        // Ownership gate — poaching registers the heya as an aggressive suitor;
        // only the player's stable may poach.
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const result = poachCandidate(rt.world, cmd.candidateId, cmd.heyaId);
        if (result.ok && result.impact) {
          rt.world = resolveImpacts(rt.world, [result.impact]);
          rt.syncAndDigest();
          return { status: "applied" };
        } else {
          rt.post({ type: "ERROR", message: result.reason || "Poach failed" });
          return { status: "rejected", reason: result.reason || "Poach failed" };
        }
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    SET_SCOUTING_INVESTMENT: standardCommand(rt, {
      // Scouting targets NPC rikishi by design, so there is no ownership
      // gate here — but the write must flow through the canonical impact
      // pipeline like every sibling command (V18-S7: the old in-place
      // mutation corrupted the input world shared with pre-command state).
      impacts: (world, cmd) => setScoutingInvestment(world, cmd.rikishiId, cmd.investment),
    }),
    ...academyCommandHandlers(rt),
    SEND_SCOUT: standardCommand(rt, {
      // Ownership gate — the mission debits the heya's funds; only the
      // player's stable may dispatch scouts.
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => sendScout(world, cmd.heyaId, cmd.scoutStaffId, cmd.tier),
    }),
  };
}

/** Academy command handlers — all player-heya-gated spend actions. */
function academyCommandHandlers(rt: WorkerRuntime): CommandHandlerMap {
  return {
    BUILD_FOREIGN_ACADEMY: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => WorldCircuitService.buildForeignAcademy(world, cmd.heyaId, cmd.region),
    }),
    BUILD_YOUTH_ACADEMY: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => buildYouthAcademy(world, cmd.heyaId),
    }),
    UPGRADE_YOUTH_ACADEMY: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => upgradeYouthAcademy(world, cmd.heyaId),
    }),
    INVEST_ACADEMY: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => investInAcademy(world, cmd.heyaId, cmd.amount),
    }),
    HIRE_ACADEMY_STAFF: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => hireAcademyStaff(world, cmd.heyaId, cmd.role),
    }),
    PROMOTE_INTAKE: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => promoteIntake(world, cmd.heyaId, cmd.prospectId),
    }),
    MANAGE_ACADEMY: standardCommand(rt, {
      gate: (world, cmd) =>
        cmd.heyaId === world.playerHeyaId
          ? null
          : "command is only available for the player-owned heya",
      impacts: (world, cmd) => manageAcademy(world, cmd.heyaId, cmd.region, cmd.config),
    }),
  };
}
