/**
 * digestProjections.ts
 *
 * Projections for building weekly digest UI data.
 * Extracted from uiDigest.ts to eliminate monolithic structure.
 */

import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { RivalryPairState } from "@/constants/engine/rivalry";
import { RIVALRY_TONE_LABELS } from "@/constants/engine/rivalry";
import { queryEvents } from "@/engine/events/events";
import { generateH2HCommentary } from "@/engine/bout/h2h";
import { BardEngine } from "@/engine/bard/BardEngine";
import { SeededRNG } from "@/engine/core/rng";
import { selectInjuredRikishi, selectRecentEvents } from "@/engine/core/selectors";
import { generateRecommendations } from "@/engine/npc/advisor/AdvisorService";

/** Type representing digest kind. */
export type DigestKind =
  | "training"
  | "injury"
  | "recovery"
  | "salary"
  | "koenkai"
  | "expense"
  | "economy"
  | "scouting"
  | "narrative"
  | "culture"
  | "advisor"
  | "generic";

/** Defines the structure for digest item. */
export interface DigestItem {
  id: string;
  kind: DigestKind;
  /** Hand-written display title — present only on digest-native items.
   *  Event-sourced items carry `event` instead and resolve render-side
   *  (D4 narrative relocation: text resolution cannot run worker-side). */
  title?: string;
  detail?: string;
  /** Structured source event for event-derived items — render-side
   *  resolution input for resolveEventText. */
  event?: import("@/engine/types/events").EngineEvent;
  rikishiId?: Id;
  heyaId?: Id;
}

/** Defines the structure for digest section. */
export interface DigestSection {
  id: string;
  title: string;
  items: DigestItem[];
}

/** Defines the structure for UI digest. */
export interface UIDigest {
  time: { label: string };
  headline: string;
  counts: {
    trainingEvents: number;
    injuries: number;
    recoveries: number;
    economy: number;
    scouting: number;
  };
  sections: DigestSection[];
}

/**
 * Label for world.
 */
// @keep-export labelForWorld — live via same-file/dispatch call or public API contract
export function labelForWorld(world: WorldState): string {
  const year = world.year ?? DEFAULT_START_YEAR;
  const week = world.week ?? 0;
  const phase = world.cyclePhase ?? "interim";
  return `${year} — Week ${week} (${phase})`;
}

/**
 * Build injury section for digest.
 */
// @keep-export buildInjurySection — live via same-file/dispatch call or public API contract
export function buildInjurySection(world: WorldState): DigestSection | null {
  const injuryItems: DigestItem[] = selectInjuredRikishi(world).map((r) => {
    // bout-sustained injuries live on injuryStatus/currentInjury — the
    // legacy r.injury backward-compat alias was removed in W2 (never written
    // truthy anywhere in the engine; only ever populated in legacy saves).
    const injury = r.injuryStatus ?? r.currentInjury;
    return {
      id: `injury::${r.id}`,
      kind: "injury",
      title: `${r.shikona ?? r.name ?? r.id} injured`,
      detail: injury
        ? `${injury.severity ?? "unknown"} — ${
            "weeksRemaining" in injury
              ? (injury.weeksRemaining ?? 0)
              : (r.injuryWeeksRemaining ?? 0)
          }w remaining`
        : "Unknown injury",
      rikishiId: r.id,
    };
  });
  if (!injuryItems.length) return null;
  const sectionRng = new SeededRNG((world.seed || "section") + "_injuries");
  return {
    id: "injuries",
    title: BardEngine.resolve(sectionRng, "ui.digest.sections.injuries").text,
    items: injuryItems,
  };
}

/**
 * Build event sections for digest.
 */
// @keep-export buildEventSections — live via same-file/dispatch call or public API contract
export function buildEventSections(world: WorldState): DigestSection[] {
  const sections: DigestSection[] = [];
  const eventBuckets = selectRecentEvents(world);
  const mapEventToItem = (e: import("@/engine/events/events").EngineEvent): DigestItem => ({
    id: e.id,
    kind:
      e.category === "scouting"
        ? "scouting"
        : e.category === "economy" || e.category === "sponsor"
          ? "economy"
          : e.category === "culture"
            ? "culture"
            : e.category === "training"
              ? "training"
              : "generic",
    event: e,
    rikishiId: e.rikishiId,
    heyaId: e.heyaId,
  });

  const narrativeItems = queryEvents(world, { category: "narrative" }).map((e) => ({
    ...mapEventToItem(e),
    kind: "narrative" as const,
  }));
  const trainingItems = eventBuckets.training.map(mapEventToItem);
  const scoutItems = eventBuckets.scouting.map(mapEventToItem);
  const econItems = eventBuckets.economy.map(mapEventToItem);

  const sectionRng = new SeededRNG((world.seed || "section") + "_" + world.week);
  const sectionTitleText = (text: string, fallback: string) =>
    text && !text.includes("[MISSING") ? text : fallback;
  if (narrativeItems.length)
    sections.push({ id: "narrative", title: "Storylines", items: narrativeItems });
  if (eventBuckets.basho.length)
    sections.push({ id: "basho", title: "Basho", items: eventBuckets.basho.map(mapEventToItem) });
  if (eventBuckets.career.length)
    sections.push({
      id: "career",
      title: "Career & Roster",
      items: eventBuckets.career.map(mapEventToItem),
    });
  if (eventBuckets.milestone.length)
    sections.push({
      id: "milestone",
      title: sectionTitleText(
        BardEngine.resolve(sectionRng, "ui.digest.sections.milestones").text,
        "Milestones"
      ),
      items: eventBuckets.milestone.map(mapEventToItem),
    });
  if (eventBuckets.rivalry.length)
    sections.push({
      id: "rivalry",
      title: "Rivalries",
      items: eventBuckets.rivalry.map(mapEventToItem),
    });
  if (eventBuckets.governance.length)
    sections.push({
      id: "governance",
      title: sectionTitleText(
        BardEngine.resolve(sectionRng, "ui.digest.sections.governance").text,
        "Governance"
      ),
      items: eventBuckets.governance.map(mapEventToItem),
    });
  if (eventBuckets.welfare.length)
    sections.push({
      id: "welfare",
      title: "Welfare & Compliance",
      items: eventBuckets.welfare.map(mapEventToItem),
    });
  if (eventBuckets.media.length)
    sections.push({
      id: "media",
      title: sectionTitleText(
        BardEngine.resolve(sectionRng, "ui.digest.sections.media").text,
        "Media"
      ),
      items: eventBuckets.media.map(mapEventToItem),
    });
  if (eventBuckets.facility.length)
    sections.push({
      id: "facility",
      title: "Facilities",
      items: eventBuckets.facility.map(mapEventToItem),
    });
  if (eventBuckets.culture.length)
    sections.push({
      id: "culture",
      title: "Fortune & Tradition",
      items: eventBuckets.culture.map(mapEventToItem),
    });
  if (trainingItems.length)
    sections.push({
      id: "training",
      title: sectionTitleText(
        BardEngine.resolve(sectionRng, "ui.digest.sections.training").text,
        "Training"
      ),
      items: trainingItems,
    });
  if (scoutItems.length) sections.push({ id: "scouting", title: "Scouting", items: scoutItems });
  if (econItems.length)
    sections.push({
      id: "economy",
      title: sectionTitleText(
        BardEngine.resolve(sectionRng, "ui.digest.sections.economy").text,
        "Economy"
      ),
      items: econItems,
    });

  return sections;
}

/**
 * Build headline for digest.
 */
// @keep-export buildHeadline — live via same-file/dispatch call or public API contract
export function buildHeadline(
  world: WorldState,
  matchupCount: number,
  injuryCount: number
): string {
  const rng = world.rng || new SeededRNG(world.seed || "weekly_digest");
  const basho = world.competition.basho;
  return basho && world.cyclePhase === "active_basho"
    ? BardEngine.resolve(rng, "ui.digest.status.basho_day", {
        DAY: (basho.day ?? 1).toString(),
        DETAIL: matchupCount ? "Key matchups highlighted." : "Tournament in progress.",
      }).text
    : injuryCount
      ? BardEngine.resolve(rng, "ui.digest.status.injured", {
          INJURY_COUNT: injuryCount.toString(),
        }).text
      : BardEngine.resolve(rng, "ui.digest.status.no_events").text;
}

/**
 * Build matchup items for digest.
 */
// @keep-export buildMatchupItems — live via same-file/dispatch call or public API contract
export function buildMatchupItems(world: WorldState): {
  items: DigestItem[];
  section?: DigestSection;
} {
  const matchupItems: DigestItem[] = [];
  const basho = world.competition.basho;
  if (basho && world.cyclePhase === "active_basho" && world.week > 1) {
    const day = basho.day ?? 1;
    let matchupCount = 0;
    for (const match of basho.matches || []) {
      if (match.day !== day) continue;
      if (matchupCount >= 3) break;
      matchupCount++;
      const eastId = match.eastRikishiId;
      const westId = match.westRikishiId;
      if (!eastId || !westId) continue;

      const east = world.rikishi.get(eastId);
      const west = world.rikishi.get(westId);
      if (!east || !west) continue;

      matchupItems.push({
        id: `matchup::${east.id}::${west.id}::d${day}`,
        kind: "generic",
        title: `${east.shikona ?? east.name} vs ${west.shikona ?? west.name}`,
        detail: generateH2HCommentary(east, west),
        rikishiId: east.id,
      });
    }
    if (matchupItems.length) {
      const sectionRng = new SeededRNG((world.seed || "section") + "_matchups");
      return {
        items: matchupItems,
        section: {
          id: "matchups",
          title: BardEngine.resolve(sectionRng, "ui.digest.sections.matchups").text,
          items: matchupItems,
        },
      };
    }
  }
  return { items: matchupItems };
}

/**
 * Build training report section from TRAINING_STAT_DELTA events.
 * Filters to current week and player's heya only.
 */
// @keep-export buildTrainingReportSection — live via same-file/dispatch call or public API contract
export function buildTrainingReportSection(world: WorldState): DigestSection | null {
  if (!world.playerHeyaId) return null;
  const thisWeek = world.week ?? 0;
  const thisYear = world.year ?? 0;
  // Structured telemetry channel — replaces the TRAINING_STAT_DELTA event
  // stream (removed: pure telemetry, ~30% of total event volume). Records
  // are player-heya-only already, but the heya filter is kept as a guard
  // for worlds where the player changed stable mid-week.
  const items: DigestItem[] = (world.training?.weeklyStatDeltas ?? [])
    .filter((d) => d.week === thisWeek && d.year === thisYear && d.heyaId === world.playerHeyaId)
    .slice(0, 40)
    .map((d) => ({
      id: `tsd-${d.rikishiId}-${d.year}-w${d.week}`,
      kind: "training" as const,
      title: d.shikona || "Unknown",
      detail: Object.entries(d.deltas)
        .map(([k, v]) => `${k} ${v >= 0 ? "+" : ""}${v}`)
        .join(", "),
      rikishiId: d.rikishiId,
      heyaId: d.heyaId,
    }));
  if (!items.length) return null;
  return {
    id: "training-report",
    title: "Training Report",
    items,
  };
}

/**
 * Build advisor recommendations section for digest.
 * Skipped during autonomous fast-forward to avoid overhead.
 */
// @keep-export buildAdvisorSection — live via same-file/dispatch call or public API contract
export function buildAdvisorSection(world: WorldState): DigestSection | null {
  if (world.runtime.autonomousSim) return null;
  const recs = generateRecommendations(world);
  if (!recs.length) return null;
  const items: DigestItem[] = recs.map((r) => ({
    id: r.id,
    kind: "advisor",
    title: r.title,
    detail: r.detail,
    rikishiId: r.relatedEntityId,
    heyaId: world.playerHeyaId,
  }));
  return { id: "advisor", title: "Advisor Report", items };
}

/**
 * Build weekly digest.
 */
export function buildWeeklyDigest(world: WorldState | null): UIDigest | null {
  if (!world) return null;

  const sections: DigestSection[] = [];
  const injurySection = buildInjurySection(world);
  if (injurySection) sections.push(injurySection);

  const matchupResult = buildMatchupItems(world);
  if (matchupResult.section) sections.push(matchupResult.section);

  const eventSections = buildEventSections(world);
  sections.push(...eventSections);

  // Advisor recommendations section
  const advisorSection = buildAdvisorSection(world);
  if (advisorSection) sections.push(advisorSection);

  // Training Report section (from TRAINING_STAT_DELTA events)
  const trainingReportSection = buildTrainingReportSection(world);
  if (trainingReportSection) sections.push(trainingReportSection);

  // Rivalry Highlights for pre-basho phase (C4)
  if (world.cyclePhase === "pre_basho") {
    const rivalriesState = world.narrative.rivalriesState;
    if (rivalriesState?.pairs) {
      const hotPairs = Object.values(rivalriesState.pairs)
        .filter((p: RivalryPairState) => p.heat >= 40)
        .sort((a: RivalryPairState, b: RivalryPairState) => b.heat - a.heat)
        .slice(0, 3);

      if (hotPairs.length > 0) {
        const rivalryItems: DigestItem[] = hotPairs.map((pair: RivalryPairState) => {
          const rA = world.rikishi.get(pair.aId);
          const rB = world.rikishi.get(pair.bId);
          return {
            id: `rivalry::${pair.key}`,
            kind: "narrative",
            title: `${rA?.shikona} vs ${rB?.shikona}`,
            detail: `${RIVALRY_TONE_LABELS[pair.tone] ?? pair.tone} rivalry building up for the tournament. Heat: ${Math.round(pair.heat)}`,
            rikishiId: pair.aId,
          };
        });
        sections.push({ id: "rivalries", title: "Rivalry Highlights", items: rivalryItems });
      }
    }
  }

  const eventBuckets = selectRecentEvents(world);
  const headline = buildHeadline(
    world,
    matchupResult.items.length,
    injurySection?.items.length ?? 0
  );

  return {
    time: { label: labelForWorld(world) },
    headline,
    counts: {
      trainingEvents: eventBuckets.training.length,
      injuries: injurySection?.items.length ?? 0,
      recoveries: eventBuckets.recoveries.length,
      economy: eventBuckets.economy.length,
      scouting: eventBuckets.scouting.length,
    },
    sections,
  };
}
