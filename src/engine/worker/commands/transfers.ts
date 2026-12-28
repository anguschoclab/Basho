/**
 * Transfer market command handlers (C10.8 — L4B).
 *
 * LIST_FOR_TRANSFER / MAKE_TRANSFER_OFFER / WITHDRAW_TRANSFER through the
 * canonical command path: ownership gates first, service validation surfaced
 * as exact rejection reasons, impact composition + syncAndDigest on success.
 * NPC sellers evaluate player offers through the identical acceptance
 * function the market phase uses — parity is structural.
 */
import type { EngineCommand } from "@/engine/worker/types";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import type { CommandResult } from "@/engine/worker/types";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  listRikishiForTransfer,
  makeTransferOffer,
  withdrawTransferListing,
} from "@/engine/transfers/stateMachine";

type TransferCommand = Extract<
  EngineCommand,
  { type: "LIST_FOR_TRANSFER" | "MAKE_TRANSFER_OFFER" | "WITHDRAW_TRANSFER" }
>;

function transferCommand(
  rt: WorkerRuntime,
  run: (world: NonNullable<WorkerRuntime["world"]>, cmd: TransferCommand) => { ok: boolean; reason?: string; impact?: Parameters<typeof resolveImpacts>[1][number] }
): (cmd: TransferCommand) => CommandResult {
  return (cmd) => {
    const world = rt.world;
    if (!world) return { status: "rejected", reason: "no world loaded" };
    if (cmd.heyaId !== world.playerHeyaId)
      return { status: "rejected", reason: "command is only available for the player-owned heya" };
    const res = run(world, cmd);
    if (!res.ok || !res.impact) return { status: "rejected", reason: res.reason ?? "invalid" };
    rt.world = resolveImpacts(world, [res.impact]);
    rt.syncAndDigest();
    return { status: "applied" };
  };
}

export function transferCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    LIST_FOR_TRANSFER: transferCommand(rt, (world, cmd) => {
      const c = cmd as Extract<TransferCommand, { type: "LIST_FOR_TRANSFER" }>;
      const res = listRikishiForTransfer(world, c.heyaId, c.rikishiId);
      // Consent refusal is a contractual outcome, not a command failure: the
      // incident cost (restlessness +15) lands in the world either way, so
      // the impact applies and the player reads the refusal in the news.
      if (!res.ok && res.impact) return { ok: true, impact: res.impact };
      return res;
    }),
    MAKE_TRANSFER_OFFER: transferCommand(rt, (world, cmd) => {
      const c = cmd as Extract<TransferCommand, { type: "MAKE_TRANSFER_OFFER" }>;
      return makeTransferOffer(world, c.listingId, c.heyaId, c.amountYen);
    }),
    WITHDRAW_TRANSFER: transferCommand(rt, (world, cmd) => {
      const c = cmd as Extract<TransferCommand, { type: "WITHDRAW_TRANSFER" }>;
      return withdrawTransferListing(world, c.heyaId, c.listingId);
    }),
  };
}
