/**
 * boundHistoryArrays.ts
 * ======================
 * Caps world.history, world.awardLog, world.governanceLog,
 * world.encouragementLog, and world.almanacSnapshots at rolling
 * windows to prevent unbounded growth across 25-year simulations (B2.5).
 *
 * Older almanac snapshots are already written to cold storage at basho time
 * (see BashoHistory.ts → archiveBanzuke), so truncating the hot array does
 * not lose data — it only bounds the in-memory / in-save window.
 */

import type { WorldState } from "@/engine/types/world";

/** Maximum number of basho results to retain in world.history. */
export const HISTORY_MAX_ENTRIES = 500;

/**
 * D27-R3 — hot-window cap for the basho ledger specifically. The shared 500
 * cap binds at year 83, decorative at any real horizon, while every hot
 * consumer reads at most one year of depth (UI slice(-6); current-year
 * filters; last-entry lookups) and career-depth consumers were migrated to
 * the persistently complete historyIndex. Cold storage archives the full
 * BashoResult substrate (keyBouts/PBP included) at basho time
 * (`archiveAwards`), so the windowed tail loses nothing. 12 entries = two
 * full years of basho — double the deepest hot read.
 */
export const LEDGER_HOT_WINDOW_ENTRIES = 12;

/**
 * Maximum number of almanac snapshots to retain in world.almanacSnapshots.
 * One year = 6 bashos, so 6 snapshots ≈ one year of hot almanac data.
 * Older snapshots remain in cold storage (archiveBanzuke) for on-demand access.
 */
export const ALMANAC_SNAPSHOTS_MAX = 6;

/**
 * Returns a new WorldState with history, awardLog, and almanacSnapshots capped
 * to their respective rolling windows. If all arrays are under their caps,
 * returns the original world unchanged (no allocation).
 */
export function boundHistoryArrays(world: WorldState): WorldState {
  const historyLen = world.history.ledger?.length ?? 0;
  const awardLogLen = world.history.awardLog?.length ?? 0;
  const almanacLen = world.history.almanacSnapshots?.length ?? 0;
  const governanceLen = world.economy.governanceLog?.length ?? 0;
  const encouragementLen = world.economy.encouragementLog?.length ?? 0;
  const councilHistoryLen = world.economy.rikishiCouncil?.history.length ?? 0;

  if (
    historyLen <= LEDGER_HOT_WINDOW_ENTRIES &&
    awardLogLen <= HISTORY_MAX_ENTRIES &&
    almanacLen <= ALMANAC_SNAPSHOTS_MAX &&
    governanceLen <= HISTORY_MAX_ENTRIES &&
    encouragementLen <= HISTORY_MAX_ENTRIES &&
    councilHistoryLen <= HISTORY_MAX_ENTRIES
  ) {
    return world;
  }

  const updates: Partial<WorldState> = {};
  const historyUpdates: Partial<WorldState["history"]> = {};

  if (historyLen > LEDGER_HOT_WINDOW_ENTRIES) {
    historyUpdates.ledger = world.history.ledger.slice(historyLen - LEDGER_HOT_WINDOW_ENTRIES);
  }

  if (awardLogLen > HISTORY_MAX_ENTRIES && world.history.awardLog) {
    historyUpdates.awardLog = world.history.awardLog.slice(awardLogLen - HISTORY_MAX_ENTRIES);
  }

  if (almanacLen > ALMANAC_SNAPSHOTS_MAX && world.history.almanacSnapshots) {
    historyUpdates.almanacSnapshots = world.history.almanacSnapshots.slice(
      almanacLen - ALMANAC_SNAPSHOTS_MAX
    );
  }

  if (Object.keys(historyUpdates).length > 0) {
    updates.history = { ...world.history, ...historyUpdates };
  }

  const economyUpdates: Partial<WorldState["economy"]> = {};

  if (governanceLen > HISTORY_MAX_ENTRIES && world.economy.governanceLog) {
    economyUpdates.governanceLog = world.economy.governanceLog.slice(
      governanceLen - HISTORY_MAX_ENTRIES
    );
  }

  if (encouragementLen > HISTORY_MAX_ENTRIES && world.economy.encouragementLog) {
    economyUpdates.encouragementLog = world.economy.encouragementLog.slice(
      encouragementLen - HISTORY_MAX_ENTRIES
    );
  }

  if (councilHistoryLen > HISTORY_MAX_ENTRIES && world.economy.rikishiCouncil) {
    economyUpdates.rikishiCouncil = {
      ...world.economy.rikishiCouncil,
      history: world.economy.rikishiCouncil.history.slice(councilHistoryLen - HISTORY_MAX_ENTRIES),
    };
  }

  if (Object.keys(economyUpdates).length > 0) {
    updates.economy = { ...world.economy, ...economyUpdates };
  }

  return { ...world, ...updates };
}
