/**
 * torikumi-realism-audit.ts
 * =========================
 * Throwaway measurement harness (sim-skill convention): simulates several
 * bashos and measures how the torikumi output compares to real-life sumo
 * pairing behavior — rank proximity, Swiss record-matching, end-of-basho
 * structure, kyujo/fusen effects, cross-division fill-ins, lower-division
 * cadence, and playoffs. Prints a structured report; interpretation against
 * real-sumo reference points happens in the audit writeup.
 *
 * Run: bun scripts/sim/torikumi-realism-audit.ts [bashoCount]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";
import type { BashoState } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import { swissBanzukeOrdinal } from "@/engine/matchmaking/swissCore";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const BASHO_COUNT = Number(process.argv[2] ?? 4);
const SEKITORI = new Set(["makuuchi", "juryo"]);
const SANYAKU = new Set(["yokozuna", "ozeki", "sekiwake", "komusubi"]);

interface Rec {
  wins: number;
  losses: number;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function stats(values: number[]): string {
  if (!values.length) return "n=0";
  const s = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return `n=${values.length} mean=${mean.toFixed(2)} med=${percentile(s, 50)} p90=${percentile(s, 90)}`;
}

/** Reconstruct each rikishi's record ENTERING day D: final record minus results on days >= D. */
function recordsEnteringDay(basho: BashoState, day: number): Map<string, Rec> {
  const recs = new Map<string, Rec>();
  for (const [id, rec] of basho.standings ?? []) {
    recs.set(id, { wins: rec.wins, losses: rec.losses });
  }
  for (const m of basho.matches) {
    if (m.day < day || !m.result) continue;
    const winner = m.result.winnerRikishiId;
    const loser = winner === m.eastRikishiId ? m.westRikishiId : m.eastRikishiId;
    const w = recs.get(winner);
    if (w) w.wins--;
    const l = recs.get(loser);
    if (l) l.losses--;
  }
  return recs;
}

/** Division-relative rank position: index within the division sorted by ordinal. */
function _divisionPositions(world: WorldState): Map<string, number> {
  const pos = new Map<string, number>();
  const byDiv = new Map<string, Rikishi[]>();
  for (const r of world.rikishi.values()) {
    if (!r.division) continue;
    const list = byDiv.get(r.division) ?? [];
    list.push(r);
    byDiv.set(r.division, list);
  }
  for (const list of byDiv.values()) {
    list.sort((a, b) => swissBanzukeOrdinal(a) - swissBanzukeOrdinal(b));
    list.forEach((r, i) => pos.set(r.id, i));
  }
  return pos;
}

interface Snap {
  division: string;
  rank: string;
  rankNumber: number;
  side: string;
  heyaId?: string;
}

function positionsFromSnapshot(world: WorldState, snap: Map<string, Snap>): Map<string, number> {
  const pos = new Map<string, number>();
  const byDiv = new Map<string, { id: string; ord: number }[]>();
  for (const [id, s] of snap) {
    const r = world.rikishi.get(id);
    if (!r) continue;
    const pseudo = { ...r, division: s.division, rank: s.rank, rankNumber: s.rankNumber, side: s.side } as Rikishi;
    const list = byDiv.get(s.division) ?? [];
    list.push({ id, ord: swissBanzukeOrdinal(pseudo) });
    byDiv.set(s.division, list);
  }
  for (const list of byDiv.values()) {
    list.sort((a, b) => a.ord - b.ord);
    list.forEach((e, i) => pos.set(e.id, i));
  }
  return pos;
}

function analyzeBasho(world: WorldState, basho: BashoState, label: string, snap: Map<string, Snap>, playoffCount: number) {
  const positions = positionsFromSnapshot(world, snap);
  const matches = basho.matches.filter((m) => !m.isMaezumoBout && m.result);
  const rik0 = (id: string) => world.rikishi.get(id);
  // Division/rank attribution uses the PRE-BASHO snapshot — the world's
  // divisions already reflect the post-basho banzuke when the sim returns.
  const rik = (id: string) => {
    const live = rik0(id);
    const s = snap.get(id);
    if (!live || !s) return live;
    return { ...live, division: s.division, rank: s.rank, rankNumber: s.rankNumber, side: s.side } as Rikishi;
  };

  // ── A. Hard bars ──
  let sameHeya = 0;
  let siblings = 0;
  const seenPairs = new Set<string>();
  let rematches = 0;
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    const b = rik(m.westRikishiId);
    if (!a || !b) continue;
    if (a.heyaId && a.heyaId === b.heyaId) sameHeya++;
    if (a.siblingIds?.includes(b.id) || b.siblingIds?.includes(a.id)) siblings++;
    const key = [m.eastRikishiId, m.westRikishiId].sort().join("|");
    if (seenPairs.has(key)) rematches++;
    seenPairs.add(key);
  }

  // ── B/C. Rank proximity + record-match by phase (sekitori, non-crossover) ──
  const phases: Record<string, { rankDist: number[]; winDiff: number[]; sameRec: number; total: number }> = {
    "d1-5": { rankDist: [], winDiff: [], sameRec: 0, total: 0 },
    "d6-10": { rankDist: [], winDiff: [], sameRec: 0, total: 0 },
    "d11-15": { rankDist: [], winDiff: [], sameRec: 0, total: 0 },
  };
  const recsByDay = new Map<number, Map<string, Rec>>();
  for (let d = 1; d <= 15; d++) recsByDay.set(d, recordsEnteringDay(basho, d));

  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    const b = rik(m.westRikishiId);
    if (!a || !b || m.crossDivisionCallupId) continue;
    if (!SEKITORI.has(a.division ?? "") || a.division !== b.division) continue;
    const phase = m.day <= 5 ? "d1-5" : m.day <= 10 ? "d6-10" : "d11-15";
    const cell = phases[phase];
    const pa = positions.get(a.id) ?? 0;
    const pb = positions.get(b.id) ?? 0;
    cell.rankDist.push(Math.abs(pa - pb));
    const ra = recsByDay.get(m.day)?.get(a.id);
    const rb = recsByDay.get(m.day)?.get(b.id);
    if (ra && rb) {
      const diff = Math.abs(ra.wins - rb.wins);
      cell.winDiff.push(diff);
      cell.total++;
      if (diff === 0) cell.sameRec++;
    }
  }

  // ── D1. Yokozuna/ozeki opponent strength by week ──
  const eliteOppPos: Record<string, number[]> = { week1: [], week2: [] };
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    const b = rik(m.westRikishiId);
    if (!a || !b || a.division !== "makuuchi" || m.crossDivisionCallupId) continue;
    if (a.division !== b.division) continue;
    for (const [elite, opp] of [
      [a, b],
      [b, a],
    ] as const) {
      if (elite.rank !== "yokozuna" && elite.rank !== "ozeki") continue;
      const oppPos = positions.get(opp.id) ?? 99;
      (m.day <= 7 ? eliteOppPos.week1 : eliteOppPos.week2).push(oppPos);
    }
  }

  // ── D2. Senshuraku structure (makuuchi day 15) ──
  const d15 = matches.filter((m) => {
    const a = rik(m.eastRikishiId);
    return m.day === 15 && a?.division === "makuuchi";
  });
  let d15SameRec = 0;
  let d15Total = 0;
  for (const m of d15) {
    const ra = recsByDay.get(15)?.get(m.eastRikishiId);
    const rb = recsByDay.get(15)?.get(m.westRikishiId);
    if (ra && rb) {
      d15Total++;
      if (ra.wins === rb.wins) d15SameRec++;
    }
  }
  // Musubi check: the LAST bout in the day-15 array slice should be the
  // highest rank-sum pairing of the card (real torikumi orders ascending).
  const musubi = d15[d15.length - 1];
  let musubiRankSum = -1;
  let bestPossibleSum = -1;
  let musubiDesc = "none";
  let arrayOrderedAscending = true;
  let prevSum = -1;
  let inversions = 0;
  for (const m of d15) {
    const pa = positions.get(m.eastRikishiId) ?? 99;
    const pb = positions.get(m.westRikishiId) ?? 99;
    const s = pa + pb;
    if (prevSum >= 0 && s < prevSum - 4) inversions++; // tolerance: adjacent noise
    prevSum = s;
  }
  if (inversions > 2) arrayOrderedAscending = false;
  if (musubi) {
    const pa = positions.get(musubi.eastRikishiId) ?? 99;
    const pb = positions.get(musubi.westRikishiId) ?? 99;
    musubiRankSum = pa + pb;
    musubiDesc = `${rik(musubi.eastRikishiId)?.shikona}(${rik(musubi.eastRikishiId)?.rank}${rik(musubi.eastRikishiId)?.rankNumber}) vs ${rik(musubi.westRikishiId)?.shikona}(${rik(musubi.westRikishiId)?.rank}${rik(musubi.westRikishiId)?.rankNumber})`;
  }
  const d15ids = new Set<string>();
  for (const m of d15) {
    d15ids.add(m.eastRikishiId);
    d15ids.add(m.westRikishiId);
  }
  const posList = [...d15ids].map((id) => positions.get(id) ?? 99).sort((x, y) => x - y);
  if (posList.length >= 2) bestPossibleSum = posList[0] + posList[1];

  // ── D3. Kore-yori: sanyaku bout composition days 13-14 ──
  let sanyakuBouts = 0;
  let sanyakuVsElite = 0;
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    const b = rik(m.westRikishiId);
    if (!a || !b || (m.day !== 13 && m.day !== 14) || a.division !== "makuuchi") continue;
    const aSan = SANYAKU.has(a.rank);
    const bSan = SANYAKU.has(b.rank);
    if (aSan || bSan) {
      sanyakuBouts++;
      const oppOfSan = aSan ? b : a;
      if ((aSan && bSan) || (positions.get(oppOfSan.id) ?? 99) <= 10) sanyakuVsElite++;
    }
  }

  // ── E. Fusensho ──
  const fusen = matches.filter((m) => m.result?.kimarite === "fusensho");
  const fusenSekitori = fusen.filter((m) => SEKITORI.has(rik(m.eastRikishiId)?.division ?? ""));
  const kyujoCount = [...world.rikishi.values()].filter((r) => r.isKyujo).length;

  // ── F. Crossover + eighth bouts ──
  const callups = matches.filter((m) => m.crossDivisionCallupId);
  const callupPairs = new Map<string, number>();
  for (const m of callups) {
    const a = rik(m.eastRikishiId);
    const b = rik(m.westRikishiId);
    const key = [a?.division, b?.division].sort().join("-");
    callupPairs.set(key, (callupPairs.get(key) ?? 0) + 1);
  }
  const eighth = matches.filter((m) => m.eighthBoutForRikishiId);

  // ── G. Lower divisions: bout counts per rikishi + day-13 3-3 fidelity ──
  const lowerBoutCounts = new Map<string, number>();
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    if (!a || SEKITORI.has(a.division ?? "")) continue;
    for (const id of [m.eastRikishiId, m.westRikishiId]) {
      lowerBoutCounts.set(id, (lowerBoutCounts.get(id) ?? 0) + 1);
    }
  }
  const counts = [...lowerBoutCounts.values()];
  const cnt7 = counts.filter((c) => c === 7).length;
  const cnt8 = counts.filter((c) => c === 8).length;
  const cntOther = counts.filter((c) => c !== 7 && c !== 8).length;
  // day-13 3-3 pairing fidelity among lower divisions
  const recs13 = recsByDay.get(13);
  let _d13threeThree = 0;
  let _d13total = 0;
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    if (m.day !== 13 || !a || SEKITORI.has(a.division ?? "")) continue;
    const ra = recs13?.get(m.eastRikishiId);
    const rb = recs13?.get(m.westRikishiId);
    if (ra && rb) {
      _d13total++;
      if (ra.wins === 3 && ra.losses === 3 && rb.wins === 3 && rb.losses === 3) _d13threeThree++;
    }
  }

  // ── H. Playoffs ──
  const playoffs = playoffCount;

  console.log(`\n═══ ${label} ═══`);
  console.log(`A. hard bars: same-heya=${sameHeya} siblings=${siblings} rematches=${rematches} (all must be 0)`);
  for (const [ph, c] of Object.entries(phases)) {
    console.log(
      `B/C. ${ph}: rank-dist ${stats(c.rankDist)} | win-diff ${stats(c.winDiff)} | same-record ${c.sameRec}/${c.total} (${c.total ? ((100 * c.sameRec) / c.total).toFixed(0) : 0}%)`
    );
  }
  console.log(
    `D1. yoko/ozeki opponent division-position: week1 ${stats(eliteOppPos.week1)} | week2 ${stats(eliteOppPos.week2)}`
  );
  // Did the two highest-ranked present rikishi meet each other at all on day 15?
  const d15pos = new Map<string, number>();
  for (const m of d15) {
    d15pos.set(m.eastRikishiId, positions.get(m.eastRikishiId) ?? 99);
    d15pos.set(m.westRikishiId, positions.get(m.westRikishiId) ?? 99);
  }
  const top2 = [...d15pos.entries()].sort((x, y) => x[1] - y[1]).slice(0, 2).map(([id]) => id);
  const top2Met =
    top2.length === 2 &&
    d15.some(
      (m) =>
        (m.eastRikishiId === top2[0] && m.westRikishiId === top2[1]) ||
        (m.eastRikishiId === top2[1] && m.westRikishiId === top2[0])
    );
  console.log(
    `D2. senshuraku: same-record ${d15SameRec}/${d15Total} (${d15Total ? ((100 * d15SameRec) / d15Total).toFixed(0) : 0}%) | musubi ${musubiDesc} rankSum=${musubiRankSum} bestPossible=${bestPossibleSum} | arrayAscending=${arrayOrderedAscending} | top2met=${top2Met}`
  );
  console.log(
    `D3. kore-yori d13-14: sanyaku bouts ${sanyakuBouts}, vs sanyaku/high-maegashira ${sanyakuVsElite} (${sanyakuBouts ? ((100 * sanyakuVsElite) / sanyakuBouts).toFixed(0) : 0}%)`
  );
  console.log(
    `E. fusensho: ${fusen.length} total (${fusenSekitori.length} sekitori) of ${matches.length} bouts (${((100 * fusen.length) / Math.max(1, matches.length)).toFixed(2)}%) | end-kyujo count=${kyujoCount}`
  );
  console.log(
    `F. crossover callups: ${callups.length} (${[...callupPairs.entries()].map(([k, v]) => `${k}:${v}`).join(" ") || "none"}) | eighth-bouts: ${eighth.length}`
  );
  // 3-3 fidelity: of the lower-division rikishi who entered day 13 at 3-3
  // and fought, how many faced a fellow 3-3 (real torikumi prioritizes this)?
  let threeThreeFighters = 0;
  let threeThreePaired = 0;
  for (const m of matches) {
    const a = rik(m.eastRikishiId);
    if (m.day !== 13 || !a || SEKITORI.has(a.division ?? "")) continue;
    for (const [id, oppId] of [
      [m.eastRikishiId, m.westRikishiId],
      [m.westRikishiId, m.eastRikishiId],
    ] as const) {
      const rec = recs13?.get(id);
      const oppRec = recs13?.get(oppId);
      if (rec?.wins === 3 && rec?.losses === 3) {
        threeThreeFighters++;
        if (oppRec?.wins === 3 && oppRec?.losses === 3) threeThreePaired++;
      }
    }
  }
  console.log(
    `G. lower-div bout counts: exactly-7=${cnt7} exactly-8=${cnt8} other=${cntOther} | d13 3-3 fighters paired vs 3-3: ${threeThreePaired}/${threeThreeFighters} (${threeThreeFighters ? ((100 * threeThreePaired) / threeThreeFighters).toFixed(0) : 0}%)`
  );
  console.log(`H. playoffs (ketteisen): ${playoffs}`);
}

const BASHO_NAMES = ["hatsu", "haru", "natsu", "nagoya", "aki", "kyushu"] as const;
let world = generateInitialWorld("sim-25yr-diagnostic-v2");
world = { ...world, playerHeyaId: undefined };

for (let i = 0; i < BASHO_COUNT; i++) {
  const bashoName = BASHO_NAMES[i % 6];
  const snap = new Map<string, Snap>();
  for (const r of world.rikishi.values()) {
    snap.set(r.id, {
      division: r.division ?? "?",
      rank: r.rank,
      rankNumber: r.rankNumber ?? 0,
      side: r.side ?? "east",
      heyaId: r.heyaId,
    });
  }
  const sim = simulateEntireBasho(world, bashoName, `realism-${i}`);
  world = sim.finalWorld;
  const basho = world.competition.basho;
  if (!basho) {
    console.log(`basho ${i}: no basho state`);
    continue;
  }
  analyzeBasho(world, basho, `basho ${i + 1} (${bashoName}, year ${world.year})`, snap, sim.playoffMatches?.length ?? 0);
}
