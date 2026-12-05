/**
 * commands/standard.ts
 * ====================
 * The canonical command-handler shape, factored out of the per-domain
 * handler modules (Wave 8). Before this helper, ~50 handlers across
 * economy/governance/heya/recruitment repeated the identical plumbing:
 *
 *   if (rt.world) {
 *     if (!gate(...)) return { status: "rejected", reason: "..." };
 *     rt.world = resolveImpacts(rt.world, [serviceCall(rt.world, ...)]);
 *     rt.syncAndDigest();
 *     return { status: "applied" };
 *   }
 *   return { status: "rejected", reason: "no world loaded" };
 *
 * This module captures exactly that shape — nothing more. Handlers with
 * divergent behavior MUST stay explicit rather than contort into the
 * helper:
 *
 *   - conditional or absent syncAndDigest (e.g. partial-application paths),
 *   - result data payloads beyond status/reason,
 *   - multi-step service orchestration with interleaved branching,
 *   - async handlers,
 *   - rejection reasons computed mid-mutation.
 *
 * The gate convention: return a rejection-reason string to reject, or
 * null/undefined to proceed. Gates are pure predicates over (world, cmd) —
 * ownership checks, existence checks, state validation.
 */

import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { CommandResult, EngineCommand } from "@/engine/worker/types";
import type { WorkerRuntime } from "@/engine/worker/runtime";

export interface StandardCommandOpts<C extends EngineCommand> {
  /**
   * Optional gate — return a rejection reason to refuse the command, or
   * null/undefined to proceed. Evaluated before any mutation.
   */
  gate?: (world: WorldState, cmd: C) => string | null | undefined;
  /**
   * Sync mode after the impact resolves. Default "andDigest" — world sync
   * followed by digest emission, the canonical pair. "worldOnly" is for
   * command families whose writes provably cannot affect digest content
   * (bookmarks, tutorial flags — digestProjections never reads them), where
   * emitting a digest would be a pure-waste message. Anything more
   * conditional than this means the handler does not belong in the helper.
   */
  sync?: "andDigest" | "worldOnly";
  /**
   * Produce the impact(s) to apply. May compute conditionally — e.g. a
   * supplementary impact that only exists mid-basho belongs here as part
   * of the returned array, not as a reason to abandon the helper.
   */
  impacts: (world: WorldState, cmd: C) => StateImpact | StateImpact[];
}

/**
 * Build a standard-shape command handler. The returned handler closes over
 * the runtime, matching the per-module factory convention (`xxxCommands(rt)`
 * returns the handler map).
 */
export function standardCommand<C extends EngineCommand>(
  rt: WorkerRuntime,
  opts: StandardCommandOpts<C>
): (cmd: C) => CommandResult {
  return (cmd) => {
    const world = rt.world;
    if (!world) return { status: "rejected", reason: "no world loaded" };
    const rejection = opts.gate?.(world, cmd);
    if (rejection) return { status: "rejected", reason: rejection };
    const produced = opts.impacts(world, cmd);
    rt.world = resolveImpacts(world, Array.isArray(produced) ? produced : [produced]);
    if (opts.sync === "worldOnly") {
      rt.syncWorld();
    } else {
      rt.syncAndDigest();
    }
    return { status: "applied" };
  };
}
