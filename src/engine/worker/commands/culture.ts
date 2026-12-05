import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { isValidCivilDate } from "@/engine/calendar/civilDate";
import { commitCulturalAction, type CulturalActionRequest } from "@/engine/uranai/culturalActions";
import type { CommandResult, EngineCommand } from "@/engine/worker/types";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import type { WorldState } from "@/engine/types/world";

type Cmd<T extends EngineCommand["type"]> = Extract<EngineCommand, { type: T }>;

function playerHeyaGate(world: WorldState, heyaId: string): string | undefined {
  if (!world.playerHeyaId) return undefined;
  if (heyaId !== world.playerHeyaId) return "command is only available for the player-owned heya";
  if (!world.heyas.has(heyaId)) return "heya not found";
  return undefined;
}

function noWorld(): CommandResult {
  return { status: "rejected", reason: "no world loaded" };
}

function executeCultureAction(
  rt: WorkerRuntime,
  request: Omit<CulturalActionRequest, "date" | "actor"> & { date?: CulturalActionRequest["date"] }
): CommandResult {
  if (!rt.world) return noWorld();
  const gate = playerHeyaGate(rt.world, request.actorHeyaId);
  if (gate) return { status: "rejected", reason: gate };
  const date = request.date ?? getWorldCivilDate(rt.world);
  const committed = commitCulturalAction(rt.world, { ...request, date, actor: "player" });
  if (committed.result.status === "rejected") {
    return { status: "rejected", reason: committed.result.reason ?? "cultural action rejected" };
  }
  rt.world = resolveImpacts(rt.world, [committed.impact]);
  rt.syncAndDigest();
  return { status: "applied" };
}

function setRitualPolicyCmd(rt: WorkerRuntime, cmd: Cmd<"SET_RITUAL_POLICY">): CommandResult {
  if (!rt.world) return noWorld();
  const gate = playerHeyaGate(rt.world, cmd.heyaId);
  if (gate) return { status: "rejected", reason: gate };
  if (!["respectful", "casual", "traditional", "skeptical"].includes(cmd.policy.observance)) {
    return { status: "rejected", reason: "invalid ritual observance" };
  }
  if (!Number.isFinite(cmd.policy.weeklyBudgetYen) || cmd.policy.weeklyBudgetYen < 0) {
    return { status: "rejected", reason: "invalid cultural budget" };
  }
  const impact = createImpactBuilder("setRitualPolicy")
    .patchHeyaCulture(cmd.heyaId, { ritualPolicy: cmd.policy })
    .build();
  rt.world = resolveImpacts(rt.world, [impact]);
  rt.syncAndDigest();
  return { status: "applied" };
}

function consultUranaiCmd(rt: WorkerRuntime, cmd: Cmd<"CONSULT_URANAI">): CommandResult {
  return executeCultureAction(rt, {
    kind: "consultation",
    actorHeyaId: cmd.heyaId,
    targetPersonId: cmd.targetPersonId,
    tradition: cmd.tradition,
  });
}

function performRitualCmd(rt: WorkerRuntime, cmd: Cmd<"PERFORM_RITUAL">): CommandResult {
  return executeCultureAction(rt, {
    kind: "ritual",
    actorHeyaId: cmd.heyaId,
    targetPersonId: cmd.targetPersonId,
    ritual: cmd.ritual,
  });
}

function scheduleCulturalEventCmd(
  rt: WorkerRuntime,
  cmd: Cmd<"SCHEDULE_CULTURAL_EVENT">
): CommandResult {
  if (!isValidCivilDate(cmd.date)) return { status: "rejected", reason: "invalid scheduled date" };
  return executeCultureAction(rt, {
    kind: "scheduled_event",
    actorHeyaId: cmd.heyaId,
    targetPersonId: cmd.targetPersonId,
    eventKind: cmd.eventKind,
    date: cmd.date,
  });
}

export function cultureCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    SET_RITUAL_POLICY: (cmd) => setRitualPolicyCmd(rt, cmd),
    CONSULT_URANAI: (cmd) => consultUranaiCmd(rt, cmd),
    PERFORM_RITUAL: (cmd) => performRitualCmd(rt, cmd),
    SCHEDULE_CULTURAL_EVENT: (cmd) => scheduleCulturalEventCmd(rt, cmd),
  };
}
