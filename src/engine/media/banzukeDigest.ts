import type { WorldState } from "@/engine/types/world";
import type { BanzukeEntry, MovementEvent, RankPosition } from "@/engine/types/banzuke";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import type { Rikishi } from "@/engine/types/rikishi";
import type { SeededRNG } from "@/engine/core/rng";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngForWorld } from "@/engine/core/rng";
import { compareRanks, kachiKoshiThreshold } from "@/engine/banzuke/banzukeHelpers";
import { BASHO_ORDER } from "@/engine/calendar/calendar";
import type { createImpactBuilder } from "@/engine/core/ImpactBuilder";

type Builder = ReturnType<typeof createImpactBuilder>;

const SEKITORI_DIVISIONS = new Set(["juryo", "makuuchi"]);
const SANYAKU_RANKS = new Set(["komusubi", "sekiwake", "ozeki", "yokozuna"]);
/** Headline cap per publish — one digest column, at most this many lines. */
const DIGEST_CAP = 6;
/** W AB8 — weight-drift reporting threshold (kg). */
const DRIFT_THRESHOLD_KG = 5;
/** W AB1 — record_watch pace gate: inclusive ordinal of the makuuchi-debut basho. */
const FAST_RISE_ORDINAL_MAX = 12;
const NUMBERED_RANKS = new Set(["maegashira", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"]);

/**
 * Makuuchi positional ordinal for within-division drop arithmetic.
 * Approximate slot ladder — yokozuna/ozeki/sekiwake/komusubi occupy the top
 * slots in order, maegashira numbers follow. Used ONLY as a conservative
 * trigger for the plummet/lucky positional thresholds, never displayed.
 */
function makuuchiOrdinal(pos: RankPosition): number {
  switch (pos.rank) {
    case "yokozuna":
      return 0;
    case "ozeki":
      return 1;
    case "sekiwake":
      return 2;
    case "komusubi":
      return 3;
    case "maegashira":
      return 4 + (pos.rankNumber ?? 0);
    default:
      return 99;
  }
}

/** Positional drop in rank-positions, or undefined when not computable
 *  (cross-division moves — ordinal arithmetic across divisions is not
 *  meaningful enough to report). Same-rank numbered drops use the rankNumber
 *  delta; makuuchi cross-tier drops use the ordinal ladder. */
function positionalDrop(oldPos: RankPosition, newPos: RankPosition): number | undefined {
  if (oldPos.rank === newPos.rank && oldPos.rankNumber !== undefined && newPos.rankNumber !== undefined) {
    return newPos.rankNumber - oldPos.rankNumber;
  }
  const makuuchiRanks = new Set(["yokozuna", "ozeki", "sekiwake", "komusubi", "maegashira"]);
  if (makuuchiRanks.has(oldPos.rank) && makuuchiRanks.has(newPos.rank)) {
    return makuuchiOrdinal(newPos) - makuuchiOrdinal(oldPos);
  }
  return undefined;
}

const DIVISION_ORDER = ["makuuchi", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"];

function divisionIndex(division: string): number {
  const i = DIVISION_ORDER.indexOf(division);
  return i === -1 ? 99 : i;
}

/** rankNumber is meaningless for unnumbered ranks — snapshots may carry
 *  stray values, so strip it before comparison or east/east equality breaks. */
function normalizedPos(rank: string, side: "east" | "west", rankNumber: number | undefined): RankPosition {
  return (NUMBERED_RANKS.has(rank)
    ? { rank, side, rankNumber: rankNumber ?? 99 }
    : { rank, side }) as RankPosition;
}

/** Previous basho id in the six-basho calendar — hatsu wraps to last year's kyushu. */
function previousBashoId(bashoId: string): string | undefined {
  const match = /^([a-z]+)-(\d+)$/.exec(bashoId);
  if (!match) return undefined;
  const [, name, yearStr] = match;
  const idx = BASHO_ORDER.indexOf(name as (typeof BASHO_ORDER)[number]);
  if (idx === -1) return undefined;
  const year = Number(yearStr);
  if (idx === 0) return `${BASHO_ORDER[BASHO_ORDER.length - 1]}-${year - 1}`;
  return `${BASHO_ORDER[idx - 1]}-${year}`;
}

function ordinalWord(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

function isFirstMakuuchiEntry(r: Rikishi, e: BanzukeEntry): boolean {
  return (
    e.division === "makuuchi" &&
    (r.makuuchiBashoCount ?? 0) === 0 &&
    !(r.careerHistory ?? []).some((snap) => snap.division === "makuuchi")
  );
}

interface Hit {
  rikishiId: string;
  text: string;
}

/** Shared scan state threaded through the per-class scanners — extraction
 *  seam required by the function-length budget gate. */
interface ScanEnv {
  world: WorldState;
  rng: SeededRNG;
  lines: PbpLine[];
  claimed: Set<string>;
  newBanzukeByRikishiId: Map<string, BanzukeEntry>;
  eventKindByRikishiId: Map<string, MovementEvent["kind"]>;
  readEffective: (id: string) => Rikishi | undefined;
  firstEntries: { id: string; r: Rikishi; entry: BanzukeEntry }[];
  firstEntryIds: Set<string>;
}

function pushLine(env: ScanEnv, hit: Hit, suffix?: string): void {
  env.lines.push({
    text: hit.text,
    id: `digest-${hit.rikishiId}-${suffix ?? env.lines.length}`,
    phase: "post_bout",
    tags: ["banzuke_digest"],
  });
  env.claimed.add(hit.rikishiId);
}

/** Iterate the new banzuke in order, emitting the first-match hit per rikishi
 *  until the cap. Collection order IS the emission order — callers run in
 *  class-priority sequence. */
function runScan(env: ScanEnv, match: (id: string, r: Rikishi, e: BanzukeEntry) => Hit | null): void {
  if (env.lines.length >= DIGEST_CAP) return;
  for (const [id, entry] of env.newBanzukeByRikishiId) {
    if (env.lines.length >= DIGEST_CAP) return;
    if (env.claimed.has(id)) continue;
    const rikishi = env.readEffective(id);
    if (!rikishi) continue;
    const hit = match(id, rikishi, entry);
    if (hit) pushLine(env, hit);
  }
}

/** W AB3 — stable-production streak bookkeeping. Runs for EVERY heya at every
 *  publish, independent of whether any digest line ends up firing. */
function updateDebutStreaks(
  world: WorldState,
  producingHeyaIds: Set<string>,
  bashoId: string,
  builder: Builder
): void {
  const prevId = previousBashoId(bashoId);
  for (const heya of world.heyas.values()) {
    const existing = heya.makuuchiDebutStreak;
    if (producingHeyaIds.has(heya.id)) {
      const continued = existing !== undefined && existing.lastBashoId === prevId;
      const count = continued ? existing.count + 1 : 1;
      builder.updateHeya(heya.id, { makuuchiDebutStreak: { count, lastBashoId: bashoId } });
    } else if (existing !== undefined) {
      builder.updateHeya(heya.id, { makuuchiDebutStreak: undefined });
    }
  }
}

/** Classes 1-3 — form/table watches: hat-trick, kadoban arithmetic, ozeki run. */
function scanWatchClasses(env: ScanEnv): void {
  const { world, rng } = env;

  runScan(env, (_id, r, e) => {
    if (e.division !== "makuuchi" || (r.consecutiveYusho ?? 0) !== 2) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.hat_trick_watch", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });

  runScan(env, (id, r, e) => {
    if (e.position.rank !== "ozeki") return null;
    if (!world.competition?.ozekiKadoban?.[id]?.isKadoban) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.kadoban_math", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      N: String(kachiKoshiThreshold("ozeki")),
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });

  runScan(env, (_id, r, e) => {
    if (e.position.rank !== "sekiwake") return null;
    const hist = r.careerHistory ?? [];
    let run = 0;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (hist[i].wins >= 10) run++;
      else break;
    }
    if (run < 2) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.ozeki_run", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      N: String(run),
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });
}

/** Classes 4-7 — the rise-and-arrival stories: fast rises, career highs,
 *  dark-horse returns, ordinary debutants. */
function scanDebutClasses(env: ScanEnv): void {
  const { rng } = env;

  runScan(env, (_id, r, e) => {
    if (!isFirstMakuuchiEntry(r, e)) return null;
    const ordinal = r.makuuchiDebutBashoCount;
    if (ordinal === undefined || ordinal > FAST_RISE_ORDINAL_MAX) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.record_watch", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      N: String(ordinal),
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });

  // career_high_risers — first-time makuuchi entrants excluded: a first
  // top-division cap is a debutants/record_watch story, not a career-high
  // riser story (otherwise this class would swallow every debutant).
  runScan(env, (_id, r, e) => {
    const hist = r.careerHistory ?? [];
    if (hist.length < 1) return null;
    if (isFirstMakuuchiEntry(r, e)) return null;
    const newPos = normalizedPos(e.position.rank, e.position.side, e.position.rankNumber);
    const beatsAll = hist.every((s) =>
      compareRanks(newPos, normalizedPos(s.rank, s.side, s.rankNumber)) < 0
    );
    if (!beatsAll) return null;
    const rankLabel =
      e.position.rankNumber !== undefined && NUMBERED_RANKS.has(e.position.rank)
        ? `${e.position.rank} ${e.position.rankNumber}`
        : e.position.rank;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.career_high_risers", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      NEWRANK: rankLabel,
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });

  // dark_horse_return — window-confirmed tier re-entry after >= 4 away.
  runScan(env, (_id, r, e) => {
    const hist = r.careerHistory ?? [];
    const inSanyaku = SANYAKU_RANKS.has(e.position.rank);
    if (!inSanyaku && e.division !== "makuuchi") return null;
    const inTier = (division: string, rank: string): boolean =>
      inSanyaku ? SANYAKU_RANKS.has(rank) : division === "makuuchi";
    // Trailing consecutive out-of-tier snapshots, newest-first. The run must
    // END inside the window — an older in-tier snapshot positively confirms
    // prior presence. If the scan consumes every snapshot without hitting
    // the tier he is either a debutant or the window truncated a longer
    // absence — unverifiable, suppress.
    let runCount = 0;
    let confirmed = false;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (!inTier(hist[i].division, hist[i].rank)) {
        runCount++;
      } else {
        confirmed = true;
        break;
      }
    }
    if (runCount < 4 || !confirmed) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.dark_horse_return", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      N: String(runCount),
      TIER: inSanyaku ? "sanyaku" : "makuuchi",
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });

  runScan(env, (_id, r, e) => {
    if (!isFirstMakuuchiEntry(r, e)) return null;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.debutants", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });
}

/** Classes 8-9 — the demotion-side stories: plummets and lucky escapes. */
function scanMovementClasses(env: ScanEnv): void {
  const { rng, eventKindByRikishiId } = env;

  runScan(env, (id, r, e) => {
    if (eventKindByRikishiId.get(id) !== "demotion") return null;
    const hist = r.careerHistory ?? [];
    const latest = hist[hist.length - 1];
    if (!latest) return null;
    const oldPos = normalizedPos(latest.rank, latest.side, latest.rankNumber);
    const sameDivision = latest.division === e.division;
    const drop = sameDivision
      ? positionalDrop(oldPos, normalizedPos(e.position.rank, e.position.side, e.position.rankNumber))
      : undefined;
    if (drop !== undefined && drop >= 8) {
      const res = BardEngine.resolve(rng, "media.banzuke_digest.plummet_positions", {
        SHIKONA: r.shikona,
        rikishiId: r.id,
        N: String(drop),
      });
      return res.text ? { rikishiId: r.id, text: res.text } : null;
    }
    const exitedDivision = divisionIndex(e.division) > divisionIndex(latest.division);
    if (exitedDivision && latest.losses >= 10) {
      const res = BardEngine.resolve(rng, "media.banzuke_digest.plummet_division_exit", {
        SHIKONA: r.shikona,
        rikishiId: r.id,
        N: String(latest.losses),
      });
      return res.text ? { rikishiId: r.id, text: res.text } : null;
    }
    return null;
  });

  runScan(env, (id, r, e) => {
    const kind = eventKindByRikishiId.get(id);
    if (kind !== "lateral" && kind !== "demotion") return null;
    const hist = r.careerHistory ?? [];
    const latest = hist[hist.length - 1];
    if (!latest || latest.losses < 9) return null;
    if (kind === "demotion") {
      if (latest.division !== e.division) return null;
      const drop = positionalDrop(
        normalizedPos(latest.rank, latest.side, latest.rankNumber),
        normalizedPos(e.position.rank, e.position.side, e.position.rankNumber)
      );
      if (drop === undefined || drop > 3) return null;
    }
    const res = BardEngine.resolve(rng, "media.banzuke_digest.lucky_escape", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      N: String(latest.losses),
    });
    return res.text ? { rikishiId: r.id, text: res.text } : null;
  });
}

/** W AB3 — nationality milestones + stable-production lines. Attached to the
 *  first-entry population regardless of which debut class (if any) claimed
 *  the rikishi — these are nation/stable stories, exempt from per-rikishi
 *  dedupe, but they count toward the digest cap. */
function emitMilestoneLines(env: ScanEnv, builder: Builder): void {
  const { world, rng } = env;

  const reachedMakuuchi = (x: {
    division?: string;
    makuuchiBashoCount?: number;
    makuuchiDebutBashoCount?: number;
    careerHistory?: { division: string }[];
  }): boolean =>
    x.division === "makuuchi" ||
    (x.makuuchiBashoCount ?? 0) > 0 ||
    x.makuuchiDebutBashoCount !== undefined ||
    (x.careerHistory ?? []).some((snap) => snap.division === "makuuchi");

  for (const { id, r } of env.firstEntries) {
    if (env.lines.length >= DIGEST_CAP) break;
    const nationality = r.nationality;
    if (!nationality) continue;
    let priors = 0;
    for (const x of world.rikishi.values()) {
      if (x.id === id || env.firstEntryIds.has(x.id)) continue;
      if (x.nationality !== nationality) continue;
      const eff = env.readEffective(x.id) ?? x;
      const onNewSheet = env.newBanzukeByRikishiId.get(x.id)?.division === "makuuchi";
      if (onNewSheet || reachedMakuuchi(eff)) priors++;
    }
    for (const [, x] of world.historicalRikishi ?? []) {
      const nat = (x as { nationality?: string }).nationality;
      if (!nat || nat !== nationality) continue;
      const peak = (x as { peakDivision?: string }).peakDivision;
      const count = (x as { makuuchiBashoCount?: number }).makuuchiBashoCount ?? 0;
      const full = x as Rikishi;
      if (peak === "makuuchi" || count > 0 || reachedMakuuchi(full)) priors++;
    }
    const ordinal = priors + 1;
    // Ordinal gate: first/second/third-of-nation is news; beyond that the
    // pipeline is established and the line is noise.
    if (ordinal > 3) continue;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.nationality_milestone", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      NATIONALITY: nationality,
      ORDINAL: ordinalWord(ordinal),
    });
    if (res.text) {
      env.lines.push({
        text: res.text,
        id: `digest-${id}-nation`,
        phase: "post_bout",
        tags: ["banzuke_digest"],
      });
    }
  }

  for (const { id, r } of env.firstEntries) {
    if (env.lines.length >= DIGEST_CAP) break;
    const heya = builder.effectiveHeya(world, r.heyaId);
    const streak = heya?.makuuchiDebutStreak;
    if (!heya || !streak || streak.count < 2) continue;
    const res = BardEngine.resolve(rng, "media.banzuke_digest.stable_production", {
      SHIKONA: r.shikona,
      rikishiId: r.id,
      HEYA: heya.name,
      ORDINAL: ordinalWord(streak.count),
    });
    if (res.text) {
      env.lines.push({
        text: res.text,
        id: `digest-${id}-streak`,
        phase: "post_bout",
        tags: ["banzuke_digest"],
      });
    }
  }
}

/** W AB8 — weight-drift lines: every sekitori whose weight moved >= 5kg
 *  since the latest snapshot, largest drift first. */
function scanPhysiqueDrift(env: ScanEnv, sekitoriIds: string[]): void {
  const { rng } = env;
  const drifters: { id: string; r: Rikishi; delta: number }[] = [];
  for (const id of sekitoriIds) {
    if (env.claimed.has(id)) continue;
    const r = env.readEffective(id);
    if (!r) continue;
    const hist = r.careerHistory ?? [];
    const latest = hist[hist.length - 1];
    if (!latest || latest.weight === undefined) continue;
    const delta = r.weight - latest.weight;
    if (Math.abs(delta) >= DRIFT_THRESHOLD_KG) drifters.push({ id, r, delta });
  }
  drifters.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || (a.id < b.id ? -1 : 1));
  for (const { id, r, delta } of drifters) {
    if (env.lines.length >= DIGEST_CAP) break;
    if (env.claimed.has(id)) continue;
    const kg = Math.round(Math.abs(delta));
    const res = delta > 0
      ? BardEngine.resolve(rng, "media.banzuke_digest.physique_drift_gain", {
          SHIKONA: r.shikona,
          rikishiId: r.id,
          N: String(kg),
        })
      : BardEngine.resolve(rng, "media.banzuke_digest.physique_drift_loss", {
          SHIKONA: r.shikona,
          rikishiId: r.id,
          N: String(kg),
        });
    if (!res.text) continue;
    pushLine(env, { rikishiId: id, text: res.text });
  }
}

/** W AB8 — heaviest / lightest / tallest extremes with tie variants. */
function scanPhysiqueExtremes(env: ScanEnv, sekitoriIds: string[]): void {
  const { rng } = env;

  for (const extreme of ["weight-max", "weight-min", "height-max"] as const) {
    if (env.lines.length >= DIGEST_CAP) break;
    const measured: { id: string; r: Rikishi; value: number }[] = [];
    for (const id of sekitoriIds) {
      const r = env.readEffective(id);
      if (!r) continue;
      const value = extreme === "height-max" ? r.height : r.weight;
      if (value === undefined) continue;
      measured.push({ id, r, value });
    }
    if (measured.length === 0) continue;
    const target =
      extreme === "weight-min"
        ? Math.min(...measured.map((m) => m.value))
        : Math.max(...measured.map((m) => m.value));
    const holders = measured.filter((m) => m.value === target);
    const primary = holders[0];
    if (!primary || env.claimed.has(primary.id)) continue;
    const tied = holders.length > 1 ? holders.find((h) => h.id !== primary.id) : undefined;
    const n = String(Math.round(target));
    let res: { text: string } | null = null;
    if (extreme === "weight-max") {
      res = tied
        ? BardEngine.resolve(rng, "media.banzuke_digest.physique_heaviest_tie", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
            OTHER: tied.r.shikona,
          })
        : BardEngine.resolve(rng, "media.banzuke_digest.physique_heaviest", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
          });
    } else if (extreme === "weight-min") {
      res = tied
        ? BardEngine.resolve(rng, "media.banzuke_digest.physique_lightest_tie", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
            OTHER: tied.r.shikona,
          })
        : BardEngine.resolve(rng, "media.banzuke_digest.physique_lightest", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
          });
    } else {
      res = tied
        ? BardEngine.resolve(rng, "media.banzuke_digest.physique_tallest_tie", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
            OTHER: tied.r.shikona,
          })
        : BardEngine.resolve(rng, "media.banzuke_digest.physique_tallest", {
            SHIKONA: primary.r.shikona,
            rikishiId: primary.id,
            N: n,
          });
    }
    if (res?.text) pushLine(env, { rikishiId: primary.id, text: res.text });
  }
}

/**
 * W AB1 + W AB3 + W AB8 — banzuke-day analysis digest.
 *
 * Emits ONE BASHO_STATUS event per publish — the newspaper's banzuke-day
 * column — carrying up to DIGEST_CAP narrative lines in strict class
 * priority order (first-match-wins per rikishi). Every number in every line
 * derives from the sources named per class; classes that cannot verify
 * their number stay silent rather than estimate.
 *
 * Bard discipline: every resolve call is written literal-path with literal
 * token keys at the call site — the token-integrity audit must classify
 * every call. Scans run in priority order so collection order IS the
 * emission order.
 */
export function emitBanzukeDigest(
  world: WorldState,
  events: MovementEvent[],
  newBanzukeByRikishiId: Map<string, BanzukeEntry>,
  builder: Builder,
  ctx: { bashoId: string }
): void {
  const rng = rngForWorld(world, "narrative", "banzuke_digest");
  const eventKindByRikishiId = new Map<string, MovementEvent["kind"]>();
  for (const evt of events) eventKindByRikishiId.set(evt.rikishiId, evt.kind);

  const readEffective = (id: string): Rikishi | undefined =>
    builder.effectiveRikishi(world, id);

  // First-time makuuchi entrants this publish — computed once up front; the
  // record_watch/debutants scans, nationality milestones, and stable-production
  // streak bookkeeping all draw on this population.
  const firstEntries: { id: string; r: Rikishi; entry: BanzukeEntry }[] = [];
  for (const [id, entry] of newBanzukeByRikishiId) {
    const r = readEffective(id);
    if (!r) continue;
    if (isFirstMakuuchiEntry(r, entry)) firstEntries.push({ id, r, entry });
  }

  updateDebutStreaks(world, new Set(firstEntries.map((f) => f.r.heyaId)), ctx.bashoId, builder);

  const env: ScanEnv = {
    world,
    rng,
    lines: [],
    claimed: new Set<string>(),
    newBanzukeByRikishiId,
    eventKindByRikishiId,
    readEffective,
    firstEntries,
    firstEntryIds: new Set(firstEntries.map((f) => f.id)),
  };

  scanWatchClasses(env);
  scanDebutClasses(env);
  emitMilestoneLines(env, builder);
  scanMovementClasses(env);

  const sekitoriIds: string[] = [];
  for (const [id, entry] of newBanzukeByRikishiId) {
    if (SEKITORI_DIVISIONS.has(entry.division)) sekitoriIds.push(id);
  }
  scanPhysiqueDrift(env, sekitoriIds);
  scanPhysiqueExtremes(env, sekitoriIds);

  if (env.lines.length === 0) return;

  builder.logEvent(
    "BASHO_STATUS",
    "banzuke_digest",
    {
      status: "banzuke_digest",
      incident: "Banzuke-Day Analysis",
      narrative: env.lines.slice(0, DIGEST_CAP),
    },
    { importance: "notable" }
  );
}
