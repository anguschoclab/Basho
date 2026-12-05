/**
 * commands/heya.ts
 * ================
 * Stable-management commands: rikishi health/retirement, facilities,
 * mentorship, sparring pairs, diet, tsukebito, and training state.
 */

import type { CommandResult, EngineCommand } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import { withdrawRikishi, treatInjury } from "@/engine/health/HealthActions";
import { recordGomenfuda } from "@/engine/governance/services/GomenfudaService";
import { investInFacility } from "@/engine/economy/facilities";
import { InfrastructureService } from "@/engine/economy/InfrastructureService";
import { repairFacility } from "@/engine/economy/facilityWear";
import { assignMentor } from "@/engine/legacy/lineage";
import { removeMentor } from "@/engine/training/MentorshipService";
import { assignSparringPair, removeSparringPair } from "@/engine/training/SparringService";
import { requestDegeiko } from "@/engine/training/DegeikoService";
import { setTsukebito, clearTsukebito } from "@/engine/training/TsukebitoService";
import { updateHeyaInWorld } from "@/engine/core/queries";
import { retireRikishiImpact, createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { buyPhysioSession } from "@/engine/health/physioPurchase";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { foundPlayerStable } from "@/engine/lifecycle/playerFounding";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import { standardCommand } from "@/engine/worker/commands/standard";

type Cmd<T extends EngineCommand["type"]> = Extract<EngineCommand, { type: T }>;

/**
 * V18 ownership gate — rikishi-keyed commands must not mutate rikishi
 * outside the player's stable. Fail-closed once a player heya exists
 * (missing or foreign targets are rejected); when the world has no player
 * heya at all there is no ownership context to gate against and the command
 * applies unguarded (pre-V18 behavior — keeps player-less worker contexts
 * like save replay/tooling working).
 */
function rikishiOwnedByPlayer(world: WorldState, rikishiId: string): boolean {
  const owner = world.playerHeyaId;
  if (!owner) return true;
  const target = world.rikishi.get(rikishiId);
  return !!target && target.heyaId === owner;
}

const withdrawRikishiCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"WITHDRAW_RIKISHI">>(rt, {
    // Ownership gate — same pattern as retireRikishiCmd: the UI only renders
    // withdrawal for the player's stable, but commands can arrive from any
    // caller and must not mutate NPC rikishi.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    impacts: (world, cmd) => {
      const impacts: StateImpact[] = [withdrawRikishi(world, cmd.rikishiId)];
      // Post a gomenfuda (apology notice) when the player withdraws a
      // rikishi mid-basho. Without this, player-initiated withdrawals never
      // increment the gomenfuda count or trigger JSA sanctions — only
      // auto-injuries from phase01_week_health did. The gomenfuda UI
      // (GomenfudaStatusBadge, GovernancePage history) would show 0/3
      // forever regardless of how many rikishi the player withdrew.
      const r = world.rikishi.get(cmd.rikishiId);
      const heya = r ? world.heyas.get(r.heyaId) : undefined;
      if (r && heya && world.cyclePhase === "active_basho") {
        const bashoName = world.competition.bashoName ?? "current";
        impacts.push(recordGomenfuda(world, heya, r, bashoName, "injury"));
      }
      return impacts;
    },
  });

const treatInjuryCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"TREAT_INJURY">>(rt, {
    // Ownership gate — treatment debits the target's heya funds and heals it;
    // refuse commands aimed at rikishi outside the player's stable.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    impacts: (world, cmd) => treatInjury(world, cmd.rikishiId, cmd.weeks),
  });

const retireRikishiCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"RETIRE_RIKISHI">>(rt, {
    // Ownership gate — the UI renders the button only for the player's
    // stable, but commands can arrive from any caller.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    // 4-arg form: (id, year, reason, source) — the 2-arg overload treats
    // arg2 as the impact source and defaults year to DEFAULT_START_YEAR.
    impacts: (world, cmd) => retireRikishiImpact(cmd.rikishiId, world.year, cmd.reason, "RETIRE_RIKISHI"),
  });

const setRikishiDietCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"SET_RIKISHI_DIET">>(rt, {
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    impacts: (_world, cmd) =>
      createImpactBuilder("setRikishiDiet")
        .updateRikishi(cmd.rikishiId, { diet: cmd.diet ?? undefined })
        .build(),
  });

const setRikishiEffortCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"SET_RIKISHI_EFFORT">>(rt, {
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    impacts: (_world, cmd) =>
      createImpactBuilder("setRikishiEffort")
        .updateRikishi(cmd.rikishiId, { effortLevel: cmd.effort })
        .build(),
  });

const buyPhysioCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"BUY_PHYSIO">>(rt, {
    // Ownership gate — physio debits the target's heya funds; refuse commands
    // aimed at rikishi outside the player's stable.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.rikishiId) ? null : "rikishi does not belong to a player-owned heya"),
    impacts: (world, cmd) => buyPhysioSession(world, cmd.rikishiId),
  });

function setHeyaDietCmd(rt: WorkerRuntime, cmd: Cmd<"SET_HEYA_DIET">): CommandResult {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId)
      return { status: "rejected", reason: "command is only available for the player-owned heya" };
    const heya = rt.world.heyas.get(cmd.heyaId);
    if (!heya) return { status: "rejected", reason: "heya not found" };
    const welfareState = heya.welfareState
      ? { ...heya.welfareState, activeDiet: cmd.diet }
      : {
          welfareRisk: 0,
          activeDiet: cmd.diet,
          complianceState: "compliant" as const,
          weeksInState: 0,
        };
    rt.world = updateHeyaInWorld(rt.world, cmd.heyaId, { welfareState });
    rt.syncAndDigest();
    return { status: "applied" };
  }
  return { status: "rejected", reason: "no world loaded" };
}

const investInFacilityCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"INVEST_IN_FACILITY">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => investInFacility(world, cmd.heyaId, cmd.axis, cmd.points),
  });

const buildInfrastructureCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"BUILD_INFRASTRUCTURE">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => InfrastructureService.startConstruction(world, cmd.heyaId, cmd.facilityId),
  });

const repairInfrastructureCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"REPAIR_INFRASTRUCTURE">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => repairFacility(world, cmd.heyaId, cmd.facilityId),
  });

function assignMentorCmd(rt: WorkerRuntime, cmd: Cmd<"ASSIGN_MENTOR">): CommandResult {
  if (rt.world) {
    // Ownership gate — the impact writes both records (apprentice.mentorId,
    // mentor.menteeIds), so both parties must belong to the player's stable.
    if (
      !rikishiOwnedByPlayer(rt.world, cmd.mentorId) ||
      !rikishiOwnedByPlayer(rt.world, cmd.apprenticeId)
    ) {
      return {
        status: "rejected",
        reason: "mentor and apprentice must both belong to a player-owned heya",
      };
    }
    const { ok, impact } = assignMentor(rt.world, cmd.apprenticeId, cmd.mentorId);
    if (!ok || !impact)
      return { status: "rejected", reason: "mentor assignment is not valid for this pair" };
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
    return { status: "applied" };
  }
  return { status: "rejected", reason: "no world loaded" };
}

const removeMentorCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"REMOVE_MENTOR">>(rt, {
    // Ownership gate — clears the apprentice's mentorId (and the linked
    // mentor's menteeIds); refuse apprentices outside the player's stable.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.apprenticeId) ? null : "apprentice does not belong to a player-owned heya"),
    impacts: (world, cmd) => removeMentor(world, cmd.apprenticeId),
  });

const addSparringPairCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"ADD_SPARRING_PAIR">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => assignSparringPair(world, cmd.heyaId, cmd.aId, cmd.bId, world.week),
  });

const requestDegeikoCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"REQUEST_DEGEIKO">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => requestDegeiko(world, cmd.heyaId, cmd.targetHeyaId, cmd.rikishiIds),
  });

const removeSparringPairCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"REMOVE_SPARRING_PAIR">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (world, cmd) => removeSparringPair(world, cmd.heyaId, cmd.aId, cmd.bId),
  });

function setTsukebitoCmd(rt: WorkerRuntime, cmd: Cmd<"SET_TSUKEBITO">): CommandResult {
  if (rt.world) {
    // Ownership gate — tsukebitoIds are written onto the senior's record, so
    // the senior must belong to the player's stable. Junior eligibility
    // (same heya, junior rank) is enforced inside setTsukebito.
    if (!rikishiOwnedByPlayer(rt.world, cmd.seniorId))
      return { status: "rejected", reason: "senior does not belong to a player-owned heya" };
    // Apply each tsukebito ID sequentially — setTsukebito validates eligibility per junior
    let world = rt.world;
    for (const juniorId of cmd.tsukebitoIds) {
      const impact = setTsukebito(world, cmd.seniorId, juniorId);
      world = resolveImpacts(world, [impact]);
    }
    rt.world = world;
    rt.syncAndDigest();
    return { status: "applied" };
  }
  return { status: "rejected", reason: "no world loaded" };
}

const removeTsukebitoCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"REMOVE_TSUKEBITO">>(rt, {
    // Ownership gate — the senior's tsukebitoIds list is rewritten; refuse
    // seniors outside the player's stable.
    gate: (world, cmd) => (rikishiOwnedByPlayer(world, cmd.seniorId) ? null : "senior does not belong to a player-owned heya"),
    // Remove a single junior from this senior's tsukebito list.
    // SET_TSUKEBITO only appends (early-returns if already present), so it
    // cannot be used to remove — the Remove button must dispatch this.
    impacts: (world, cmd) => clearTsukebito(world, cmd.seniorId, cmd.juniorId),
  });

const setTrainingStateCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"SET_TRAINING_STATE">>(rt, {
    gate: (world, cmd) =>
      cmd.heyaId === world.playerHeyaId ? null : "command is only available for the player-owned heya",
    impacts: (_world, cmd) => ({
      entities: {
        trainingStateUpdates: new Map([[cmd.heyaId, cmd.trainingState]]),
      },
    }),
  });

const setKeshoConfigCmd = (rt: WorkerRuntime) =>
  standardCommand<Cmd<"SET_KESHO_CONFIG">>(rt, {
    // Ownership gate — kesho customization is player-stable only. Reject a
    // foreign-owned rikishi, but keep the legacy keyed write for ids absent
    // from the map (customKeshoConfigs is keyed by rikishiId, not gated on
    // entity existence — a dangling entry is harmless).
    gate: (world, cmd) => {
      const target = world.rikishi.get(cmd.rikishiId);
      return world.playerHeyaId && target && target.heyaId !== world.playerHeyaId
        ? "kesho config is only available for player-owned rikishi"
        : null;
    },
    // Canonical write through the impact pipeline — a direct `rt.world = {...}`
    // spread bypassed resolveImpacts (same non-canonical class fixed in V18).
    impacts: (world, cmd) =>
      createImpactBuilder("setKeshoConfig")
        .updateTraining({
          customKeshoConfigs: {
            ...(world.training?.customKeshoConfigs || {}),
            [cmd.rikishiId]: cmd.config,
          },
        })
        .build(),
  });

export function heyaCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    WITHDRAW_RIKISHI: withdrawRikishiCmd(rt),
    TREAT_INJURY: treatInjuryCmd(rt),
    RETIRE_RIKISHI: retireRikishiCmd(rt),
    SET_HEYA_DIET: (cmd) => setHeyaDietCmd(rt, cmd),
    SET_RIKISHI_DIET: setRikishiDietCmd(rt),
    SET_RIKISHI_EFFORT: setRikishiEffortCmd(rt),
    BUY_PHYSIO: buyPhysioCmd(rt),
    INVEST_IN_FACILITY: investInFacilityCmd(rt),
    BUILD_INFRASTRUCTURE: buildInfrastructureCmd(rt),
    REPAIR_INFRASTRUCTURE: repairInfrastructureCmd(rt),
    ASSIGN_MENTOR: (cmd) => assignMentorCmd(rt, cmd),
    REMOVE_MENTOR: removeMentorCmd(rt),
    ADD_SPARRING_PAIR: addSparringPairCmd(rt),
    REMOVE_SPARRING_PAIR: removeSparringPairCmd(rt),
    REQUEST_DEGEIKO: requestDegeikoCmd(rt),
    SET_TSUKEBITO: (cmd) => setTsukebitoCmd(rt, cmd),
    REMOVE_TSUKEBITO: removeTsukebitoCmd(rt),
    SET_TRAINING_STATE: setTrainingStateCmd(rt),
    SET_KESHO_CONFIG: setKeshoConfigCmd(rt),
    PLAYER_FOUND_STABLE: () => {
      if (rt.world) {
        const builder = createImpactBuilder("playerFoundStable");
        if (foundPlayerStable(rt.world, builder)) {
          rt.world = resolveImpacts(rt.world, [builder.build()]);
          rt.syncAndDigest();
          return { status: "applied" };
        }
        return { status: "rejected", reason: "player stable founding conditions are not met" };
      }
      return { status: "rejected", reason: "no world loaded" };
    },
  };
}
