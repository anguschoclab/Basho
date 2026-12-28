/**
 * gyojiIntegrity.ts — W AB13 officials integrity + scandal pipeline.
 *
 * Real sumo: the December 2026 emergency board meeting dismissed a gyoji
 * over embezzled funds — the second Christmas running, after the Kimura
 * Ginjiro case. The pattern: the exposure lives below the top ranks,
 * discovery ends the career (dismissal, forfeited retirement pay), the
 * association does not press criminal charges, and oversight is
 * "strengthened" in the aftermath.
 *
 * Pipeline: weekly incidence roll (integrity-weighted, top ranks exempt)
 * → concealed scandal state with a 2–8 week fuse → discovery: emergency
 * board meeting, dismissal, replacement minted at the same rank.
 * Replacement indexing is increment-until-unique because generateGyoji's
 * (seed, rank, index) triple is identity-bearing — scanning for collisions
 * is deterministic given pool state.
 */
import type { WorldState } from "@/engine/types/world";
import type { Gyoji } from "@/engine/types/gyoji";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { rngForWorld } from "@/engine/core/rng";
import { generateGyoji } from "@/engine/officials/GyojiService";
import { BardEngine } from "@/engine/bard/BardEngine";
import {
  GYOJI_SCANDAL_BASE_PERIOD_YEARS,
  GYOJI_SCANDAL_CONCEAL_MIN_WEEKS,
  GYOJI_SCANDAL_CONCEAL_MAX_WEEKS,
} from "@/constants/engine/officials";

/** The top ranks are never the exposure — the incentive structure and
 *  scrutiny at tate/fuku-tate are different in kind, not degree. */
const EXEMPT_RANKS = new Set<Gyoji["rank"]>(["tate", "fuku-tate"]);

/**
 * Per-gyoji weekly incident probability — the pinned formula:
 *   p = 1 / (N × 52 × BASE_YEARS) × (100 − integrity) / 65
 * so a league-average official (integrity ≈ 65) contributes exactly the
 * base rate and the league-wide expectation sits near one incident per
 * BASE_YEARS years. Exported for the rate contract test.
 */
export function gyojiIncidentWeeklyChance(gyoji: Gyoji, poolSize: number): number {
  if (EXEMPT_RANKS.has(gyoji.rank)) return 0;
  if (poolSize <= 0) return 0;
  const integrity = gyoji.integrity ?? 65;
  const base = 1 / (poolSize * 52 * GYOJI_SCANDAL_BASE_PERIOD_YEARS);
  return base * ((100 - integrity) / 65);
}

/** Mint a same-rank replacement whose identity never collides with the
 *  surviving pool. generateGyoji is deterministic per (seed, rank, index),
 *  so scanning forward until the id is free is itself deterministic. */
function mintReplacement(world: WorldState, rank: Gyoji["rank"], survivors: Gyoji[]): Gyoji {
  const seed = world.seed ?? "default";
  const taken = new Set(survivors.map((g) => g.id));
  for (let index = survivors.length; index < survivors.length + 200; index++) {
    const candidate = generateGyoji(seed, rank, index);
    if (!taken.has(candidate.id)) return candidate;
  }
  // Practically unreachable — the index space is sparse — but never loop
  // forever: salt the seed and take the first attempt.
  return generateGyoji(`${seed}-replacement-${world.year}-${world.week}`, rank, 0);
}

export function weeklyGyojiScandalScan(world: WorldState, builder: ImpactBuilder): void {
  const pool = world.gyojiPool;
  if (!pool || pool.length === 0) return;
  const rng = rngForWorld(world, "officials", `gyoji_scandal_${world.year}_${world.week}`);

  // Work on copies — the wholesale pool write replaces the array at apply.
  let nextPool: Gyoji[] = pool.map((g) => ({ ...g }));
  let dirty = false;

  // 1. Concealment countdown + discovery. Deterministic order — pool order.
  for (const gyoji of [...nextPool]) {
    const scandal = gyoji.concealedScandal;
    if (!scandal) continue;
    dirty = true;
    if (scandal.weeksRemaining > 1) {
      const target = nextPool.find((g) => g.id === gyoji.id);
      if (target) {
        target.concealedScandal = { ...scandal, weeksRemaining: scandal.weeksRemaining - 1 };
      }
      continue;
    }
    // Discovery week — the full pipeline.
    const survivors = nextPool.filter((g) => g.id !== gyoji.id);
    const replacement = mintReplacement(world, gyoji.rank, survivors);
    nextPool = [...survivors, replacement];
    emitDiscovery(builder, rng, gyoji);
  }

  // 2. New incidence — only officials not already concealing, deterministic
  // pool order for stream stability.
  for (const gyoji of nextPool) {
    if (gyoji.concealedScandal) continue;
    const p = gyojiIncidentWeeklyChance(gyoji, nextPool.length);
    if (p <= 0) continue;
    if (!rng.bool(p)) continue;
    const target = nextPool.find((g) => g.id === gyoji.id);
    if (!target) continue;
    dirty = true;
    target.concealedScandal = {
      type: "embezzlement",
      weeksRemaining: rng.int(GYOJI_SCANDAL_CONCEAL_MIN_WEEKS, GYOJI_SCANDAL_CONCEAL_MAX_WEEKS),
      onsetYear: world.year,
      onsetWeek: world.week,
    };
  }

  if (dirty) {
    builder.updateWorldField("gyojiPool", nextPool);
  }
}

function emitDiscovery(
  builder: ImpactBuilder,
  rng: ReturnType<typeof rngForWorld>,
  gyoji: Gyoji
): void {
  const lines: { text: string; id: string; phase: "post_bout"; tags: ["media"] }[] = [];
  const push = (text: string, suffix: string): void => {
    if (text) lines.push({ text, id: `gyoji-scandal-${gyoji.id}-${suffix}`, phase: "post_bout", tags: ["media"] });
  };

  const meeting = BardEngine.resolve(rng, "institutional.gyoji_scandal.emergency_meeting", {
    NAME: gyoji.name,
  });
  push(meeting.text, "meeting");
  const dismissal = BardEngine.resolve(rng, "institutional.gyoji_scandal.dismissal", {
    NAME: gyoji.name,
  });
  push(dismissal.text, "dismissal");
  const response = BardEngine.resolve(rng, "institutional.gyoji_scandal.institutional_response", {});
  push(response.text, "response");
  push(
    BardEngine.resolve(rng, "institutional.gyoji_scandal.no_charges", { NAME: gyoji.name }).text,
    "no-charges"
  );
  push(
    BardEngine.resolve(rng, "institutional.gyoji_scandal.pay_forfeited", { NAME: gyoji.name }).text,
    "pay"
  );

  builder.logEvent(
    "GOVERNANCE_RULING",
    "discipline",
    {
      status: "gyoji_scandal_discovery",
      incident: "embezzlement",
      gyojiId: gyoji.id,
      gyojiName: gyoji.name,
      gyojiRank: gyoji.rank,
      narrative: lines,
    },
    { importance: "major" }
  );
}
