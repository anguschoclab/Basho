/**
 * dashboardProjections.ts
 *
 * Projections for dashboard and banzuke data.
 * Extracted from uiDigest.ts to eliminate monolithic structure.
 */

import type { WorldState } from "@/engine/types/world";
import type {
  DashboardUIDigest,
  FinancialStatus,
  BanzukeUIDigest,
  BanzukeDivisionData,
} from "@/presenters/uiDigestTypes";
import { queryEvents } from "@/engine/events/events";
import { selectTopRivals } from "@/presenters/selectors";
import { getSekitoriInHeya } from "@/engine/core/queries";
import { buildPrevRankScores, buildBanzukeRows } from "@/presenters/projections/banzukeUI";
import { projectRosterEntry, UIRosterEntry } from "@/presenters/rikishi/index";
import { EntityCollection } from "@/engine/core/EntityCollection";

/**
 * Project dashboard data for the main overview.
 */
export function projectDashboardUIDigest(world: WorldState): DashboardUIDigest | null {
  const playerHeyaId = world.playerHeyaId;
  if (!playerHeyaId) return null;

  const heya = world.heyas.get(playerHeyaId);
  if (!heya) return null;

  const recentEvents = queryEvents(world, { limit: 5 });
  const topRivals = selectTopRivals(world).slice(0, 3);

  const deltas = world.transientContext?.deltas;
  const status: FinancialStatus["status"] =
    heya.funds > 10000000 ? "stable" : heya.funds < 0 ? "critical" : "normal";
  const finances = {
    balance: heya.funds,
    weeklyIncome: deltas?.revenue ?? 0,
    weeklyExpense: deltas?.expenses ?? 0,
    status,
  };

  return {
    heya: {
      name: heya.name,
      reputation: heya.reputation,
      prestige: heya.prestigeBand,
      funds: heya.funds,
    },
    stats: {
      rosterSize: (heya.rikishiIds || []).length,
      sekitoriCount: getSekitoriInHeya(world, playerHeyaId),
      injuredCount: (() => {
        let count = 0;
        for (const r of EntityCollection.getHeyaRoster(world, playerHeyaId)) {
          if (r.injured) count++;
        }
        return count;
      })(),
    },
    recentEvents,
    topRivals,
    finances,
    currentWeek: world.week,
    currentYear: world.year,
    phase: world.cyclePhase,
  };
}

/**
 * Project banzuke and rank movement data.
 */
export function projectBanzukeUIDigest(world: WorldState): BanzukeUIDigest {
  const divisions = ["makuuchi", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"] as const;
  const history = world.history.ledger || [];

  const prevScoreMap = buildPrevRankScores(history);

  const allRikishi = EntityCollection.getActiveRikishi(world);
  const banzukeGaiEntries: UIRosterEntry[] = [];
  const rosterEntries: UIRosterEntry[] = [];
  for (const r of allRikishi) {
    if (r.isMaezumo || r.isEphemeralMaezumo) continue;
    const projected = projectRosterEntry(r, world, prevScoreMap.get(r.id));
    if (r.isBanzukeGai) {
      banzukeGaiEntries.push(projected);
    } else {
      rosterEntries.push(projected);
    }
  }

  const entriesByDivision: Record<string, UIRosterEntry[]> = {
    makuuchi: [],
    juryo: [],
    makushita: [],
    sandanme: [],
    jonidan: [],
    jonokuchi: [],
  };
  // Single-pass O(N) grouping into pre-allocated division buckets — no redundant filtering.
  for (const entry of rosterEntries) {
    entriesByDivision[entry.division]?.push(entry);
  }

  // Single pass: build rows, count filled east/west slots, and index the
  // division in one iteration — counts are slot-based (a rank+number+side
  // collision can drop an entry), not entry-based.
  const dividerData: BanzukeDivisionData[] = [];
  const divisionCounts: Record<string, number> = {};
  const divisionMap = new Map<string, BanzukeDivisionData>();
  let totalWrestlerCount = 0;
  for (const div of divisions) {
    const dd: BanzukeDivisionData = {
      division: div,
      rows: buildBanzukeRows(entriesByDivision[div], div, ""),
    };
    let count = 0;
    for (const r of dd.rows) {
      if (r.east) count++;
      if (r.west) count++;
    }
    divisionCounts[div] = count;
    totalWrestlerCount += count;
    divisionMap.set(div, dd);
    dividerData.push(dd);
  }

  const heyaNameMap = new Map<string, string>();
  for (const h of EntityCollection.getHeyas(world)) {
    heyaNameMap.set(h.id, h.name);
  }

  return {
    year: world.year,
    basho: world.competition.bashoName,
    divisions: dividerData,
    kadobanMap: world.competition.ozekiKadoban || {},
    heyaNameMap,
    hasPrevBasho: prevScoreMap.size > 0,
    totalWrestlerCount,
    divisionCounts,
    divisionMap,
    ...(banzukeGaiEntries.length > 0 ? { banzukeGaiEntries } : {}),
  };
}
