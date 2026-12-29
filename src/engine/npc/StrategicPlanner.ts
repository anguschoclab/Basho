/**
 * StrategicPlanner.ts
 * ===================
 * Selects a multi-week strategic plan for an NPC heya based on its current
 * perception, league standing, and oyakata archetype. The selection is
 * deterministic and produces a typed `AIPlan` consumed by the
 * `TacticalCoordinator` and stored in oyakata memory.
 */

import type { AIContext, AIPlan, AIGoal, AIConstraint } from "@/engine/npc/types";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import type { LeaguePerception } from "@/engine/npc/types";
import { getHeya } from "@/engine/core/queries";
import { computePlanBaseline, computeStallPenalty, computeContextualFailurePenalty, planContextTags } from "@/engine/npc/planOutcomes";
import { factionPlanBonus } from "@/engine/npc/factions";
import { LEGACY_PLAN_BONUS, GRUDGE_PLAN_BONUS } from "@/constants/engine/succession";
import { npcDiag } from "@/engine/npc/decisionDiagnostics";

interface PlanTemplate {
  planId: string;
  estimatedWeeks: number;
  goals: AIGoal[];
  constraints: AIConstraint[];
  /** Constraints resolved against the concrete heya at plan creation. */
  dynamicConstraints?: (ctx: AIContext) => AIConstraint[];
  score: (ctx: AIContext, perception: PerceptionSnapshot, league: LeaguePerception) => number;
  reason: string;
}

/**
 * Per-pass inverted index over the league-wide leader/cluster lists. The
 * league perception object is rebuilt each planning pass, so keying the
 * WeakMap on it gives a maintained index with no staleness risk — each
 * heya scan drops from O(leaders × roster) to O(roster) after a single
 * O(leaders + clusters) build.
 */
const leagueIndex = new WeakMap<
  LeaguePerception,
  { leaderRikishiIds: Set<string>; clusterRikishiIds: Set<string> }
>();

function invertedIndex(league: LeaguePerception) {
  let idx = leagueIndex.get(league);
  if (!idx) {
    idx = {
      leaderRikishiIds: new Set(league.yushoRace.leaders.map((l) => l.rikishiId)),
      clusterRikishiIds: new Set(league.rivalryClusters.map((c) => c.keyRikishiId)),
    };
    leagueIndex.set(league, idx);
  }
  return idx;
}

function hasYushoLeaderInHeya(ctx: AIContext, league: LeaguePerception): boolean {
  const heya = getHeya(ctx.world, ctx.heyaId);
  if (!heya) return false;
  const leaderIds = invertedIndex(league).leaderRikishiIds;
  return (heya.rikishiIds ?? []).some((id) => leaderIds.has(id));
}

function involvedInRivalryCluster(ctx: AIContext, league: LeaguePerception): boolean {
  const heya = getHeya(ctx.world, ctx.heyaId);
  if (!heya) return false;
  const clusterIds = invertedIndex(league).clusterRikishiIds;
  return (heya.rikishiIds ?? []).some((id) => clusterIds.has(id));
}

function hasStrongRoster(perception: PerceptionSnapshot): boolean {
  return perception.rosterStrengthBand === "dominant" || perception.rosterStrengthBand === "strong";
}

function hasWeakRoster(perception: PerceptionSnapshot): boolean {
  return perception.rosterStrengthBand === "developing" || perception.rosterStrengthBand === "weak";
}

/** Heya rikishi ids currently kadoban (ozeki at demotion risk). */
function kadobanRikishiIds(ctx: AIContext): string[] {
  const heya = getHeya(ctx.world, ctx.heyaId);
  if (!heya) return [];
  const out: string[] = [];
  for (const id of heya.rikishiIds ?? []) {
    const r = ctx.world.rikishi.get(id);
    if (r?.rank === "ozeki" && ctx.world.competition.ozekiKadoban?.[id]?.isKadoban) out.push(id);
  }
  return out;
}

/** Heya rikishi ids that won the most recent basho. */
function reigningChampionIds(ctx: AIContext): string[] {
  const heya = getHeya(ctx.world, ctx.heyaId);
  const last = ctx.world.history.ledger[ctx.world.history.ledger.length - 1];
  if (!heya || !last?.yusho) return [];
  const ids = heya.rikishiIds ?? [];
  return ids.includes(last.yusho) ? [last.yusho] : [];
}

const PLAN_CATALOG: PlanTemplate[] = [
  {
    planId: "yokozuna_push",
    estimatedWeeks: 8,
    goals: [
      { domain: "rank", target: "win_yusho", priority: 10 },
      { domain: "reputation", target: "secure_ichimon_leadership", priority: 7 },
    ],
    constraints: [
      { domain: "finance", type: "min_reserve", value: 6 },
      { domain: "training", type: "max_intensity", value: "intensive" },
    ],
    score: (ctx, perception, league) => {
      let s = 0;
      if (hasStrongRoster(perception)) s += 25;
      if (hasYushoLeaderInHeya(ctx, league)) s += 30;
      if (league.yushoRace.leaders.length > 0 && !league.yushoRace.isClinched) s += 15;
      if (perception.runwayBand === "comfortable" || perception.runwayBand === "secure") s += 10;
      if (ctx.oyakata && ctx.oyakata.traits.starBias >= 0.7) s += 15;
      if (ctx.oyakata && ctx.oyakata.traits.riskTolerance >= 0.6) s += 10;
      if (ctx.oyakata?.archetype === "tyrant") s += 10;
      if (ctx.oyakata?.archetype === "scientist") s += 5;
      return s;
    },
    reason: "The stable has the depth and ambition to chase the yusho.",
  },
  {
    planId: "rebuilding",
    estimatedWeeks: 24,
    goals: [
      { domain: "rank", target: "develop_sekitori", priority: 9 },
      { domain: "recruitment", target: "sign_youth_talent", priority: 8 },
    ],
    constraints: [
      { domain: "training", type: "max_intensity", value: "balanced" },
      { domain: "rivalry", type: "avoid_rival", value: true },
    ],
    score: (ctx, perception) => {
      let s = 0;
      if (hasWeakRoster(perception)) s += 35;
      if (perception.rosterSize < 12) s += 15;
      if (ctx.oyakata && ctx.oyakata.traits.patience >= 0.6) s += 10;
      if (ctx.oyakata?.archetype === "nurturer") s += 15;
      if (perception.runwayBand === "critical" || perception.runwayBand === "desperate") s += 10;
      return s;
    },
    reason: "The stable needs to develop young talent rather than chase short-term glory.",
  },
  {
    planId: "financial_consolidation",
    estimatedWeeks: 12,
    goals: [
      { domain: "finance", target: "reach_12_month_runway", priority: 10 },
      { domain: "reputation", target: "reduce_scandal", priority: 6 },
    ],
    constraints: [
      { domain: "finance", type: "min_reserve", value: 12 },
      { domain: "training", type: "max_intensity", value: "balanced" },
      { domain: "rivalry", type: "avoid_rival", value: true },
    ],
    score: (ctx, perception) => {
      let s = 0;
      if (perception.runwayBand === "desperate") s += 60;
      else if (perception.runwayBand === "critical") s += 40;
      else if (perception.runwayBand === "tight") s += 15;
      if (
        perception.governancePressureBand === "moderate" ||
        perception.governancePressureBand === "severe"
      )
        s += 10;
      if (ctx.oyakata?.archetype === "traditionalist") s += 10;
      return s;
    },
    reason: "The stable must stabilize finances before pursuing long-term goals.",
  },
  {
    planId: "rivalry_suppression",
    estimatedWeeks: 10,
    goals: [
      { domain: "rivalry", target: "defeat_key_rival", priority: 10 },
      { domain: "reputation", target: "intimidate_ichimon", priority: 6 },
    ],
    constraints: [
      { domain: "training", type: "max_intensity", value: "intensive" },
      { domain: "rivalry", type: "avoid_rival", value: false },
    ],
    dynamicConstraints: (ctx) => {
      // Focus the plan on the heya's hottest inter-heya rivalry.
      const pairs = ctx.world.narrative.rivalriesState?.heyaRivalryPairs ?? {};
      // Single pass manual loop replaces .filter().sort()[0] for performance
      let top: { heyaAId: string; heyaBId: string; heat: number } | undefined;
      let maxHeat = -1;
      for (const p of Object.values(pairs)) {
        if (p.heyaAId === ctx.heyaId || p.heyaBId === ctx.heyaId) {
          if (p.heat > maxHeat) {
            maxHeat = p.heat;
            top = p;
          }
        }
      }
      const rival = top ? (top.heyaAId === ctx.heyaId ? top.heyaBId : top.heyaAId) : undefined;
      return rival ? [{ domain: "rivalry", type: "focus_rival", value: rival }] : [];
    },
    score: (ctx, perception, league) => {
      let s = 0;
      if (involvedInRivalryCluster(ctx, league)) s += 40;
      if (
        perception.rivalryPressureBand === "heated" ||
        perception.rivalryPressureBand === "fierce"
      )
        s += 25;
      if (ctx.oyakata && ctx.oyakata.traits.starBias >= 0.7) s += 10;
      if (ctx.oyakata?.archetype === "tyrant") s += 15;
      if (ctx.oyakata?.archetype === "gambler") s += 10;
      return s;
    },
    reason: "A key rivalry demands focus and aggression.",
  },
  {
    planId: "recruitment_blitz",
    estimatedWeeks: 8,
    goals: [
      { domain: "recruitment", target: "sign_top_talent", priority: 10 },
      { domain: "rank", target: "fill_roster_holes", priority: 7 },
    ],
    constraints: [
      { domain: "finance", type: "min_reserve", value: 3 },
      { domain: "rivalry", type: "avoid_rival", value: true },
    ],
    score: (ctx, perception, league) => {
      let s = 0;
      if (league.topRecruitAvailable) s += 25;
      if (perception.rosterSize < 12) s += 20;
      if (hasWeakRoster(perception)) s += 15;
      if (perception.runwayBand === "comfortable" || perception.runwayBand === "secure") s += 10;
      if (ctx.oyakata && ctx.oyakata.traits.starBias >= 0.6) s += 10;
      return s;
    },
    reason: "Market conditions favor aggressive recruitment.",
  },
  {
    planId: "kadoban_survival",
    estimatedWeeks: 8,
    goals: [
      { domain: "rank", target: "clear_kadoban", priority: 10 },
      { domain: "training", target: "protect_injured_stars", priority: 8 },
    ],
    constraints: [{ domain: "training", type: "max_intensity", value: "intensive" }],
    dynamicConstraints: (ctx) => {
      const ids = kadobanRikishiIds(ctx);
      return ids.length > 0 ? [{ domain: "training", type: "protect_rikishi", value: ids }] : [];
    },
    score: (ctx, _perception) => {
      const kadoban = kadobanRikishiIds(ctx).length;
      let s = 0;
      if (kadoban > 0) s += 70;
      if (ctx.oyakata && ctx.oyakata.traits.welfareSensitivity >= 0.6) s += 5;
      return s;
    },
    reason: "An Ozeki is kadoban — survival takes precedence over everything.",
  },
  {
    planId: "yusho_defense",
    estimatedWeeks: 8,
    goals: [
      { domain: "rank", target: "defend_title", priority: 10 },
      { domain: "reputation", target: "assert_dominance", priority: 6 },
    ],
    constraints: [{ domain: "training", type: "max_intensity", value: "intensive" }],
    dynamicConstraints: (ctx) => {
      const ids = reigningChampionIds(ctx);
      return ids.length > 0 ? [{ domain: "training", type: "protect_rikishi", value: ids }] : [];
    },
    score: (ctx, perception) => {
      let s = 0;
      if (reigningChampionIds(ctx).length > 0) s += 45;
      if (hasStrongRoster(perception)) s += 10;
      if (ctx.oyakata && ctx.oyakata.traits.starBias >= 0.6) s += 10;
      return s;
    },
    reason: "The stable holds the crown — the campaign is to defend it.",
  },
  {
    planId: "faction_ascension",
    estimatedWeeks: 16,
    goals: [
      { domain: "reputation", target: "lead_ichimon", priority: 9 },
      { domain: "finance", target: "fund_political_maneuvers", priority: 5 },
    ],
    constraints: [{ domain: "reputation", type: "use_favors", value: true }],
    score: (ctx, perception, league) => {
      const heya = getHeya(ctx.world, ctx.heyaId);
      if (!heya?.ichimon) return 0;
      const leader = league.ichimonLeaders?.[heya.ichimon];
      if (!leader || leader.heyaId === ctx.heyaId) return 0;
      const capital = heya.politicalCapital ?? 0;
      let s = 0;
      if (capital >= 40) s += 35;
      else if (capital >= 20) s += 15;
      if (leader.capitalBand === "modest") s += 10; // weak leader — contestable
      if (ctx.oyakata && ctx.oyakata.traits.starBias >= 0.7) s += 15;
      if (ctx.oyakata?.archetype === "strategist") s += 10;
      if (perception.runwayBand === "desperate" || perception.runwayBand === "critical") s -= 20;
      return s;
    },
    reason: "Faction leadership is within reach — spend influence to ascend.",
  },
  {
    planId: "talent_pipeline",
    estimatedWeeks: 24,
    goals: [
      { domain: "recruitment", target: "build_academy", priority: 9 },
      { domain: "rank", target: "develop_homegrown_sekitori", priority: 8 },
    ],
    constraints: [
      { domain: "recruitment", type: "invest_academy", value: true },
      { domain: "finance", type: "min_reserve", value: 6 },
    ],
    score: (ctx, perception, league) => {
      // A pipeline only makes sense when there is a real development need.
      if (!hasWeakRoster(perception) && perception.rosterSize >= 12) return 0;
      let s = 0;
      if (hasWeakRoster(perception)) s += 25;
      if (perception.rosterSize < 10) s += 10;
      if (league.topRecruitAvailable) s += 15;
      const heya = getHeya(ctx.world, ctx.heyaId);
      if (!heya?.youthAcademy) s += 10;
      if (perception.runwayBand === "comfortable" || perception.runwayBand === "secure") s += 10;
      if (ctx.oyakata?.archetype === "nurturer") s += 10;
      if (ctx.oyakata && ctx.oyakata.traits.patience >= 0.6) s += 10;
      return s;
    },
    reason: "Long-term strength comes from a homegrown talent pipeline.",
  },
  {
    planId: "status_quo",
    estimatedWeeks: 4,
    goals: [{ domain: "rank", target: "maintain_position", priority: 5 }],
    constraints: [],
    score: () => 5,
    reason: "No pressing strategic shift required.",
  },
];

/** Adjust a template score based on memory of past plan outcomes. */
function scoreWithMemory(template: PlanTemplate, ctx: AIContext, baseScore: number): number {
  // L6 — context-specific failure memory replaces the flat failures×8: a
  // past failure weighs in proportion to the overlap between the context it
  // failed in and the current one. A consolidation failure during scandal
  // does not poison post-scandal scoring identically.
  const heya = ctx.world.heyas.get(ctx.heyaId);
  const currentTags = planContextTags({
    runwayBand: heya?.runwayBand ?? "tight",
    scandalActive: (heya?.scandalScore ?? 0) > 0,
    governanceStatus: heya?.governanceStatus ?? "good_standing",
  });
  const failurePenalty = ctx.memory
    ? computeContextualFailurePenalty(template.planId, ctx.memory, currentTags)
    : 0;
  const stall = ctx.memory ? computeStallPenalty(template.planId, ctx.memory) : 0;
  if (stall > 0) npcDiag("stall_penalty"); // probe telemetry — non-behavioral
  return baseScore - failurePenalty - stall;
}

/**
 * WS5 — bounded situational bonuses: the predecessor's legacy plan bias, the
 * ichimon posture alignment, and grudge-driven appetite for rivalry plans.
 * All bonuses require baseScore > 0 — they tilt a borderline choice, they
 * never rescue a plan that scored nothing.
 */
function scoreWithSituation(template: PlanTemplate, ctx: AIContext, baseScore: number): number {
  if (baseScore <= 0) return baseScore;
  let s = baseScore;

  const heya = ctx.world.heyas.get(ctx.heyaId);
  const legacy = heya?.legacyModifier;
  if (legacy && legacy.bashoRemaining > 0 && legacy.planFamilyBias === template.planId) {
    s += LEGACY_PLAN_BONUS;
  }

  s += factionPlanBonus(ctx.world, ctx.heyaId, template.planId, baseScore);

  // A grudge-holding oyakata leans toward suppressing rivals.
  const oya = ctx.oyakata?.id ? ctx.world.oyakata.get(ctx.oyakata.id) : undefined;
  const grudgeCount = oya?.grudges?.length ?? ctx.oyakata?.grudges?.length ?? 0;
  if (grudgeCount > 0 && template.planId === "rivalry_suppression") {
    s += GRUDGE_PLAN_BONUS;
  }
  return s;
}

/**
 * Score every catalog template through the full composition (memory +
 * situation) — exposes the exact inputs the C7 status_quo displacement rule
 * needs: the best non-status-quo challenger score and the incumbent's
 * re-evaluated score this review.
 */
export function scorePlanTemplates(ctx: AIContext): {
  bestNonStatusQuoScore: number;
  statusQuoScore: number;
} {
  const perception = ctx.perception;
  const league = ctx.leaguePerception;
  if (!perception || !league) return { bestNonStatusQuoScore: 0, statusQuoScore: 0 };
  let bestNonStatusQuoScore = 0;
  let statusQuoScore = 0;
  for (const template of PLAN_CATALOG) {
    const raw = template.score(ctx, perception, league);
    const score = scoreWithSituation(template, ctx, scoreWithMemory(template, ctx, raw));
    if (template.planId === "status_quo") {
      statusQuoScore = score;
    } else if (score > bestNonStatusQuoScore) {
      bestNonStatusQuoScore = score;
    }
  }
  return { bestNonStatusQuoScore, statusQuoScore };
}

/** Create a strategic plan from the current AI context. */
export function createPlan(ctx: AIContext): AIPlan | undefined {
  const perception = ctx.perception;
  const league = ctx.leaguePerception;
  if (!perception || !league) return undefined;

  const archetype = ctx.oyakata?.archetype ?? "traditionalist";
  const week = ctx.world.week;

  // The status_quo fallback is not a competitor — it is the resting state the
  // heya occupies when no campaign is compelling. Exclude it from the race.
  let best: { template: PlanTemplate; score: number } | undefined;
  for (const template of PLAN_CATALOG) {
    if (template.planId === "status_quo") continue;
    const raw = template.score(ctx, perception, league);
    const score = scoreWithSituation(template, ctx, scoreWithMemory(template, ctx, raw));
    if (!best || score > best.score) {
      best = { template, score };
    }
  }

  const statusQuo = PLAN_CATALOG[PLAN_CATALOG.length - 1];
  // C7 scale coherence: entering a new campaign from rest must meet the same
  // compellingness bar that displaces a resting state (rule 4 — challenger
  // score >= 25). The legacy bar of 10 let weakly-justified campaigns launch
  // that could never have interrupted a rest — an asymmetric hysteresis hole.
  const chosen = best && best.score >= 25 ? best.template : statusQuo;
  // Single pass manual loop replaces Math.max(...array.filter().map()) for performance
  let runnerUpScore = 0;
  for (const p of PLAN_CATALOG) {
    if (p.planId !== chosen.planId) {
      // Same adjustment pipeline as selection — the reasoning text otherwise
      // compares raw runner-up scores against the winner's adjusted score
      // and can read as a selection inversion in the feed.
      const s = scoreWithSituation(p, ctx, scoreWithMemory(p, ctx, p.score(ctx, perception, league)));
      if (s > runnerUpScore) {
        runnerUpScore = s;
      }
    }
  }

  const reasoning = [
    `Selected ${chosen.planId} (score ${best?.score ?? 0}, runner-up ${runnerUpScore}).`,
    chosen.reason,
  ];

  return {
    heyaId: ctx.heyaId,
    archetype,
    planId: chosen.planId,
    goals: chosen.goals,
    constraints: [...chosen.constraints, ...(chosen.dynamicConstraints?.(ctx) ?? [])],
    estimatedWeeks: chosen.estimatedWeeks,
    startedWeek: week,
    reasoning,
    baseline: computePlanBaseline(ctx.world, ctx.heyaId),
  };
}

