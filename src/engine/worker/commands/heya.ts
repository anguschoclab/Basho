/**
 * commands/heya.ts
 * ================
 * Stable-management commands: rikishi health/retirement, facilities,
 * mentorship, sparring pairs, diet, tsukebito, and training state.
 */

import type { EngineCommand } from "@/engine/worker/types";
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

function withdrawRikishiCmd(rt: WorkerRuntime, cmd: Cmd<"WITHDRAW_RIKISHI">) {
  if (rt.world) {
    // Ownership gate — same pattern as retireRikishiCmd: the UI only renders
    // withdrawal for the player's stable, but commands can arrive from any
    // caller and must not mutate NPC rikishi.
    if (!rikishiOwnedByPlayer(rt.world, cmd.rikishiId)) return;
    const impacts: StateImpact[] = [withdrawRikishi(rt.world, cmd.rikishiId)];
    // Post a gomenfuda (apology notice) when the player withdraws a
    // rikishi mid-basho. Without this, player-initiated withdrawals never
    // increment the gomenfuda count or trigger JSA sanctions — only
    // auto-injuries from phase01_week_health did. The gomenfuda UI
    // (GomenfudaStatusBadge, GovernancePage history) would show 0/3
    // forever regardless of how many rikishi the player withdrew.
    const r = rt.world.rikishi.get(cmd.rikishiId);
    const heya = r ? rt.world.heyas.get(r.heyaId) : undefined;
    if (r && heya && rt.world.cyclePhase === "active_basho") {
      const bashoName = rt.world.currentBashoName ?? "current";
      impacts.push(recordGomenfuda(rt.world, heya, r, bashoName, "injury"));
    }
    rt.world = resolveImpacts(rt.world, impacts);
    rt.syncAndDigest();
  }
}

function treatInjuryCmd(rt: WorkerRuntime, cmd: Cmd<"TREAT_INJURY">) {
  if (rt.world) {
    // Ownership gate — treatment debits the target's heya funds and heals it;
    // refuse commands aimed at rikishi outside the player's stable.
    if (!rikishiOwnedByPlayer(rt.world, cmd.rikishiId)) return;
    rt.world = resolveImpacts(rt.world, [treatInjury(rt.world, cmd.rikishiId, cmd.weeks)]);
    rt.syncAndDigest();
  }
}

function retireRikishiCmd(rt: WorkerRuntime, cmd: Cmd<"RETIRE_RIKISHI">) {
  if (rt.world) {
    // Ownership gate — the UI renders the button only for the player's
    // stable, but commands can arrive from any caller.
    const target = rt.world.rikishi.get(cmd.rikishiId);
    if (!target || target.heyaId !== rt.world.playerHeyaId) return;
    // 4-arg form: (id, year, reason, source) — the 2-arg overload treats
    // arg2 as the impact source and defaults year to DEFAULT_START_YEAR.
    const impact = retireRikishiImpact(cmd.rikishiId, rt.world.year, cmd.reason, "RETIRE_RIKISHI");
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function setRikishiDietCmd(rt: WorkerRuntime, cmd: Cmd<"SET_RIKISHI_DIET">) {
  if (rt.world) {
    if (!rikishiOwnedByPlayer(rt.world, cmd.rikishiId)) return;
    const impact = createImpactBuilder("setRikishiDiet")
      .updateRikishi(cmd.rikishiId, { diet: cmd.diet ?? undefined })
      .build();
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function setRikishiEffortCmd(rt: WorkerRuntime, cmd: Cmd<"SET_RIKISHI_EFFORT">) {
  if (rt.world) {
    if (!rikishiOwnedByPlayer(rt.world, cmd.rikishiId)) return;
    const impact = createImpactBuilder("setRikishiEffort")
      .updateRikishi(cmd.rikishiId, { effortLevel: cmd.effort })
      .build();
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function buyPhysioCmd(rt: WorkerRuntime, cmd: Cmd<"BUY_PHYSIO">) {
  if (rt.world) {
    // Ownership gate — physio debits the target's heya funds; refuse commands
    // aimed at rikishi outside the player's stable.
    if (!rikishiOwnedByPlayer(rt.world, cmd.rikishiId)) return;
    rt.world = resolveImpacts(rt.world, [buyPhysioSession(rt.world, cmd.rikishiId)]);
    rt.syncAndDigest();
  }
}

function setHeyaDietCmd(rt: WorkerRuntime, cmd: Cmd<"SET_HEYA_DIET">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const heya = rt.world.heyas.get(cmd.heyaId);
    if (!heya) return;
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
  }
}

function investInFacilityCmd(rt: WorkerRuntime, cmd: Cmd<"INVEST_IN_FACILITY">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = investInFacility(rt.world, cmd.heyaId, cmd.axis, cmd.points);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function buildInfrastructureCmd(rt: WorkerRuntime, cmd: Cmd<"BUILD_INFRASTRUCTURE">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = InfrastructureService.startConstruction(rt.world, cmd.heyaId, cmd.facilityId);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function repairInfrastructureCmd(rt: WorkerRuntime, cmd: Cmd<"REPAIR_INFRASTRUCTURE">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = repairFacility(rt.world, cmd.heyaId, cmd.facilityId);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function assignMentorCmd(rt: WorkerRuntime, cmd: Cmd<"ASSIGN_MENTOR">) {
  if (rt.world) {
    // Ownership gate — the impact writes both records (apprentice.mentorId,
    // mentor.menteeIds), so both parties must belong to the player's stable.
    if (
      !rikishiOwnedByPlayer(rt.world, cmd.mentorId) ||
      !rikishiOwnedByPlayer(rt.world, cmd.apprenticeId)
    ) {
      return;
    }
    const { ok, impact } = assignMentor(rt.world, cmd.apprenticeId, cmd.mentorId);
    if (!ok || !impact) return;
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function removeMentorCmd(rt: WorkerRuntime, cmd: Cmd<"REMOVE_MENTOR">) {
  if (rt.world) {
    // Ownership gate — clears the apprentice's mentorId (and the linked
    // mentor's menteeIds); refuse apprentices outside the player's stable.
    if (!rikishiOwnedByPlayer(rt.world, cmd.apprenticeId)) return;
    const impact = removeMentor(rt.world, cmd.apprenticeId);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function addSparringPairCmd(rt: WorkerRuntime, cmd: Cmd<"ADD_SPARRING_PAIR">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = assignSparringPair(rt.world, cmd.heyaId, cmd.aId, cmd.bId, rt.world.week);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function requestDegeikoCmd(rt: WorkerRuntime, cmd: Cmd<"REQUEST_DEGEIKO">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = requestDegeiko(rt.world, cmd.heyaId, cmd.targetHeyaId, cmd.rikishiIds);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function removeSparringPairCmd(rt: WorkerRuntime, cmd: Cmd<"REMOVE_SPARRING_PAIR">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = removeSparringPair(rt.world, cmd.heyaId, cmd.aId, cmd.bId);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function setTsukebitoCmd(rt: WorkerRuntime, cmd: Cmd<"SET_TSUKEBITO">) {
  if (rt.world) {
    // Ownership gate — tsukebitoIds are written onto the senior's record, so
    // the senior must belong to the player's stable. Junior eligibility
    // (same heya, junior rank) is enforced inside setTsukebito.
    if (!rikishiOwnedByPlayer(rt.world, cmd.seniorId)) return;
    // Apply each tsukebito ID sequentially — setTsukebito validates eligibility per junior
    let world = rt.world;
    for (const juniorId of cmd.tsukebitoIds) {
      const impact = setTsukebito(world, cmd.seniorId, juniorId);
      world = resolveImpacts(world, [impact]);
    }
    rt.world = world;
    rt.syncAndDigest();
  }
}

function removeTsukebitoCmd(rt: WorkerRuntime, cmd: Cmd<"REMOVE_TSUKEBITO">) {
  if (rt.world) {
    // Ownership gate — the senior's tsukebitoIds list is rewritten; refuse
    // seniors outside the player's stable.
    if (!rikishiOwnedByPlayer(rt.world, cmd.seniorId)) return;
    // Remove a single junior from this senior's tsukebito list.
    // SET_TSUKEBITO only appends (early-returns if already present), so it
    // cannot be used to remove — the Remove button must dispatch this.
    const impact = clearTsukebito(rt.world, cmd.seniorId, cmd.juniorId);
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

function setTrainingStateCmd(rt: WorkerRuntime, cmd: Cmd<"SET_TRAINING_STATE">) {
  if (rt.world) {
    if (cmd.heyaId !== rt.world.playerHeyaId) return;
    const impact = {
      entities: {
        trainingStateUpdates: new Map([[cmd.heyaId, cmd.trainingState]]),
      },
    };
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncWorld();
  }
}

function setKeshoConfigCmd(rt: WorkerRuntime, cmd: Cmd<"SET_KESHO_CONFIG">) {
  if (rt.world) {
    // Ownership gate — kesho customization is player-stable only. Reject a
    // foreign-owned rikishi, but keep the legacy keyed write for ids absent
    // from the map (customKeshoConfigs is keyed by rikishiId, not gated on
    // entity existence — a dangling entry is harmless).
    const target = rt.world.rikishi.get(cmd.rikishiId);
    if (rt.world.playerHeyaId && target && target.heyaId !== rt.world.playerHeyaId) return;
    // Canonical write through the impact pipeline — a direct `rt.world = {...}`
    // spread bypassed resolveImpacts (same non-canonical class fixed in V18).
    const impact = createImpactBuilder("setKeshoConfig")
      .updateWorldField("customKeshoConfigs", {
        ...(rt.world.customKeshoConfigs || {}),
        [cmd.rikishiId]: cmd.config,
      })
      .build();
    rt.world = resolveImpacts(rt.world, [impact]);
    rt.syncAndDigest();
  }
}

export function heyaCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    WITHDRAW_RIKISHI: (cmd) => withdrawRikishiCmd(rt, cmd),
    TREAT_INJURY: (cmd) => treatInjuryCmd(rt, cmd),
    RETIRE_RIKISHI: (cmd) => retireRikishiCmd(rt, cmd),
    SET_HEYA_DIET: (cmd) => setHeyaDietCmd(rt, cmd),
    SET_RIKISHI_DIET: (cmd) => setRikishiDietCmd(rt, cmd),
    SET_RIKISHI_EFFORT: (cmd) => setRikishiEffortCmd(rt, cmd),
    BUY_PHYSIO: (cmd) => buyPhysioCmd(rt, cmd),
    INVEST_IN_FACILITY: (cmd) => investInFacilityCmd(rt, cmd),
    BUILD_INFRASTRUCTURE: (cmd) => buildInfrastructureCmd(rt, cmd),
    REPAIR_INFRASTRUCTURE: (cmd) => repairInfrastructureCmd(rt, cmd),
    ASSIGN_MENTOR: (cmd) => assignMentorCmd(rt, cmd),
    REMOVE_MENTOR: (cmd) => removeMentorCmd(rt, cmd),
    ADD_SPARRING_PAIR: (cmd) => addSparringPairCmd(rt, cmd),
    REMOVE_SPARRING_PAIR: (cmd) => removeSparringPairCmd(rt, cmd),
    REQUEST_DEGEIKO: (cmd) => requestDegeikoCmd(rt, cmd),
    SET_TSUKEBITO: (cmd) => setTsukebitoCmd(rt, cmd),
    REMOVE_TSUKEBITO: (cmd) => removeTsukebitoCmd(rt, cmd),
    SET_TRAINING_STATE: (cmd) => setTrainingStateCmd(rt, cmd),
    SET_KESHO_CONFIG: (cmd) => setKeshoConfigCmd(rt, cmd),
    PLAYER_FOUND_STABLE: () => {
      if (rt.world) {
        const builder = createImpactBuilder("playerFoundStable");
        if (foundPlayerStable(rt.world, builder)) {
          rt.world = resolveImpacts(rt.world, [builder.build()]);
          rt.syncAndDigest();
        }
      }
    },
  };
}
