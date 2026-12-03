/**
 * commands/types.ts
 * =================
 * Shared types for worker command handler modules.
 */

import type { CommandResult, EngineCommand } from "@/engine/worker/types";

/**
 * Handler outcome during the Wave 4 migration: unmigrated legacy handlers
 * still fall through with no COMMAND_RESULT, while migrated handlers return a
 * CommandResult. Contextual typing permits implementation bodies with no
 * explicit return even though the declared absent case is undefined. Tracked
 * by the migration ratchet (tests/unit/audit/commandResultMigration.test.ts).
 */
export type MaybeCommandResult = CommandResult | undefined;

/** Map of command type -> handler. Handler modules return partial maps. */
export type CommandHandlerMap = Partial<{
  [T in EngineCommand["type"]]: (
    cmd: Extract<EngineCommand, { type: T }>
  ) => MaybeCommandResult | Promise<MaybeCommandResult>;
}>;
