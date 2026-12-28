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
import { rngForWorld } from "@/engine/core/rng";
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
