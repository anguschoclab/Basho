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
          rt.emitDigest();
          rt.syncWorld();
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
          rt.emitDigest();
          rt.syncWorld();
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
          rt.emitDigest();
          rt.syncWorld();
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
          rt.emitDigest();
          rt.syncWorld();
          return { status: "applied" };
        } else {
          rt.post({ type: "ERROR", message: result.reason || "Poach failed" });
          return { status: "rejected", reason: result.reason || "Poach failed" };
        }
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    SET_SCOUTING_INVESTMENT: (cmd) => {
      if (rt.world) {
        // Scouting targets NPC rikishi by design, so there is no ownership
        // gate here — but the write must flow through the canonical impact
        // pipeline like every sibling command (V18-S7: the old in-place
        // mutation corrupted the input world shared with pre-command state).
        const impact = setScoutingInvestment(rt.world, cmd.rikishiId, cmd.investment);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    ...academyCommandHandlers(rt),
    SEND_SCOUT: (cmd) => {
      if (rt.world) {
        // Ownership gate — the mission debits the heya's funds; only the
        // player's stable may dispatch scouts.
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = sendScout(rt.world, cmd.heyaId, cmd.scoutStaffId, cmd.tier);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}

/** Academy command handlers — all player-heya-gated spend actions. */
function academyCommandHandlers(rt: WorkerRuntime): CommandHandlerMap {
  return {
    BUILD_FOREIGN_ACADEMY: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = WorldCircuitService.buildForeignAcademy(rt.world, cmd.heyaId, cmd.region);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    BUILD_YOUTH_ACADEMY: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = buildYouthAcademy(rt.world, cmd.heyaId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    UPGRADE_YOUTH_ACADEMY: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = upgradeYouthAcademy(rt.world, cmd.heyaId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    INVEST_ACADEMY: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = investInAcademy(rt.world, cmd.heyaId, cmd.amount);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    HIRE_ACADEMY_STAFF: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = hireAcademyStaff(rt.world, cmd.heyaId, cmd.role);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    PROMOTE_INTAKE: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = promoteIntake(rt.world, cmd.heyaId, cmd.prospectId);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
    MANAGE_ACADEMY: (cmd) => {
      if (rt.world) {
        if (cmd.heyaId !== rt.world.playerHeyaId)
          return {
            status: "rejected",
            reason: "command is only available for the player-owned heya",
          };
        const impact = manageAcademy(rt.world, cmd.heyaId, cmd.region, cmd.config);
        rt.world = resolveImpacts(rt.world, [impact]);
        rt.syncAndDigest();
        return { status: "applied" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}
