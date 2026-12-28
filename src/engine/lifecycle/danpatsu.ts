/**
 * danpatsu.ts — W AB9 retirement-ceremony scheduling + coverage.
 *
 * Real sumo: the danpatsu-shiki (hair-cutting ceremony) does not happen at
 * retirement — it is scheduled months later, in an arena scaled to the
 * career. Yokozuna and ozeki draw multi-line coverage with guest texture;
 * rank-and-file sekitori a single line; the lower-division journeyman is
 * not covered unless he was beloved (200+ career wins).
 *
 * Entries live in `world.narrative.pendingDanpatsu` keyed by rikishiId —
 * keyed composition keeps multi-retirement batches safe under deep merge.
 */
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { PbpLine } from "@/engine/bout/boutNarrative";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { rngForWorld } from "@/engine/core/rng";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { BardEngine } from "@/engine/bard/BardEngine";

const SEKITORI_DIVISIONS = new Set(["juryo", "makuuchi"]);
/** Beloved-veteran floor — career wins that make even a non-sekitori
 *  retirement ceremony newsworthy. */
const POPULAR_WINS_THRESHOLD = 200;

type Prestige = "yokozuna" | "ozeki" | "sekitori" | "popular";

function prestigeFor(rikishi: Rikishi): Prestige | null {
  if (rikishi.rank === "yokozuna") return "yokozuna";
  if (rikishi.rank === "ozeki") return "ozeki";
  const hadSekitori = (rikishi.careerHistory ?? []).some((snap) =>
    SEKITORI_DIVISIONS.has(snap.division)
  ) || SEKITORI_DIVISIONS.has(rikishi.division);
  if (hadSekitori) return "sekitori";
  if ((rikishi.careerWins ?? 0) >= POPULAR_WINS_THRESHOLD) return "popular";
  return null;
}

/** Month arithmetic on the (year, month) civil grid — returns the target
 *  `offset` months ahead, wrapping years. */
export function offsetMonth(year: number, month: number, offset: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + offset;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/**
 * Schedule the ceremony at retirement time. Called from
 * `retireRikishiInternal` — never for the deceased (the dead have no
 * hair to cut). Offset is 2–6 months on the seeded lifecycle stream.
 */
export function scheduleDanpatsuForRetiree(
  world: WorldState,
  rikishi: Rikishi,
  builder: ImpactBuilder
): void {
  const prestige = prestigeFor(rikishi);
  if (!prestige) return;
  const rng = rngForWorld(world, "lifecycle", `danpatsu_${rikishi.id}`);
  const civil = getWorldCivilDate(world);
  const target = offsetMonth(civil.year, civil.month, rng.int(2, 6));
  // Wholesale read-modify-write: the narrative segment applies ONE level
  // deep, so pendingDanpatsu is REPLACED by every write — a keys-only patch
  // would silently destroy entries scheduled in earlier batches (the exact
  // defect the year-horizon determinism run exposed). Within one builder,
  // foldSegmentChannel's deep merge unions disjoint retiree keys across the
  // batch, so multi-retirement phases still compose correctly.
  const existing = world.narrative?.pendingDanpatsu ?? {};
  builder.updateNarrative({
    pendingDanpatsu: {
      ...existing,
      [rikishi.id]: {
        rikishiId: rikishi.id,
        ...(rikishi.personId !== undefined ? { personId: rikishi.personId } : {}),
        scheduledYear: target.year,
        scheduledMonth: target.month,
        prestige,
      },
    },
  });
}

function dueEntries(world: WorldState) {
  const pending = world.narrative?.pendingDanpatsu ?? {};
  const civil = getWorldCivilDate(world);
  const nowIndex = civil.year * 12 + (civil.month - 1);
  return Object.values(pending).filter(
    (entry) =>
      entry !== undefined &&
      entry !== null &&
      entry.scheduledYear * 12 + (entry.scheduledMonth - 1) <= nowIndex
  );
}

/**
 * Weekly firing pass — piggybacked inside phase06_narrative. Entries whose
 * scheduled month has arrived (or passed — late rather than never) emit
 * prestige-scaled coverage and are cleared by explicit undefined.
 */
export function fireDueDanpatsu(world: WorldState): StateImpact {
  const builder = createImpactBuilder("fireDueDanpatsu");
  const due = dueEntries(world);
  if (due.length === 0) return builder.build();

  // Deterministic processing order.
  const sorted = [...due].sort((a, b) => a.rikishiId.localeCompare(b.rikishiId));
  for (const entry of sorted) {
    const archived = world.historicalRikishi?.get(entry.rikishiId) ?? world.rikishi.get(entry.rikishiId);
    const shikona =
      (archived as { shikona?: string } | undefined)?.shikona ?? "the retiree";
    const rng = rngForWorld(world, "media", `danpatsu_${entry.rikishiId}`);
    const lines: PbpLine[] = [];

    const elite = entry.prestige === "yokozuna" || entry.prestige === "ozeki";
    const main = elite
      ? BardEngine.resolve(rng, "media.danpatsu.main_elite", {
          SHIKONA: shikona,
          RANK_LABEL: entry.prestige,
        })
      : BardEngine.resolve(rng, "media.danpatsu.main", {
          SHIKONA: shikona,
        });
    if (main.text) {
      lines.push({
        text: main.text,
        id: `danpatsu-${entry.rikishiId}-main`,
        phase: "post_bout",
        tags: ["danpatsu"],
      });
    }

    if (elite) {
      const guests = BardEngine.resolve(rng, "media.danpatsu.guest_texture", {
        SHIKONA: shikona,
      });
      if (guests.text) {
        lines.push({
          text: guests.text,
          id: `danpatsu-${entry.rikishiId}-guests`,
          phase: "post_bout",
          tags: ["danpatsu"],
        });
      }
    }

    if (lines.length > 0) {
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "career",
        {
          status: "danpatsu",
          incident: "Danpatsu-shiki",
          narrative: lines,
        },
        {
          rikishiId: entry.rikishiId,
          importance: elite ? "notable" : "minor",
        }
      );
    }

  }

  // Wholesale replacement carries deletion implicitly: write the survivors
  // only. No undefined tombstones — they literally persist through the
  // shallow apply and crash the next scan (the year-sim defect).
  const firedIds = new Set(sorted.map((e) => e.rikishiId));
  const survivors: NonNullable<WorldState["narrative"]["pendingDanpatsu"]> = {};
  for (const [key, value] of Object.entries(world.narrative?.pendingDanpatsu ?? {})) {
    if (value !== undefined && value !== null && !firedIds.has(key)) {
      survivors[key] = value;
    }
  }
  builder.updateNarrative({ pendingDanpatsu: survivors });
  return builder.build();
}
