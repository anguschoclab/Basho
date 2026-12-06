/**
 * commands/lifecycle.ts
 * =====================
 * World lifecycle commands: world init/load, day ticking, multi-day
 * advance, and pause/resume control.
 */

import type { WorldState } from "@/engine/types/world";
import { tickOrchestrator, advanceDaysFastOrchestrator } from "@/engine/tick/tickOrchestrator";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { isForeign } from "@/engine/utils/identity";
import { shouldHaltAdvance } from "@/engine/npc/decision/shouldHaltAdvance";
import { clearQueryCaches } from "@/engine/core/queries";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { applyOyakataCreationConfig } from "@/engine/generation/applyOyakataConfig";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { issueYearlyObjectives } from "@/engine/objectives/ObjectivesService";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { CommandHandlerMap } from "@/engine/worker/commands/types";
import type { CommandResult } from "@/engine/worker/types";

/**
 * Adapter matching the { seed, playerConfig? } call shape used in this worker.
 * Initializes a new game world.
 *
 * @param {Object} opts - Generation options.
 * @param {string} opts.seed - The random seed for world generation.
 * @param {Object} [opts.playerConfig] - Optional player configuration.
 * @param {string} [opts.playerConfig.heyaId] - Optional starting heya ID for the player.
 * @returns {WorldState} The newly generated world state.
 */
function generateWorld(opts: {
  seed: string;
  playerConfig?: {
    heyaId?: string;
    oyakataConfig?: import("@/engine/types/oyakata").OyakataCreationConfig;
  };
}) {
  let world = generateInitialWorld(opts.seed);
  if (opts.playerConfig?.heyaId && opts.playerConfig.heyaId !== world.playerHeyaId) {
    world.playerHeyaId = opts.playerConfig.heyaId; // @world-builder
    // WorldFactory computed the _populationTarget seed against its
    // placeholder playerHeyaId (first generated heya) — recompute so the
    // player's actual stable is the excluded one in the persisted seed.
    let targetPop = 0;
    for (const h of world.heyas.values()) {
      if (h.id !== world.playerHeyaId) targetPop += getHeyaRosterTarget(h);
    }
    world.runtime.populationTarget = targetPop; // @world-builder
  }
  if (opts.playerConfig?.oyakataConfig && world.playerHeyaId) {
    world = applyOyakataCreationConfig(world, world.playerHeyaId, opts.playerConfig.oyakataConfig);
  }
  // Career-start objectives: previously issued only at the first yearly
  // boundary, leaving the entire first year directionless. Issuing here —
  // after applyOyakataCreationConfig writes settings.careerMode, so the
  // service's career/sandbox gate reads the final mode — is idempotent
  // (issuedYear skip), so the first January boundary will not double-issue.
  world = resolveImpacts(world, [issueYearlyObjectives(world)]);
  return world;
}

/**
 * Migrates old save format to work with Phase J citizenship rules.
 * Back-computes joinedHeyaDate for existing rikishi if missing.
 *
 * @param {WorldState} world - The world state to migrate.
 * @returns {WorldState} The migrated world state.
 */
function migrateWorldState(world: WorldState): WorldState {
  const currentYear = world.year;
  let rikishiChanged = false;
  const nextRikishi = new Map(world.rikishi);

  for (const [id, r] of nextRikishi) {
    let nextR = r;
    if (!r.joinedHeyaDate) {
      nextR = { ...nextR, joinedHeyaDate: String(currentYear - 5) };
      rikishiChanged = true;
    }
    if (!r.citizenshipStatus) {
      nextR = {
        ...nextR,
        citizenshipStatus: !isForeign(r) ? "native" : "foreign",
      };
      rikishiChanged = true;
    }
    if (nextR !== r) {
      nextRikishi.set(id, nextR);
    }
  }

  // V21-07: saves written while TalentCandidate.poolType was missing have
  // candidates with no pipeline tag — the maintenance eligibility shift
  // (university +2y / foreign +3y) reads undefined and never fires. Pool
  // membership is the source of truth; backfill from it. Both the legacy
  // `talentPool` and current `candidatePool` containers are serialized and
  // can hold candidates.
  let poolChanged = false;
  const backfilled = {
    talentPool: world.recruitment.talentPool,
    candidatePool: world.recruitment.candidatePool,
  };
  for (const key of ["talentPool", "candidatePool"] as const) {
    const pool = backfilled[key];
    if (!pool?.candidates || !pool.pools) continue;
    let candidates: typeof pool.candidates | null = null;
    for (const [pt, poolState] of Object.entries(pool.pools)) {
      for (const id of [
        ...(poolState.candidatesVisible ?? []),
        ...(poolState.candidatesHidden ?? []),
      ]) {
        const c = (candidates ?? pool.candidates)[id];
        if (c && !c.poolType) {
          candidates ??= { ...pool.candidates };
          candidates[id] = { ...c, poolType: pt as typeof c.poolType };
          poolChanged = true;
        }
      }
    }
    if (candidates) backfilled[key] = { ...pool, candidates };
  }

  if (!rikishiChanged && !poolChanged) return world;
  return {
    ...world,
    ...(rikishiChanged ? { rikishi: nextRikishi } : {}),
    ...(poolChanged
      ? {
          recruitment: {
            ...world.recruitment,
            talentPool: backfilled.talentPool,
            candidatePool: backfilled.candidatePool,
          },
        }
      : {}),
  };
}

export function lifecycleCommands(rt: WorkerRuntime): CommandHandlerMap {
  return {
    START_WORLD: (cmd) => {
      rt.world = generateWorld({
        seed: cmd.seed,
        playerConfig: { heyaId: cmd.playerHeyaId, oyakataConfig: cmd.oyakataConfig },
      });
      // B4.1.1: Sync world back to main thread so the reducer can load it.
      // This makes the worker the single source of truth — the main thread
      // no longer generates worlds independently.
      rt.syncWorld();
      rt.emitDigest();
      return { status: "applied" };
    },
    LOAD_WORLD: (cmd) => {
      // V7-B13: drop any per-week memoized query state from the previous world.
      clearQueryCaches();
      rt.world = migrateWorldState(cmd.world);
      rt.emitDigest();
      if (typeof cmd.clientRevision === "number") {
        rt.post({ type: "WORLD_SYNCED", clientRevision: cmd.clientRevision });
      }
      return { status: "applied" };
    },
    TICK_DAY: (): CommandResult => {
      if (!rt.world) return { status: "rejected", reason: "no world loaded" };
      rt.world = tickOrchestrator(rt.world);
      rt.syncAndDigest();
      return { status: "applied" };
    },
    TICK_MULTIPLE_DAYS: async (cmd) => {
      if (!rt.world) return { status: "rejected" as const, reason: "no world loaded" };
      {
        const days = cmd.days;
        // Use fast path (skip daily micro-phases) only for week+ advances.
        // Short advances (2-6 days) should run full daily micro-phases for correctness.
        const useFast = days >= 7;
        const chunk = useFast ? 7 : 1;

        for (let i = 0; i < days; i += chunk) {
          // B4.1.4 INVARIANT: simPaused is ONLY read here at the loop top,
          // never inside the chunk processing below. This ensures pause is
          // strictly between-chunk — currentWorld is not yet advanced when
          // the retry occurs, so no partial advancement can be re-run.
          if (rt.simPaused) {
            // Yield control and resume on next iteration when RESUME_SIM clears the flag
            await new Promise((resolve) => setTimeout(resolve, 100));
            i -= chunk; // retry same chunk
            continue;
          }

          const remaining = days - i;
          const step = Math.min(chunk, remaining);

          if (useFast) {
            rt.world = advanceDaysFastOrchestrator(rt.world, step);
          } else {
            for (let j = 0; j < step; j++) {
              rt.world = tickOrchestrator(rt.world);
            }
          }

          if (shouldHaltAdvance(rt.world)) {
            rt.post({
              type: "PROGRESS",
              message: `Paused for a decision on day ${i + step} of ${days}.`,
              current: i + step,
              total: days,
            });
            break;
          }

          if (i % 7 === 0 || i + step >= days) {
            rt.post({
              type: "PROGRESS",
              message: `Advancing day ${i + step} of ${days}...`,
              current: i + step,
              total: days,
            });
          }
        }

        rt.syncAndDigest();
        return { status: "applied" as const };
      }
    },
    PAUSE_SIM: () => {
      rt.simPaused = true;
      rt.post({ type: "PROGRESS", message: "Simulation paused", current: 0, total: 0 });
      return { status: "applied" as const };
    },
    RESUME_SIM: () => {
      rt.simPaused = false;
      rt.post({ type: "PROGRESS", message: "Simulation resumed", current: 0, total: 0 });
      return { status: "applied" as const };
    },
  };
}
