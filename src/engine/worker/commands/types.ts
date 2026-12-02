/**
 * commands/types.ts
 * =================
 * Shared types for worker command handler modules.
 */

import type { CommandResult, EngineCommand } from "@/engine/worker/types";

/**
 * Handler outcome during the Wave 4 migration: unmigrated legacy handlers
 * still fall through with no return (void) and post no COMMAND_RESULT, while
 * migrated handlers return a CommandResult. `void` in the union is intentional
 * and required — it is the honest type of a fall-through handler. Tracked by
 * the migration ratchet (tests/unit/audit/commandResultMigration.test.ts).
 */
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
export type MaybeCommandResult = void | CommandResult;

/** Map of command type -> handler. Handler modules return partial maps. */
export type CommandHandlerMap = Partial<{
  [T in EngineCommand["type"]]: (
    cmd: Extract<EngineCommand, { type: T }>
  ) => MaybeCommandResult | Promise<MaybeCommandResult>;
}>;
