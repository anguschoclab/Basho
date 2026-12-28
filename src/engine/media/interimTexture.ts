/**
 * interimTexture.ts — DF6/DF7/DF8 performance-cluster media texture.
 *
 * Post-basho reflection coverage grounded strictly in the record:
 *  - sophomore adjustment (DF6): second-year sekitori whose latest basho
 *    deviates sharply from their own debut-year baseline — slump or surge.
 *  - unofficial press-corps awards (DF7): double-digit performances the
 *    official sansho passed over.
 *  - the sansho-sweep board (DF8): multi-prize hauls with the season tally.
 *
 * Honesty invariants: comparisons read careerHistory only; prizes read the
 * awardLog only; a rikishi with no deviation, no performance, or no prizes
 * produces no line. Class discipline: at most one line per class per week.
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { PbpLine, PbpTag } from "@/engine/bout/narrative/pbpTypes";
import type { BashoName } from "@/engine/types/basho";
import { rngForWorld } from "@/engine/core/rng";
import { getBashoInfo } from "@/engine/calendar/calendar";
import { BardEngine } from "@/engine/bard/BardEngine";
import { getRikishi } from "@/engine/core/queries";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";

const SENIOR_SANYAKU = new Set(["komusubi", "sekiwake", "ozeki", "yokozuna"]);
const SANSHO_TYPES = new Set(["ginoSho", "kantosho", "shukunsho"]);
/** Deviation threshold in wins vs the debut-year per-basho mean. */
const SOPHOMORE_DELTA = 3;
/** Unofficial-award performance bar. */
const PRESS_CORPS_WIN_BAR = 11;

function activeSekitori(world: WorldState): Rikishi[] {
  const out: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (r && isSekitoriDivision(r.division)) out.push(r);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

interface AwardEntry {
  bashoName: string;
  year: number;
  type: string;
  winnerId: string;
}

function latestBashoAwards(world: WorldState): AwardEntry[] {
  const log = (world.history?.awardLog ?? []) as AwardEntry[];
  if (log.length === 0) return [];
  const latest = log[log.length - 1];
  return log.filter((e) => e.bashoName === latest.bashoName && e.year === latest.year);
}

/** DF6 — sophomore slump/surge detection against the debut-year baseline. */
function emitSophomore(
  world: WorldState,
  sekitori: Rikishi[],
  rng: ReturnType<typeof rngForWorld>,
  push: (text: string, idSuffix: string, tag: PbpTag) => void
): void {
  const candidates: Array<{ r: Rikishi; kind: "slump" | "surge" }> = [];
  for (const r of sekitori) {
    const joined = parseInt(r.joinedHeyaDate ?? "0", 10);
    if (!joined || world.year - joined !== 1) continue;
    const hist = r.careerHistory ?? [];
    if (hist.length < 2) continue;
    const latest = hist[hist.length - 1];
    const debutYear = hist.slice(0, -1);
    const mean = debutYear.reduce((a, s) => a + s.wins, 0) / debutYear.length;
    const delta = latest.wins - mean;
    if (delta <= -SOPHOMORE_DELTA) candidates.push({ r, kind: "slump" });
    else if (delta >= SOPHOMORE_DELTA) candidates.push({ r, kind: "surge" });
  }
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(rng.next() * candidates.length)];
  const res = BardEngine.resolve(rng, `media.interim_texture.sophomore_${pick.kind}`, {
    SHIKONA: pick.r.shikona,
  });
  if (res.text) push(res.text, `sophomore-${pick.r.id}`, "interim_texture");
}

/** DF7 — press-corps recognition for prizeless double-digit performers. */
function emitPressCorpsAward(
  world: WorldState,
  sekitori: Rikishi[],
  rng: ReturnType<typeof rngForWorld>,
  push: (text: string, idSuffix: string, tag: PbpTag) => void
): void {
  const awarded = new Set(
    latestBashoAwards(world)
      .filter((e) => e.type === "yusho" || SANSHO_TYPES.has(e.type))
      .map((e) => e.winnerId)
  );
  const candidates = sekitori.filter((r) => {
    if (awarded.has(r.id)) return false;
    if (SENIOR_SANYAKU.has(r.rank)) return false;
    const latest = r.careerHistory?.[r.careerHistory.length - 1];
    return (latest?.wins ?? 0) >= PRESS_CORPS_WIN_BAR;
  });
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(rng.next() * candidates.length)];
  const wins = pick.careerHistory[pick.careerHistory.length - 1].wins;
  const res = BardEngine.resolve(rng, "media.interim_texture.press_corps_award", {
    SHIKONA: pick.shikona,
    WINS: String(wins),
  });
  if (res.text) push(res.text, `presscorps-${pick.id}`, "interim_texture");
}

/** DF8 — multi-sansho sweep with the season tally. */
function emitSanshoSweep(
  world: WorldState,
  rng: ReturnType<typeof rngForWorld>,
  push: (text: string, idSuffix: string, tag: PbpTag) => void
): void {
  const latest = latestBashoAwards(world).filter((e) => SANSHO_TYPES.has(e.type));
  const byWinner = new Map<string, number>();
  for (const e of latest) byWinner.set(e.winnerId, (byWinner.get(e.winnerId) ?? 0) + 1);
  const sweepers = [...byWinner.entries()].filter(([, n]) => n >= 2);
  if (sweepers.length === 0) return;
  const [winnerId] = sweepers[Math.floor(rng.next() * sweepers.length)];
  const r = getRikishi(world, winnerId);
  if (!r) return;
  const year = world.year;
  const seasonCount = ((world.history?.awardLog ?? []) as AwardEntry[]).filter(
    (e) => SANSHO_TYPES.has(e.type) && e.winnerId === winnerId && e.year === year
  ).length;
  const res = BardEngine.resolve(rng, "media.interim_texture.sansho_sweep", {
    SHIKONA: r.shikona,
    SEASON_COUNT: String(seasonCount),
  });
  if (res.text) push(res.text, `sweep-${winnerId}`, "interim_texture");
}

/**
 * Post-basho reflection texture — call inside the exactly-one-tick windows.
 */
export function emitInterimTexture(world: WorldState, builder: ImpactBuilder): void {
  if (world.cyclePhase !== "post_basho") return;
  const sekitori = activeSekitori(world);
  if (sekitori.length === 0) return;
  const rng = rngForWorld(world, "media", `interim_texture_${world.year}_${world.week}`);
  const lines: PbpLine[] = [];
  const push = (text: string, idSuffix: string, tag: PbpTag): void => {
    lines.push({ text, id: `interim-${idSuffix}`, phase: "post_bout", tags: [tag] });
  };

  emitSophomore(world, sekitori, rng, push);
  emitPressCorpsAward(world, sekitori, rng, push);
  emitSanshoSweep(world, rng, push);

  if (lines.length === 0) return;
  builder.logEvent(
    "MEDIA_RESPONSE",
    "media",
    {
      status: "interim_texture",
      cyclePhase: world.cyclePhase,
      narrative: lines,
    },
    { importance: "minor" }
  );
}


/** Buddhist memorial cadence — the years stables actually observe. */
const MEMORIAL_CADENCE_YEARS = new Set([1, 3, 7, 13]);
/** Museum exhibitions honor the recently retired while memory is warm. */
const MUSEUM_RECENCY_WINDOW = 5;

function pushTextureLine(
  lines: PbpLine[],
  text: string,
  idSuffix: string
): void {
  lines.push({ text, id: `interim-${idSuffix}`, phase: "post_bout", tags: ["interim_texture"] });
}

function flushTextureEvent(
  world: WorldState,
  builder: ImpactBuilder,
  lines: PbpLine[],
  status: string
): void {
  if (lines.length === 0) return;
  builder.logEvent(
    "MEDIA_RESPONSE",
    "media",
    { status, cyclePhase: world.cyclePhase, narrative: lines },
    { importance: "minor" }
  );
}

/**
 * DF10 — the trophy presentation. Tokyo-basho champions always draw the
 * full ceremony texture; regional coverage stays implicit. Never fires
 * without a yusho winner in the award log.
 */
export function emitTrophyPresentation(world: WorldState, builder: ImpactBuilder): void {
  if (world.cyclePhase !== "post_basho") return;
  const latest = latestBashoAwards(world);
  const yusho = latest.find((e) => e.type === "yusho");
  // Tokyo gating reads the canonical calendar metadata — hatsu/natsu/aki
  // are the Kokugikan bashos where the full presentation ceremony happens.
  if (!yusho || getBashoInfo(yusho.bashoName as BashoName)?.location !== "Tokyo") return;
  const winner = getRikishi(world, yusho.winnerId);
  if (!winner) return;
  const rng = rngForWorld(world, "media", `trophy_${world.year}_${world.week}`);
  const res = BardEngine.resolve(rng, "media.interim_texture.trophy_presentation", {
    SHIKONA: winner.shikona,
  });
  if (!res.text) return;
  const lines: PbpLine[] = [];
  pushTextureLine(lines, res.text, `trophy-${winner.id}`);
  flushTextureEvent(world, builder, lines, "trophy_presentation");
}

/**
 * DF11/DF12 — year-turn institutional texture: museum exhibitions for
 * recently retired legends, memorial anniversaries on the Buddhist
 * cadence. Emitted once per year by the yearly-boundary cadence itself —
 * no dedupe state required.
 */
export function emitYearTurnTexture(world: WorldState, builder: ImpactBuilder): void {
  const historical = world.historicalRikishi;
  if (!(historical instanceof Map) || historical.size === 0) return;
  // Year-scoped by design: the emitter fires exactly once per year inside
  // the yearly-boundary cadence, so the stream cannot collide.
  const rng = rngForWorld(world, "media", `year_turn_${world.year}`); // @rng-fixed
  const lines: PbpLine[] = [];

  const museumCandidates: Array<{ shikona: string; id: string }> = [];
  const memorialCandidates: Array<{ shikona: string; id: string; years: number }> = [];
  for (const [id, hr] of [...historical.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const rec = hr as {
      shikona?: string;
      peakRank?: string;
      retirementYear?: number;
      deceased?: boolean;
      deathYear?: number;
    };
    if (
      !rec.deceased &&
      (rec.peakRank === "yokozuna" || rec.peakRank === "ozeki") &&
      rec.retirementYear !== undefined &&
      world.year - rec.retirementYear >= 1 &&
      world.year - rec.retirementYear <= MUSEUM_RECENCY_WINDOW
    ) {
      museumCandidates.push({ shikona: rec.shikona ?? id, id });
    }
    if (rec.deceased && rec.deathYear !== undefined) {
      const gap = world.year - rec.deathYear;
      if (MEMORIAL_CADENCE_YEARS.has(gap)) {
        memorialCandidates.push({ shikona: rec.shikona ?? id, id, years: gap });
      }
    }
  }

  if (museumCandidates.length > 0) {
    const pick = museumCandidates[Math.floor(rng.next() * museumCandidates.length)];
    const res = BardEngine.resolve(rng, "media.interim_texture.museum_exhibition", {
      SHIKONA: pick.shikona,
    });
    if (res.text) pushTextureLine(lines, res.text, `museum-${pick.id}`);
  }
  if (memorialCandidates.length > 0) {
    const pick = memorialCandidates[Math.floor(rng.next() * memorialCandidates.length)];
    const res = BardEngine.resolve(rng, "media.interim_texture.memorial_anniversary", {
      SHIKONA: pick.shikona,
      YEARS: pick.years >= 3 ? ordinalOf(pick.years) : String(pick.years),
    });
    if (res.text) pushTextureLine(lines, res.text, `memorial-${pick.id}`);
  }

  // DF15 — the year-end "where are they now" column. Tracks notable recent
  // retirees through the personId chain into their real current roles —
  // stablemaster, coaching elder, or honestly departed from the sumo world.
  const column = resolveWhereAreTheyNow(world, rng);
  if (column) pushTextureLine(lines, column.text, `watn-${column.retireeId}`);

  flushTextureEvent(world, builder, lines, "year_turn_texture");
}

/** DF15 — window during which a retiree remains column-worthy. */
const WATN_RECENCY_MIN = 1;
const WATN_RECENCY_MAX = 4;

/**
 * Resolves one year-end where-are-they-now line from real state: notable
 * sekitori retirees inside the recency window, traced through personId into
 * live oyakata/staff roles. Returns undefined when no honest subject exists.
 */
function resolveWhereAreTheyNow(
  world: WorldState,
  rng: { next: () => number; int?: (min: number, max: number) => number }
): { text: string; retireeId: string } | undefined {
  const historical = world.historicalRikishi;
  if (!(historical instanceof Map)) return undefined;
  const subjects: Array<{ id: string; shikona: string; personId?: string }> = [];
  for (const [id, hr] of [...historical.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const rec = hr as {
      shikona?: string;
      peakDivision?: string;
      retirementYear?: number;
      personId?: string;
      deceased?: boolean;
    };
    if (rec.deceased) continue;
    if (rec.peakDivision !== "makuuchi" && rec.peakDivision !== "juryo") continue;
    if (rec.retirementYear === undefined) continue;
    const ago = world.year - rec.retirementYear;
    if (ago < WATN_RECENCY_MIN || ago > WATN_RECENCY_MAX) continue;
    subjects.push({ id, shikona: rec.shikona ?? id, personId: rec.personId });
  }
  if (subjects.length === 0) return undefined;
  const pick = subjects[Math.floor(rng.next() * subjects.length)];

  // Trace the personId into live roles. Master first — the bigger story.
  let role: "master" | "coach" | "departed" = "departed";
  let elderName = "";
  let heyaName = "";
  if (pick.personId) {
    for (const oya of world.oyakata?.values() ?? []) {
      if (oya.personId !== pick.personId) continue;
      elderName = oya.name || oya.shikona;
      const heya = world.heyas.get(oya.heyaId);
      const isMaster = heya?.oyakataId === oya.id;
      role = isMaster ? "master" : "coach";
      heyaName = heya?.name ?? "";
      if (isMaster) break;
    }
  }

  const path =
    role === "master"
      ? "media.interim_texture.where_are_they_now_master"
      : role === "coach"
        ? "media.interim_texture.where_are_they_now_coach"
        : "media.interim_texture.where_are_they_now_departed";
  const res = BardEngine.resolve(rng as never, path, {
    SHIKONA: pick.shikona,
    ELDER: elderName,
    HEYA: heyaName,
  });
  if (!res.text) return undefined;
  return { text: res.text, retireeId: pick.id };
}

function ordinalOf(n: number): string {
  if (n === 3) return "three";
  if (n === 7) return "seven";
  if (n === 13) return "thirteen";
  return String(n);
}

/**
 * DF13 — revenge-visit keiko: this week's degeiko pairings where the
 * visitor carries a losing streak against the host partner. Reads the
 * persisted practice reports and the canonical h2h records — a pairing
 * with no losing streak produces nothing.
 */
export function emitRevengeKeiko(world: WorldState, builder: ImpactBuilder): void {
  const reports = (world.training?.keikoReports ?? []).filter(
    (r) => r.week === world.week && r.year === world.year && r.visitorHeyaId !== null
  );
  if (reports.length === 0) return;
  const rng = rngForWorld(world, "media", `revenge_keiko_${world.year}_${world.week}`);
  const candidates: Array<{ visitor: Rikishi; hostShikona: string }> = [];
  for (const report of reports) {
    for (const pairing of [...report.pairings].sort((a, b) => a.aId.localeCompare(b.aId))) {
      // aId is always the visitor in degeiko reports — the revenge framing
      // ("sought out") only fits the man who chose to travel.
      const visitor = getRikishi(world, pairing.aId);
      const host = getRikishi(world, pairing.bId);
      if (!visitor || !host) continue;
      const record = visitor.h2h?.[pairing.bId];
      if (!record || record.streak >= -1) continue;
      candidates.push({ visitor, hostShikona: host.shikona });
    }
  }
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(rng.next() * candidates.length)];
  const res = BardEngine.resolve(rng, "media.interim_texture.revenge_keiko", {
    SHIKONA: pick.visitor.shikona,
  });
  if (!res.text) return;
  const lines: PbpLine[] = [];
  pushTextureLine(lines, res.text, `revenge-${pick.visitor.id}`);
  flushTextureEvent(world, builder, lines, "revenge_keiko");
}
