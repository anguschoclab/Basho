import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { RecordBoards, RecordEntry, WorldRecords } from "@/engine/types/records";
import type { Id } from "@/engine/types/common";
import type { Rikishi } from "@/engine/types/rikishi";
import type { CareerSnapshot } from "@/engine/types/history";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getRikishi } from "@/engine/core/queries";

/**
 * Updates a specific leaderboard with a new entry if it qualifies for the Top 10.
 * Uses sorted insertion to maintain order efficiently.
 */
function updateLeaderboard(
  list: RecordEntry[],
  rikishi: Rikishi,
  value: number,
  year: number,
  month: number
) {
  if (value <= 0) return;

  const len = list.length;
  // fast path bailout. Lists are capped at 10 items.
  if (len === 10 && value <= list[9].value) {
    return;
  }

  let existingIndex = -1;
  // Backwards search: existing rikishi making incremental improvements are more likely to be found at higher indices
  for (let i = len - 1; i >= 0; i--) {
    if (list[i].rikishiId === rikishi.id) {
      existingIndex = i;
      break;
    }
  }

  if (existingIndex !== -1) {
    if (value <= list[existingIndex].value) {
      return;
    }
    // Clone the entry before updating — the copied leaderboard arrays still
    // alias the input world's RecordEntry objects, so in-place writes would
    // leak into the pre-resolution world.
    const item = { ...list[existingIndex], value };
    if (item.achievedDate) {
      item.achievedDate = { ...item.achievedDate, year, month };
    }

    // Bubble up avoiding object swap allocation overhead
    let curr = existingIndex;
    while (curr > 0 && list[curr - 1].value < value) {
      list[curr] = list[curr - 1];
      curr--;
    }
    list[curr] = item;
    return;
  }

  // Find insertion point
  let insertAt = 0;
  while (insertAt < len && value <= list[insertAt].value) {
    insertAt++;
  }

  const newItem = {
    rikishiId: rikishi.id,
    shikona: rikishi.shikona,
    value,
    achievedDate: { year, month },
  };

  if (len < 10) {
    list.push(newItem);
    // Shift elements down to make room
    for (let i = len; i > insertAt; i--) {
      list[i] = list[i - 1];
    }
    list[insertAt] = newItem;
  } else {
    // Shift elements down, dropping the last one
    for (let i = 9; i > insertAt; i--) {
      list[i] = list[i - 1];
    }
    list[insertAt] = newItem;
  }
}

/**
 * W AB2 — ascending variant of updateLeaderboard for fewer-is-better boards
 * (fastest-rise). Keeps the 10 SMALLEST values, list ordered ascending.
 * Same-rikishi re-insertion at an equal-or-worse value is a no-op, so
 * immutable write-once inputs re-attempted every basho never duplicate.
 */
function updateLeaderboardAscending(
  list: RecordEntry[],
  rikishi: Rikishi,
  value: number,
  year: number,
  month: number
) {
  if (value <= 0) return;

  const len = list.length;
  // fast path bailout — cannot displace the worst-kept entry.
  if (len === 10 && value >= list[9].value) {
    return;
  }

  let existingIndex = -1;
  for (let i = len - 1; i >= 0; i--) {
    if (list[i].rikishiId === rikishi.id) {
      existingIndex = i;
      break;
    }
  }

  if (existingIndex !== -1) {
    // Ascending improvement means a SMALLER value; equal-or-larger is a no-op.
    if (value >= list[existingIndex].value) {
      return;
    }
    const item = { ...list[existingIndex], value };
    if (item.achievedDate) {
      item.achievedDate = { ...item.achievedDate, year, month };
    }
    // Bubble down toward the front (ascending order).
    let curr = existingIndex;
    while (curr > 0 && list[curr - 1].value > value) {
      list[curr] = list[curr - 1];
      curr--;
    }
    list[curr] = item;
    return;
  }

  // Find insertion point — first position whose kept value is larger.
  let insertAt = 0;
  while (insertAt < len && value >= list[insertAt].value) {
    insertAt++;
  }

  const newItem = {
    rikishiId: rikishi.id,
    shikona: rikishi.shikona,
    value,
    achievedDate: { year, month },
  };

  if (len < 10) {
    list.push(newItem);
    for (let i = len; i > insertAt; i--) {
      list[i] = list[i - 1];
    }
    list[insertAt] = newItem;
  } else {
    for (let i = 9; i > insertAt; i--) {
      list[i] = list[i - 1];
    }
    list[insertAt] = newItem;
  }
}

/**
 * Called at the end of every tournament to incrementally update records.
 * Returns StateImpact describing records updates instead of mutating state directly.
 */
export function onBashoEnded(world: WorldState): StateImpact {
  const builder = createImpactBuilder("onBashoEnded");

  const records = world.history.records || createDefaultRecords();

  const year = world.year ?? DEFAULT_START_YEAR;
  const month = world.calendar?.month ?? 1;

  // Create deep copies of leaderboards to avoid mutating
  const copyBoards = (b: RecordBoards): RecordBoards => ({
    careerWins: [...b.careerWins],
    makuuchiWins: [...b.makuuchiWins],
    yusho: [...b.yusho],
    consecutiveYusho: [...b.consecutiveYusho],
    kinboshi: [...b.kinboshi],
    // Boards added in W F may be absent on old saves — default to empty.
    careerBouts: [...(b.careerBouts ?? [])],
    makuuchiBouts: [...(b.makuuchiBouts ?? [])],
    consecutiveAppearances: [...(b.consecutiveAppearances ?? [])],
    kinboshiConceded: [...(b.kinboshiConceded ?? [])],
    oldestMakuuchiKachiKoshi: [...(b.oldestMakuuchiKachiKoshi ?? [])],
    fewestBashoToMakuuchi: [...(b.fewestBashoToMakuuchi ?? [])],
    mostWinsInYear: [...(b.mostWinsInYear ?? [])],
  });
  const updatedRecords = {
    allTime: copyBoards(records.allTime),
    active: copyBoards(records.active),
  };

  const previousYearLeader = records.allTime.mostWinsInYear?.[0];

  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    // Maezumo fillers are evaluation participants — never board-eligible.
    if (!rikishi || rikishi.isMaezumo) continue;
    updateRikishiBoards(updatedRecords, rikishi, year, month);
  }

  builder.updateHistory({ records: updatedRecords });

  // W AA14 — a new annual-wins leader crowned at the year's final basho is
  // a headline record ("most wins in a year — first since X").
  if (world.competition.bashoName === "kyushu") {
    const newLeader = updatedRecords.allTime.mostWinsInYear[0];
    if (
      newLeader &&
      newLeader.achievedDate?.year === year &&
      newLeader.rikishiId !== previousYearLeader?.rikishiId
    ) {
      builder.logEvent(
        "RECORD_BROKEN",
        "milestone",
        {
          status: "annual_wins_record",
          incident: "Annual Wins Record",
          shikona: newLeader.shikona,
          rikishiId: newLeader.rikishiId,
          wins: newLeader.value,
          previousHolder: previousYearLeader?.shikona,
          narrative: [
            {
              text: `${newLeader.shikona} closes the year with ${newLeader.value} wins — the most in a calendar year${
                previousYearLeader
                  ? ` since ${previousYearLeader.shikona}'s ${previousYearLeader.value}`
                  : ""
              }.`,
              id: `annual-wins-${newLeader.rikishiId}-${year}`,
              phase: "post_bout" as const,
              tags: ["record"] as const,
            },
          ],
        },
        { rikishiId: newLeader.rikishiId, importance: "headline" }
      );
    }
  }

  return builder.build();
}

/** Push one rikishi's qualifying values onto every board of both scopes. */
function updateRikishiBoards(
  updatedRecords: { allTime: RecordBoards; active: RecordBoards },
  rikishi: Rikishi,
  year: number,
  month: number
): void {
  const both = (board: keyof RecordBoards, value: number | undefined) => {
    updateLeaderboard(updatedRecords.allTime[board], rikishi, value ?? 0, year, month);
    updateLeaderboard(updatedRecords.active[board], rikishi, value ?? 0, year, month);
  };

  both("careerWins", rikishi.careerWins);
  if (rikishi.division === "makuuchi") both("makuuchiWins", rikishi.makuuchiWins);
  both("yusho", rikishi.careerRecord?.yusho);
  both("consecutiveYusho", rikishi.consecutiveYusho);
  both("kinboshi", rikishi.stats?.achievements?.kinboshiEarned);

  // W F appearance/durability boards
  both(
    "careerBouts",
    (rikishi.careerWins ?? 0) + (rikishi.careerLosses ?? 0) + (rikishi.careerAbsences ?? 0)
  );
  both(
    "makuuchiBouts",
    (rikishi.divisionRecords?.makuuchi?.wins ?? 0) +
      (rikishi.divisionRecords?.makuuchi?.losses ?? 0)
  );
  both("consecutiveAppearances", rikishi.consecutiveBashoFought);
  both("kinboshiConceded", rikishi.stats?.achievements?.kinboshiConceded);

  // W AA14 — running annual wins: this basho + same-year snapshots.
  const yearWins =
    (rikishi.currentBashoWins ?? 0) +
    (rikishi.careerHistory ?? [])
      .filter((h) => h.year === year)
      .reduce((sum, h) => sum + (h.wins ?? 0), 0);
  both("mostWinsInYear", yearWins);

  const latestSnap = rikishi.careerHistory?.[rikishi.careerHistory.length - 1];
  const wonMakuuchiKachi =
    (rikishi.division === "makuuchi" && (rikishi.currentBashoWins ?? 0) >= 8) ||
    (latestSnap?.division === "makuuchi" && latestSnap.wins >= 8 && latestSnap.year === year);
  if (wonMakuuchiKachi) {
    const age = year - rikishi.birthYear;
    if (age > 0) both("oldestMakuuchiKachiKoshi", age);
  }

  // W AB2 — fastest-rise board: the write-once debut count, ascending.
  // Re-attempted every basho; the equal-value no-op guard inside
  // updateLeaderboardAscending keeps this idempotent.
  if (rikishi.makuuchiDebutBashoCount !== undefined) {
    updateLeaderboardAscending(
      updatedRecords.allTime.fewestBashoToMakuuchi,
      rikishi,
      rikishi.makuuchiDebutBashoCount,
      year,
      month
    );
    updateLeaderboardAscending(
      updatedRecords.active.fewestBashoToMakuuchi,
      rikishi,
      rikishi.makuuchiDebutBashoCount,
      year,
      month
    );
  }
}

/**
 * Removes a rikishi from an active record list.
 */
function removeActiveRecord(list: RecordEntry[], rikishiId: Id) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].rikishiId === rikishiId) {
      list.splice(i, 1);
      break; // Lists only contain each rikishi once
    }
  }
}

/**
 * Called when a Rikishi retires (Intai).
 * Returns StateImpact describing record updates instead of mutating state directly.
 */
export function onRikishiRetired(world: WorldState, rikishiId: Id): StateImpact {
  const builder = createImpactBuilder("onRikishiRetired");

  const records = world.history.records || createDefaultRecords();

  // Create deep copies of active leaderboards to avoid mutating
  const copyBoards = (b: RecordBoards): RecordBoards => ({
    careerWins: [...b.careerWins],
    makuuchiWins: [...b.makuuchiWins],
    yusho: [...b.yusho],
    consecutiveYusho: [...b.consecutiveYusho],
    kinboshi: [...b.kinboshi],
    // Boards added in W F may be absent on old saves — default to empty.
    careerBouts: [...(b.careerBouts ?? [])],
    makuuchiBouts: [...(b.makuuchiBouts ?? [])],
    consecutiveAppearances: [...(b.consecutiveAppearances ?? [])],
    kinboshiConceded: [...(b.kinboshiConceded ?? [])],
    oldestMakuuchiKachiKoshi: [...(b.oldestMakuuchiKachiKoshi ?? [])],
    fewestBashoToMakuuchi: [...(b.fewestBashoToMakuuchi ?? [])],
    mostWinsInYear: [...(b.mostWinsInYear ?? [])],
  });
  const updatedRecords = {
    allTime: copyBoards(records.allTime),
    active: copyBoards(records.active),
  };

  // Use manual shift/pop to remove from active lists to avoid O(N) allocation overhead of .filter()
  for (const board of [
    updatedRecords.active.careerWins,
    updatedRecords.active.makuuchiWins,
    updatedRecords.active.yusho,
    updatedRecords.active.consecutiveYusho,
    updatedRecords.active.kinboshi,
    updatedRecords.active.careerBouts,
    updatedRecords.active.makuuchiBouts,
    updatedRecords.active.consecutiveAppearances,
    updatedRecords.active.kinboshiConceded,
    updatedRecords.active.oldestMakuuchiKachiKoshi,
    updatedRecords.active.mostWinsInYear,
    updatedRecords.active.fewestBashoToMakuuchi,
  ]) {
    removeActiveRecord(board, rikishiId);
  }

  builder.updateHistory({ records: updatedRecords });

  return builder.build();
}

/**
 * Backfill for saves predating `Rikishi.consecutiveBashoFought`: count the
 * trailing careerHistory snapshots with zero absences. Capped by the
 * history window (last 6 basho), so long streaks undercount on load —
 * the live counter takes over from the next publish.
 */
export function computeConsecutiveBashoFought(careerHistory: CareerSnapshot[] | undefined): number {
  if (!careerHistory?.length) return 0;
  let streak = 0;
  for (let i = careerHistory.length - 1; i >= 0; i--) {
    if ((careerHistory[i].absences ?? 0) > 0) break;
    streak++;
  }
  return streak;
}

/** The single initializer for an empty WorldRecords — every construction
 *  site uses this so a new board can't silently strand an old save.
 *  (Canonical home since Wave 7 — types modules are type-only.) */
export function createDefaultRecords(): WorldRecords {
  const boards = (): RecordBoards => ({
    careerWins: [],
    makuuchiWins: [],
    yusho: [],
    consecutiveYusho: [],
    kinboshi: [],
    careerBouts: [],
    makuuchiBouts: [],
    consecutiveAppearances: [],
    kinboshiConceded: [],
    oldestMakuuchiKachiKoshi: [],
    fewestBashoToMakuuchi: [],
    mostWinsInYear: [],
  });
  return { allTime: boards(), active: boards() };
}
