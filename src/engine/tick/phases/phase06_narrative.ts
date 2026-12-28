/**
 * phase06_narrative.ts
 * ====================
 * Pipeline Phase 6 — Delta Analysis → Inbox / News Events
 *
 * Reads `transientContext.deltas` (written by phases 1–4) and generates
 * engine events that the UI surfaces as Inbox items and news tickers.
 *
 * Decision tree:
 *   - deltas.injuriesSustained has entries → generate injury headline(s)
 *   - deltas.expenses > deltas.revenue AND heya.funds < 0 → financial crisis event
 *   - deltas.statChanges has notable gains (Δ ≥ 1.0) → training milestone event
 *
 * This phase is the ONLY place these events are generated; it never re-reads
 * pre-phase world state or performs its own calculations.
 */

import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { fireDueDanpatsu } from "@/engine/lifecycle/danpatsu";
import { emitYokozunaBeltCoverage } from "@/engine/media/yokozunaBelt";
import { emitSeasonTurnPresser } from "@/engine/media/seasonTurnPresser";
import { emitInterimTexture, emitTrophyPresentation, emitRevengeKeiko } from "@/engine/media/interimTexture";
import type { StateImpact } from "@/engine/core/StateImpact";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { CrisisService } from "@/engine/narrative/CrisisService";
import {
  getHeya,
  getRikishi,
  getRikishiAnywhere,
  getHeyaRoster,
  getOyakataForHeya,
} from "@/engine/core/queries";
import { spawnNarrativeAgent } from "@/engine/npc/agents/NarrativeAgent";
import { scanRecentEvents } from "@/engine/events/events";
import { narrativeEventMap } from "@/engine/bard/narrativeEventMap";
import { BardEngine } from "@/engine/bard/BardEngine";
import { rngForWorld } from "@/engine/core/rng";
import { tickWeekEventChains } from "@/engine/events/chains/chainService";
import type { NarrativeContext } from "@/engine/types/events";

// ── Phase ─────────────────────────────────────────────────────────────────────

/** Maps agent event types to the achievement whose subject rikishi they celebrate. */
const SUBJECT_BY_EVENT_TYPE: Record<string, string> = {
  championship_celebration: "yusho",
  underdog_victory: "kinboshi",
  retirement_ceremony: "retirement",
  yokozuna_promotion: "yokozuna_promotion",
};

export function phase06_narrative(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase06_narrative");
  // W AB9 — scheduled danpatsu ceremonies fire on the weekly cadence,
  // independent of whether this week produced transient deltas. Runs
  // before the deltas early-return by design. When no ceremony is due —
  // the overwhelmingly common case — the phase attribution is preserved
  // rather than degenerating to "merged".
  const danpatsuImpact = fireDueDanpatsu(world);
  // W AB12 — yokozuna belt coverage fires on the single weekly tick inside
  // every pre_basho window (the phase spans exactly 7 days, so the
  // continuous weekly cadence lands exactly once — no dedupe state).
  const beltBuilder = createImpactBuilder("yokozunaBelt");
  emitYokozunaBeltCoverage(world, beltBuilder);
  const beltImpact = beltBuilder.build();
  // W AB14 — the season-turn committee presser fires in the same
  // exactly-one-tick windows (post_basho and pre_basho each span 7 days).
  const presserBuilder = createImpactBuilder("seasonTurnPresser");
  emitSeasonTurnPresser(world, presserBuilder);
  const presserImpact = presserBuilder.build();
  // DF6-8 — post-basho reflection texture (sophomore adjustment,
  // press-corps awards, sansho-sweep board) in the same single-tick window.
  const textureBuilder = createImpactBuilder("interimTexture");
  emitInterimTexture(world, textureBuilder);
  // DF10 — trophy presentation (post_basho, Tokyo yusho only).
  emitTrophyPresentation(world, textureBuilder);
  // DF13 — revenge-visit keiko texture (interim, reads this week's reports).
  emitRevengeKeiko(world, textureBuilder);
  const textureImpact = textureBuilder.build();
  const mediaImpacts = [danpatsuImpact, beltImpact, presserImpact, textureImpact].filter(
    (imp) => (imp.events?.length ?? 0) > 0 || imp.narrativeUpdates !== undefined
  );
  const compose = (base: StateImpact): StateImpact =>
    mediaImpacts.length > 0 ? mergeImpacts([base, ...mediaImpacts]) : base;
  const deltas = world.transientContext?.deltas;
  if (!deltas) {
    return compose(builder.build());
  }

  // ── Injury headlines ──────────────────────────────────────────────────────
  for (const rId of deltas.injuriesSustained) {
    const r = getRikishi(world, rId);
    if (!r) continue;
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "injury",
      {
        rikishiId: rId,
        heyaId: r.heyaId,
        shikona: r.shikona,
        status: "injury",
        severity: r.injuryStatus?.severity,
        score: r.injuryWeeksRemaining,
      },
      { rikishiId: rId, heyaId: r.heyaId }
    );
  }

  // ── Financial crisis ──────────────────────────────────────────────────────
  if (deltas.expenses > deltas.revenue) {
    const playerHeyaId = world.playerHeyaId;
    const heya = playerHeyaId ? getHeya(world, playerHeyaId) : undefined;
    if (heya && heya.funds < 0) {
      builder.logEvent(
        "FINANCIAL_ALERT",
        "economy",
        {
          incident: "insolvency",
          money: heya.funds,
          heyaname: heya.name ?? heya.id,
        },
        { heyaId: playerHeyaId }
      );
    }
  }

  // ── Notable training milestones ───────────────────────────────────────────
  for (const rId in deltas.statChanges) {
    if (!Object.prototype.hasOwnProperty.call(deltas.statChanges, rId)) continue;
    const changes = deltas.statChanges[rId];
    const bigGains = changes.filter((c) => c.amount >= 1.0);
    if (bigGains.length === 0) continue;
    const r = getRikishi(world, rId);
    if (!r) continue;
    for (const change of bigGains) {
      builder.logEvent(
        "TRAINING_UPDATE",
        "training",
        {
          rikishiId: rId,
          heyaId: r.heyaId,
          shikona: r.shikona,
          incident: "milestone",
          status: change.stat,
          score: change.amount,
        },
        { rikishiId: rId, heyaId: r.heyaId }
      );
    }
  }

  // ── Phase 4: Narrative Crises ─────────────────────────────────────────────
  const crisisImpact = CrisisService.checkForWeeklyCrisis(world);
  builder.merge(crisisImpact);

  // ── Event chains (P1): weekly roll + due-stage pendingDecisions ──────────
  builder.merge(tickWeekEventChains(world));

  // ── Narrative Agent (player heya only) ──────────────────────────────────────
  emitNarrativeAgentEvent(world, builder);

  return compose(builder.build());
}

/**
 * Player-heya narrative-agent press events — extracted from the phase body
 * to keep it under the function-length budget. The original early-return on
 * an unresolvable subject was the phase's final section, so a plain skip
 * here is behaviorally identical.
 */
function emitNarrativeAgentEvent(world: WorldState, builder: ImpactBuilder): void {
  if (!world.playerHeyaId || !world.oyakata) return;
  const oyakata = getOyakataForHeya(world, world.playerHeyaId);
  if (!oyakata) return;
  const topRikishi = getHeyaRoster(world, world.playerHeyaId)
    .filter((r) => isSekitoriDivision(r.division))
    .slice(0, 3);
  const { list: recentAchievements, subjects } = deriveRecentAchievements(world);
  const narrativeResult = spawnNarrativeAgent({
    oyakata,
    topRikishi,
    recentAchievements,
    currentBashoPhase: world.cyclePhase,
  });
  if (!narrativeResult.shouldTriggerEvent || !narrativeResult.eventType) return;
  const mapEntry = narrativeEventMap[narrativeResult.eventType];
  if (!mapEntry) return;
  // Prefer the agent's roster pick; otherwise recover the real subject
  // from the achievement's source data (yusho winner, kinboshi bout,
  // retirement/deliberation event). Every mapped template requires
  // %SHIKONA% (+ %HEYA%) — without a subject the event would render
  // [MISSING: SHIKONA], so skip rather than emit a broken headline.
  const subjectId =
    narrativeResult.rikishiId ?? subjects[SUBJECT_BY_EVENT_TYPE[narrativeResult.eventType]];
  const subject = subjectId ? getRikishiAnywhere(world, subjectId) : undefined;
  const heya = getHeya(world, world.playerHeyaId);
  if (!subject || !heya) return;
  const ctx: NarrativeContext = {
    shikona: subject.shikona,
    rikishiId: subject.id,
    heya: heya.name,
    heyaId: world.playerHeyaId,
    SHIKONA: subject.shikona,
    HEYA: heya.name,
  };
  const rng = rngForWorld(
    world,
    "narrative",
    `event-${narrativeResult.eventType}-${world.week}`
  );
  const titleRes = BardEngine.resolve(rng, mapEntry.titlePath, ctx);
  const summaryRes = BardEngine.resolve(rng, mapEntry.summaryPath, ctx);
  builder.logEvent(
    mapEntry.eventType,
    "narrative",
    { ...ctx, title: titleRes.text, summary: summaryRes.text },
    {
      rikishiId: narrativeResult.rikishiId,
      heyaId: world.playerHeyaId,
      importance: mapEntry.importance,
    }
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function deriveRecentAchievements(world: WorldState): {
  list: string[];
  subjects: Record<string, string>;
} {
  const list: string[] = [];
  const subjects: Record<string, string> = {};
  const lastBasho = world.history.ledger[world.history.ledger.length - 1];
  if (lastBasho && world.playerHeyaId) {
    const roster = getHeyaRoster(world, world.playerHeyaId);
    const rosterIds = new Set(roster.map((r) => r.id));
    if (lastBasho.yusho && rosterIds.has(lastBasho.yusho)) {
      list.push("yusho");
      subjects.yusho = lastBasho.yusho;
    }
    // kinboshi = a maegashira defeating a yokozuna — surfaced via keyBouts
    // labeled "kinboshi", NOT the shukunsho (fighting-spirit prize).
    const kinboshiWinner = lastBasho.keyBouts
      ?.filter((k) => k.label === "kinboshi")
      .find((k) => rosterIds.has(k.bout.winnerRikishiId));
    if (kinboshiWinner) {
      list.push("kinboshi");
      subjects.kinboshi = kinboshiWinner.bout.winnerRikishiId;
    }
  }
  const recentEvents = (world.narrative.events?.log ?? []).slice(-20);
  const retirementEvent = scanRecentEvents(recentEvents, {
    types: ["RETIREMENT_ANNOUNCED"],
    limit: 1,
  })[0];
  if (retirementEvent) {
    list.push("retirement");
    const rid =
      (retirementEvent.data?.rikishiId) ??
      (retirementEvent.rikishiId);
    if (rid) subjects.retirement = rid;
  }
  const deliberationEvent = scanRecentEvents(recentEvents, {
    types: ["PROMOTION_DELIBERATION"],
    limit: 1,
  })[0];
  if (deliberationEvent) {
    list.push("yokozuna_promotion");
    const rid =
      (deliberationEvent.data?.rikishiId) ??
      (deliberationEvent.rikishiId);
    if (rid) subjects.yokozuna_promotion = rid;
  }
  return { list, subjects };
}
