/**
 * practiceReports.ts — W AB6 keiko (practice) session simulator + media.
 *
 * The honest substrate for practice coverage: scorelines are RESOLVED by
 * seeded simulation and persisted to `world.training.keikoReports` before
 * any media exists. The press emitter then reports the persisted numbers
 * verbatim — nothing is invented at coverage time.
 *
 * Resolution is cosmetic: no stat, fatigue, or form effects. Degeiko's
 * existing flat gains remain the only mechanical effect of a session.
 *
 * Two generation sources:
 *  - degeiko sessions (cross-stable training stints) — recorded inside
 *    `applySession` via `recordDegeikoKeikoSession`
 *  - intra-heya high-heat weeks — friction-chemistry sparring pairs
 *    involving at least one sekitori, the competitive texture that
 *    actually produces newsworthy practice
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { KeikoPairing, KeikoReport } from "@/engine/types/training";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { rngForWorld } from "@/engine/core/rng";
import type { SeededRNG } from "@/engine/core/rng";
import { clamp } from "@/engine/utils/math";
import { BardEngine } from "@/engine/bard/BardEngine";

/** Cap on the persisted ring buffer — oldest sessions drop off. */
export const KEIKO_REPORT_CAP = 40;

const SEKITORI_DIVISIONS = new Set(["juryo", "makuuchi"]);
const SANYAKU_RANKS = new Set(["komusubi", "sekiwake", "ozeki", "yokozuna"]);

/**
 * Practice-bout win probability: linear in the strength gap, clamped so a
 * mismatch never becomes a formality — even a hopeless partner sometimes
 * holds his ground in practice, and even a yokozuna drops practice bouts.
 */
export function practiceWinProb(aStrength: number, bStrength: number): number {
  return clamp(0.5 + (aStrength - bStrength) / 400, 0.1, 0.9);
}

/** Sum of the three primary stats — the lightweight practice strength. */
function strengthOf(r: Rikishi): number {
  return (r.stats?.power ?? 0) + (r.stats?.speed ?? 0) + (r.stats?.technique ?? 0);
}

/** Resolve one pairing's series — bout count then per-bout draws, in a
 *  fixed order so the stream is replay-stable. */
function resolveSeries(rng: SeededRNG, aStrength: number, bStrength: number): { aWins: number; bouts: number } {
  const bouts = rng.int(5, 15);
  const p = practiceWinProb(aStrength, bStrength);
  let aWins = 0;
  for (let i = 0; i < bouts; i++) {
    if (rng.next() < p) aWins++;
  }
  return { aWins, bouts };
}

/**
 * Record a degeiko session's practice series. Called from
 * `DegeikoService.applySession` with the session's visitor/partner
 * population. DOES NOT write the training segment itself — pushes onto the
 * caller's accumulator so one pass produces one wholesale array write
 * (intra-builder array writes clobber).
 */
export function recordDegeikoKeikoSession(
  world: WorldState,
  accumulator: KeikoReport[],
  ctx: {
    hostHeyaId: Id;
    visitorHeyaId: Id;
    visitorIds: Id[];
    partners: Rikishi[];
  }
): void {
  const rng = rngForWorld(
    world,
    "keiko",
    `degeiko_${ctx.hostHeyaId}_${ctx.visitorHeyaId}_${world.year}_${world.week}`
  );
  const pairings: KeikoPairing[] = [];
  const sortedPartners = [...ctx.partners].sort((a, b) => a.id.localeCompare(b.id));
  for (const visitorId of [...ctx.visitorIds].sort()) {
    const visitor = world.rikishi.get(visitorId);
    if (!visitor) continue;
    for (const partner of sortedPartners) {
      if (partner.id === visitor.id) continue;
      const series = resolveSeries(rng, strengthOf(visitor), strengthOf(partner));
      pairings.push({ aId: visitor.id, bId: partner.id, ...series });
    }
  }
  if (pairings.length === 0) return;
  accumulator.push({
    week: world.week,
    year: world.year,
    hostHeyaId: ctx.hostHeyaId,
    visitorHeyaId: ctx.visitorHeyaId,
    pairings,
  });
}

/**
 * Weekly intra-heya keiko generation — friction-chemistry sparring pairs
 * involving at least one sekitori. Competitive friction is the heat that
 * produces newsworthy practice; rut pairs and lower-division grinding are
 * texture-free by design.
 */
export function generateIntraHeyaKeiko(world: WorldState): StateImpact {
  const builder = createImpactBuilder("generateIntraHeyaKeiko");
  const sparring = world.training?.sparringPairs;
  if (!sparring) return builder.build();

  const rng = rngForWorld(world, "keiko", `intra_${world.year}_${world.week}`);
  const reports = [...(world.training?.keikoReports ?? [])];
  let added = false;

  // Sorted iteration — Map insertion order is not a determinism guarantee
  // across save/load round-trips.
  const heyaEntries = [...sparring.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [heyaId, sparringState] of heyaEntries) {
    const pairs = Object.values(sparringState.pairs ?? {}).sort((a, b) => a.key.localeCompare(b.key));
    const pairings: KeikoPairing[] = [];
    for (const pair of pairs) {
      if (pair.chemistry !== "friction") continue;
      const a = world.rikishi.get(pair.aId);
      const b = world.rikishi.get(pair.bId);
      if (!a || !b) continue;
      if (!SEKITORI_DIVISIONS.has(a.division) && !SEKITORI_DIVISIONS.has(b.division)) continue;
      const series = resolveSeries(rng, strengthOf(a), strengthOf(b));
      pairings.push({ aId: pair.aId, bId: pair.bId, ...series });
    }
    if (pairings.length > 0) {
      reports.push({
        week: world.week,
        year: world.year,
        hostHeyaId: heyaId,
        visitorHeyaId: null,
        pairings,
      });
      added = true;
    }
  }

  if (!added) return builder.build();
  builder.updateTraining({ keikoReports: reports.slice(-KEIKO_REPORT_CAP) });
  return builder.build();
}

/** The ranked participant of a pairing, for elite-involvement gating. */
function pairingHasElite(world: WorldState, pairing: KeikoPairing): boolean {
  const a = world.rikishi.get(pairing.aId);
  const b = world.rikishi.get(pairing.bId);
  return Boolean(
    (a && SANYAKU_RANKS.has(a.rank)) || (b && SANYAKU_RANKS.has(b.rank))
  );
}

/**
 * Weekly keiko media — at most one note per week, covering the highest
 * total-bouts session of the CURRENT week that involves at least one
 * sanyaku-or-better rikishi. Inter-basho texture only: no coverage during
 * a running tournament. The featured scoreline is the persisted one,
 * verbatim, from the elite participant's perspective.
 */
export function emitKeikoMedia(world: WorldState): StateImpact {
  const builder = createImpactBuilder("emitKeikoMedia");
  if (world.cyclePhase === "active_basho") return builder.build();

  const thisWeek = (world.training?.keikoReports ?? []).filter(
    (r) => r.week === world.week && r.year === world.year
  );
  if (thisWeek.length === 0) return builder.build();

  const eligible = thisWeek
    .map((report) => ({
      report,
      totalBouts: report.pairings.reduce((sum, p) => sum + p.bouts, 0),
      elite: report.pairings.some((p) => pairingHasElite(world, p)),
    }))
    .filter((x) => x.elite)
    .sort((x, y) => y.totalBouts - x.totalBouts);
  if (eligible.length === 0) return builder.build();

  const picked = eligible[0].report;
  // Feature the pairing with the most bouts that involves an elite; the
  // subject is the elite participant, scoreline from his perspective.
  const featured = [...picked.pairings]
    .filter((p) => pairingHasElite(world, p))
    .sort((a, b) => b.bouts - a.bouts)[0];
  if (!featured) return builder.build();

  const aRikishi = world.rikishi.get(featured.aId);
  const bRikishi = world.rikishi.get(featured.bId);
  if (!aRikishi || !bRikishi) return builder.build();
  const subjectIsA = SANYAKU_RANKS.has(aRikishi.rank) || !SANYAKU_RANKS.has(bRikishi.rank);
  const subject = subjectIsA ? aRikishi : bRikishi;
  const opponent = subjectIsA ? bRikishi : aRikishi;
  const subjectWins = subjectIsA ? featured.aWins : featured.bouts - featured.aWins;
  const subjectLosses = featured.bouts - subjectWins;

  const rng = rngForWorld(world, "media", `keiko_${world.year}_${world.week}`);
  const dominant = subjectWins / featured.bouts >= 0.75;
  const hostName = world.heyas.get(picked.hostHeyaId)?.name ?? "";
  const res = dominant
    ? BardEngine.resolve(rng, "media.keiko.report_dominant", {
        SHIKONA: subject.shikona,
        OPPONENT: opponent.shikona,
        WINS: String(subjectWins),
        LOSSES: String(subjectLosses),
        HEYA: hostName,
      })
    : BardEngine.resolve(rng, "media.keiko.report", {
        SHIKONA: subject.shikona,
        OPPONENT: opponent.shikona,
        WINS: String(subjectWins),
        LOSSES: String(subjectLosses),
        HEYA: hostName,
      });
  if (!res.text) return builder.build();

  const line: PbpLine = {
    text: res.text,
    id: `keiko-${world.year}-${world.week}`,
    phase: "post_bout",
    tags: ["keiko_report"],
  };
  builder.logEvent(
    "TRAINING_UPDATE",
    "training",
    {
      status: "keiko_report",
      incident: "Practice Report",
      narrative: [line],
    },
    { heyaId: picked.hostHeyaId, importance: "minor" }
  );
  return builder.build();
}
