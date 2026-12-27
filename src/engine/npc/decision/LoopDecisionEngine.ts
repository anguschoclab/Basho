/**
 * LoopDecisionEngine.ts
 * Generates pending decisions based on world state, blocking progression until resolved.
 */

import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { issueBailoutLoanIfNeeded } from "@/engine/economy/loans";
import type {
  TrainingIntensity,
} from "@/engine/types/training";
import type { DietRegimen } from "@/engine/types/economy";
import { getPlayerHeya } from "@/engine/core/queries";
import { generateKyujoNarrative } from "@/engine/bout/boutNarrative";
import { applyRequestOutcome } from "@/engine/npc/agency/requests";
import type { RikishiRequestType } from "@/engine/npc/agency/types";
import { resolveChainStage } from "@/engine/events/chains/chainService";
import { resolveKoenkaiDemand } from "@/engine/economy/koenkaiDemands";
import { enqueueDecisions } from "@/engine/npc/decision/decisionQueue";
import { applyMomentumDelta } from "@/engine/utils/momentum";
import { PRE_BASHO_REST_MOMENTUM_DELTA, PRE_BASHO_PUSH_MOMENTUM_DELTA } from "@/constants/engine/loopDecisions";

export interface LoopDecision {
  id: string;
  type: string;
  description: string;
  deadlineWeek: number;
  options: Array<{ id: string; label: string; impact: string }>;
  required: boolean;
}

// Deterministic ID: a decision of a given type/seed within a (year, week) is unique.
function makeId(prefix: string, seed: string, world: WorldState): string {
  return `${prefix}-${seed}-y${world.year ?? 0}-w${world.week ?? 0}`;
}

/**
 * Resolved ids only need to outlive their own re-fire window — one week
 * for `…-w{N}` ids, one basho day for `kyujo_*` ids. 64 covers months of
 * decisions; the FIFO drops nothing a future tick could still re-issue.
 */
const RESOLVED_DECISION_ID_CAP = 64;

/** Pure: which decisions are due this tick for the player heya (no world mutation). */
export function detectDueDecisions(world: WorldState): LoopDecision[] {
  const out: LoopDecision[] = [];
  const currentWeek = world.week ?? 1;
  const playerHeyaId = world.playerHeyaId;
  const playerHeya = getPlayerHeya(world);
  const existing = world.decisions.pendingDecisions ?? [];
  if (!playerHeya) return out;

  // Decision 1: Pre-basho readiness (BLOCKING)
  if (world.cyclePhase === "pre_basho") {
    let atRiskCount = 0;
    for (const id of playerHeya.rikishiIds ?? []) {
      const r = world.rikishi.get(id);
      if (r && ((r.fatigue ?? 0) > 60 || r.injured === true)) {
        atRiskCount++;
      }
    }
    if (atRiskCount > 0 && !existing.some((d) => d.type === "pre_basho_readiness")) {
      out.push({
        id: makeId("prebasho", world.seed, world),
        type: "pre_basho_readiness",
        description: `${atRiskCount} wrestler(s) enter the basho fatigued or injured. Rest them or push for rank?`,
        deadlineWeek: currentWeek + 1,
        required: true,
        options: [
          {
            id: "rest",
            label: "Rest At-Risk Wrestlers",
            impact: "Lower injury risk; some lost conditioning (-momentum).",
          },
          {
            id: "push",
            label: "Push For Rank",
            impact: "Keep conditioning; accept the injury risk.",
          },
        ],
      });
    }
  }

  // Decision 2: Insolvency response (BLOCKING)
  if (
    (playerHeya.runwayBand === "critical" || playerHeya.runwayBand === "desperate") &&
    !existing.some((d) => d.type === "insolvency_response")
  ) {
    out.push({
      id: makeId("insolvency", world.seed, world),
      type: "insolvency_response",
      description: `Stable finances are ${playerHeya.runwayBand}. Choose a response:`,
      deadlineWeek: currentWeek + 1,
      required: true,
      options: [
        { id: "loan", label: "Take Emergency Loan", impact: "Cash now; monthly debt repayments." },
        { id: "austerity", label: "Austerity Diet", impact: "Cut costs; raises welfare risk." },
      ],
    });
  }

  // Decision 3: Weekly training emphasis (QUEUE)
  if (
    world.cyclePhase === "interim" &&
    world.training?.heyaStates?.get(playerHeya.id) &&
    !existing.some((d) => d.type === "weekly_training_emphasis")
  ) {
    out.push({
      id: makeId("training", world.seed, world),
      type: "weekly_training_emphasis",
      description: "Set this week's training emphasis:",
      deadlineWeek: currentWeek + 1,
      required: false,
      options: [
        {
          id: "intensive",
          label: "Intensive",
          impact: "Faster gains; more fatigue and injury risk.",
        },
        { id: "conservative", label: "Conservative", impact: "Slower gains; safer." },
      ],
    });
  }

  // Decision 4: Welfare diet (QUEUE)
  if (
    (playerHeya.welfareState?.welfareRisk ?? 0) > 60 &&
    !existing.some((d) => d.type === "welfare_diet")
  ) {
    out.push({
      id: makeId("welfare", world.seed, world),
      type: "welfare_diet",
      description: `Welfare risk is high (${playerHeya.welfareState?.welfareRisk}). Adjust the diet?`,
      deadlineWeek: currentWeek + 1,
      required: false,
      options: [
        { id: "premium", label: "Premium Diet", impact: "Lowers welfare risk; higher cost." },
        { id: "maintenance", label: "Maintenance Diet", impact: "Cheaper; risk persists." },
      ],
    });
  }

  // Decision 5: Kyujo decision (BLOCKING) — injured player rikishi scheduled today
  pushKyujoDecisions(world, playerHeyaId, currentWeek, existing, out);

  // Decision 6: Rikishi requests (QUEUE) — WS4 agency; player-heya requests
  // surface as non-blocking decisions resolved via applyDecisionEffect.
  pushRikishiRequestDecisions(world, playerHeyaId, currentWeek, existing, out);

  // Decision 7: Degeiko invites (QUEUE) — an NPC stable asked to send
  // rikishi to the player's heya. The oyakata accepts or declines.
  pushDegeikoInvites(world, playerHeyaId, currentWeek, existing, out);

  // Ids are period-deterministic: an already-resolved id must not re-fire
  // within its own period. Triggers routinely outlive resolution —
  // insolvency austerity keeps runwayBand critical, kyujo "compete" leaves
  // the rikishi scheduled — and re-issuing re-sets pendingCrisis, which
  // soft-locks the advance loop (each blocked tick burns a calendar day
  // while bashoDay stays frozen; observed e2e: day 9 for 10+ days).
  const resolved = new Set(world.decisions.resolvedDecisionIds ?? []);
  return resolved.size === 0 ? out : out.filter((d) => !resolved.has(d.id));
}

function pushDegeikoInvites(
  world: WorldState,
  playerHeyaId: string | undefined,
  currentWeek: number,
  existing: LoopDecision[],
  out: LoopDecision[]
): void {
  if (!playerHeyaId) return;
  for (const inv of world.decisions.pendingDegeikoInvites ?? []) {
    const from = world.heyas.get(inv.fromHeyaId);
    const decisionId = `degeiko_${inv.id}`;
    if (existing.some((d) => d.id === decisionId)) continue;
    out.push({
      id: decisionId,
      type: "degeiko_invite",
      description: `${from?.name ?? inv.fromHeyaId} requests degeiko at your stable — ${inv.rikishiIds.length} rikishi will visit for keiko.`,
      deadlineWeek: currentWeek + 1,
      required: false,
      options: [
        {
          id: "accept",
          label: "Accept Visit",
          impact:
            "Their rikishi gain technique and experience; your roster gains practice partners.",
        },
        {
          id: "decline",
          label: "Decline",
          impact: "No session. The requesting stable is turned away.",
        },
      ],
    });
  }
}

function pushKyujoDecisions(
  world: WorldState,
  playerHeyaId: string | undefined,
  currentWeek: number,
  existing: LoopDecision[],
  out: LoopDecision[]
): void {
  if (world.cyclePhase === "active_basho" && world.competition.basho) {
    const bashoDay = world.competition.basho.day;
    const todayMatches = world.competition.basho.matches.filter(
      (m) => m.day === bashoDay && !m.result
    );
    for (const match of todayMatches) {
      const eastR = match.eastRikishiId ? world.rikishi.get(match.eastRikishiId) : undefined;
      const westR = match.westRikishiId ? world.rikishi.get(match.westRikishiId) : undefined;
      const playerSide = playerHeyaId
        ? eastR?.heyaId === playerHeyaId
          ? "east"
          : westR?.heyaId === playerHeyaId
            ? "west"
            : null
        : null;
      if (!playerSide) continue;

      const rikishiId = playerSide === "east" ? match.eastRikishiId : match.westRikishiId;
      const r = playerSide === "east" ? eastR : westR;
      if (!r || !r.injured || r.isKyujo) continue;

      const severity = r.injuryStatus?.severity ?? "minor";
      if (severity === "minor") continue;

      const decisionId = `kyujo_${rikishiId}_${bashoDay}`;
      if (existing.some((d) => d.id === decisionId)) continue;

      const injuryRiskPct = severity === "serious" ? 40 : 20;
      out.push({
        id: decisionId,
        type: "kyujo_decision",
        description: `${r.shikona} is injured (${severity}). Competing today carries a ~${injuryRiskPct}% injury risk. Withdraw or compete?`,
        deadlineWeek: currentWeek,
        required: true,
        options: [
          {
            id: "compete",
            label: "Compete",
            impact: `Bout proceeds at elevated injury risk (~${injuryRiskPct}%)`,
          },
          {
            id: "withdraw",
            label: "Withdraw (Kyujo)",
            impact: "Forfeit today's bout. Protect long-term health.",
          },
        ],
      });
    }
  }
}

function pushRikishiRequestDecisions(
  world: WorldState,
  playerHeyaId: string | undefined,
  currentWeek: number,
  existing: LoopDecision[],
  out: LoopDecision[]
): void {
  for (const req of world.decisions.pendingRikishiRequests ?? []) {
    if (req.heyaId !== playerHeyaId) continue;
    const r = world.rikishi.get(req.rikishiId);
    if (!r || r.isRetired) continue;
    const decisionId = `rikreq_${req.id}`;
    if (existing.some((d) => d.id === decisionId)) continue;
    out.push({
      id: decisionId,
      type: "rikishi_request",
      description: `${r.shikona} requests ${REQUEST_LABELS[req.type] ?? req.type} (${req.reason}).`,
      deadlineWeek: currentWeek + 1,
      required: false,
      options: [
        { id: "grant", label: "Grant Request", impact: "Address the concern; improves morale." },
        { id: "deny", label: "Deny Request", impact: "Refuse; raises stress and restlessness." },
      ],
    });
  }
}

const REQUEST_LABELS: Record<RikishiRequestType, string> = {
  request_rest: "lighter training (exhausted)",
  request_intensity: "harder training",
  seek_transfer: "a transfer out of the stable",
  retirement_consideration: "to consider retirement",
  mentor_request: "a mentor assignment",
  tactic_dispute: "a change in fighting approach",
};

/**
 * Evaluate world state and return any new pending decisions as a StateImpact.
 * Non-blocking decisions are appended; blocking decisions set `world.decisions.pendingCrisis`.
 */
export function evaluatePendingDecisions(world: WorldState): StateImpact {
  const builder = createImpactBuilder("evaluatePendingDecisions");
  if (world.runtime.autonomousSim) return builder.build();

  const existing = world.decisions.pendingDecisions ?? [];
  const newDecisions = detectDueDecisions(world);

  if (newDecisions.length > 0) {
    builder.updateDecisions({ pendingDecisions: enqueueDecisions(existing, newDecisions) });
  }

  const blocking = [...existing, ...newDecisions].filter((d) => d.required);
  if (blocking.length > 0 && !world.decisions.pendingCrisis) {
    const first = blocking[0];
    builder.updateDecisions({
      pendingCrisis: {
        id: first.id,
        type: "loop_decision",
        title: first.description,
        description: first.description,
        // No impactGenerator on stored options — functions can't survive
        // structuredClone (worker sync) or JSON saves. Loop decisions are
        // resolved by resolveLoopDecision via applyDecisionEffect, which
        // looks the decision up in pendingDecisions by id.
        options: first.options.map((o) => ({
          id: o.id,
          label: o.label,
          description: o.impact,
        })),
      },
    });
  }

  return builder.build();
}

/**
 * Write a COMPLETE training profile with the given intensity, preserving the heya's
 * other profile fields. Writing only the nested `activeProfile.intensity` would persist
 * a partial profile (missing focus/styleBias/recovery) onto a heya with no prior
 * trainingState, which crashed the training tick.
 */
function setTrainingIntensity(
  builder: ImpactBuilder,
  world: WorldState,
  heyaId: string,
  intensity: string
): void {
  const current = world.training?.heyaStates?.get(heyaId);
  const cp = current?.activeProfile;
  builder.updateTrainingState(heyaId, {
    heyaId,
    activeProfile: {
      intensity: intensity as TrainingIntensity,
      focus: (cp?.focus ?? "neutral"),
      styleBias: (cp?.styleBias ?? "neutral"),
      recovery: (cp?.recovery ?? "normal"),
    },
    focusSlots: current?.focusSlots ?? [],
  });
}

/** Apply a decision option's real engine effect to the builder. Shared by the
 *  interactive (resolveLoopDecision) and autonomous (auto-resolve) paths. */
export function applyDecisionEffect(
  world: WorldState,
  builder: ImpactBuilder,
  decisionType: string,
  optionId: string,
  decisionId?: string
): void {
  const heya = getPlayerHeya(world);
  if (!heya) return;

  if (decisionType === "pre_basho_readiness") {
    for (const id of [...new Set(heya.rikishiIds ?? [])]) {
      const r = world.rikishi.get(id);
      if (!r) continue;
      if (optionId === "rest" && ((r.fatigue ?? 0) > 60 || r.injured)) {
        builder.updateRikishi(id, {
          fatigue: Math.max(0, (r.fatigue ?? 0) - 20),
          momentum: applyMomentumDelta(r.momentum, PRE_BASHO_REST_MOMENTUM_DELTA),
        });
      } else if (optionId === "push") {
        // Accept injury risk: boost fatigue heading into the basho so per-bout
        // injury rolls are more likely to fire throughout the tournament.
        builder.updateRikishi(id, {
          fatigue: Math.min(100, (r.fatigue ?? 0) + 15),
          momentum: applyMomentumDelta(r.momentum, PRE_BASHO_PUSH_MOMENTUM_DELTA),
        });
      }
    }
  }
  if (decisionType === "insolvency_response") {
    if (optionId === "loan") builder.merge(issueBailoutLoanIfNeeded(world, heya.id));
    else if (optionId === "austerity")
      builder.updateHeya(heya.id, {
        welfareState: {
          ...(heya.welfareState ?? {
            welfareRisk: 0,
            complianceState: "compliant",
            weeksInState: 0,
          }),
          activeDiet: "austerity",
        },
      });
  }
  if (
    decisionType === "weekly_training_emphasis" &&
    (optionId === "intensive" || optionId === "conservative")
  ) {
    setTrainingIntensity(builder, world, heya.id, optionId);
  }
  if (decisionType === "welfare_diet" && (optionId === "premium" || optionId === "maintenance")) {
    builder.updateHeya(heya.id, {
      welfareState: {
        ...(heya.welfareState ?? { welfareRisk: 0, complianceState: "compliant", weeksInState: 0 }),
        activeDiet: optionId,
      },
    });
  }
  if (decisionType === "kyujo_decision" && decisionId) {
    const parts = decisionId.split("_");
    const rikishiId = parts.slice(1, -1).join("_");
    if (optionId === "withdraw") {
      const r = world.rikishi.get(rikishiId);
      if (r) {
        builder.updateRikishi(rikishiId, {
          isKyujo: true,
          kyujoReason: "injury",
          medicalCertificate: {
            injury: r.injuryStatus?.type ?? "unknown",
            severity: r.injuryStatus?.severity ?? "moderate",
            treatmentWeeks: r.injuryWeeksRemaining,
            submittedDate: world.calendar?.currentWeek ?? 0,
          },
        });
        const narrative = generateKyujoNarrative(
          r,
          "injury_withdrawal",
          {
            area: r.injuryStatus?.location ?? r.currentInjury?.area ?? "leg",
            day: world.competition.basho?.day ?? 1,
          },
          `kyujo-${rikishiId}-${world.week ?? 0}`
        );
        builder.logEvent(
          "LIFECYCLE_EVENT",
          "injury",
          { rikishiId, heyaId: r.heyaId, status: "withdrawn_kyujo", narrative },
          { rikishiId, heyaId: r.heyaId }
        );
      }
    } else if (optionId === "compete") {
      const r = world.rikishi.get(rikishiId);
      const mult = r?.injuryStatus?.severity === "serious" ? 2.0 : 1.5;
      builder.updateWorldField("transientContext", {
        ...world.transientContext,
        dailyInjuryRiskOverrides: {
          ...(world.transientContext?.dailyInjuryRiskOverrides ?? {}),
          [rikishiId]: mult,
        },
      });
    }
  }
  if (decisionType === "chain_stage" && decisionId) {
    resolveChainStage(world, builder, decisionId, optionId);
  }
  if (decisionType === "koenkai_demand" && decisionId) {
    resolveKoenkaiDemand(world, builder, decisionId, optionId);
  }
  if (decisionType === "rikishi_request" && decisionId) {
    const reqId = decisionId.startsWith("rikreq_") ? decisionId.slice("rikreq_".length) : "";
    const req = (world.decisions.pendingRikishiRequests ?? []).find((q) => q.id === reqId);
    if (req) {
      applyRequestOutcome(world, builder, req, optionId === "grant");
      builder.updateDecisions({
        pendingRikishiRequests: (world.decisions.pendingRikishiRequests ?? []).filter(
          (q) => q.id !== reqId
        ),
      });
    }
  }
  if (decisionType === "degeiko_invite" && decisionId) {
    applyDegeikoInviteOutcome(world, builder, decisionId, optionId, heya.id, heya.name);
  }
}

/** Resolve a degeiko_invite: accept schedules the session on the guest
 *  stable's trainingState; decline turns the stable away. The invite is
 *  consumed either way. */
function applyDegeikoInviteOutcome(
  world: WorldState,
  builder: ImpactBuilder,
  decisionId: string,
  optionId: string,
  hostHeyaId: string,
  hostHeyaName: string | undefined
): void {
  const invId = decisionId.startsWith("degeiko_") ? decisionId.slice("degeiko_".length) : "";
  const invite = (world.decisions.pendingDegeikoInvites ?? []).find((i) => i.id === invId);
  builder.updateDecisions({
    pendingDegeikoInvites: (world.decisions.pendingDegeikoInvites ?? []).filter(
      (i) => i.id !== invId
    ),
  });
  if (!invite) return;
  const guest = world.heyas.get(invite.fromHeyaId);
  if (optionId === "accept") {
    const state = world.training?.heyaStates?.get(invite.fromHeyaId);
    builder.updateTrainingState(invite.fromHeyaId, {
      ...(state ?? { heyaId: invite.fromHeyaId, activeProfile: {}, focusSlots: [] }),
      pendingDegeiko: {
        targetHeyaId: hostHeyaId,
        week: world.week,
        rikishiIds: [...invite.rikishiIds],
      },
    });
    builder.logEvent(
      "DEGEIKO_SCHEDULED",
      "training",
      {
        heya: guest?.name,
        heyaId: invite.fromHeyaId,
        targetHeyaId: hostHeyaId,
        targetHeya: hostHeyaName,
        rikishiIds: invite.rikishiIds,
      },
      { heyaId: invite.fromHeyaId, importance: "major" }
    );
  } else {
    builder.logEvent(
      "DEGEIKO_DECLINED",
      "training",
      {
        heya: guest?.name,
        heyaId: invite.fromHeyaId,
        targetHeyaId: hostHeyaId,
        targetHeya: hostHeyaName,
      },
      { heyaId: invite.fromHeyaId, importance: "minor" }
    );
  }
}

/** Build a human-readable consequence summary from the actual world state. */
function decisionConsequenceSummary(
  world: WorldState,
  decisionType: string,
  optionId: string
): string {
  const heya = getPlayerHeya(world);
  switch (decisionType) {
    case "pre_basho_readiness": {
      if (optionId !== "rest") return "Pushed for rank — no rest, injury risk accepted.";
      let n = 0;
      for (const id of heya?.rikishiIds ?? []) {
        const r = world.rikishi.get(id);
        if (r && ((r.fatigue ?? 0) > 60 || r.injured)) {
          n++;
        }
      }
      return `Rested ${n} at-risk wrestler${n === 1 ? "" : "s"} (−20 fatigue each, −0.5 momentum).`;
    }
    case "insolvency_response":
      return optionId === "loan"
        ? "Emergency loan secured — monthly repayments now apply."
        : "Switched to austerity diet to cut costs (welfare risk rises).";
    case "weekly_training_emphasis":
      return `Training emphasis set to ${optionId}.`;
    case "welfare_diet":
      return `Diet set to ${optionId} (welfare risk ${optionId === "premium" ? "eases" : "unchanged"}).`;
    case "kyujo_decision":
      return optionId === "withdraw"
        ? "Withdrew injured wrestler (kyujo). Bout forfeited."
        : "Competed through injury — elevated injury risk accepted.";
    case "rikishi_request":
      return optionId === "grant"
        ? "Granted the wrestler's request — morale improves."
        : "Denied the wrestler's request — stress and restlessness rise.";
    case "chain_stage":
      return `Story chapter resolved (${optionId}).`;
    default:
      return "Decision resolved.";
  }
}

/**
 * Promote the next required pendingDecision to pendingCrisis, mirroring
 * evaluatePendingDecisions' promotion shape. Called from resolution paths:
 * promotion otherwise only runs once per tick inside preflight, and each
 * blocked tick burns a calendar day — a backlog of N required decisions
 * cost N silent days and N modal round-trips (year-of-bashos soak wedge).
 * Chain-promoting drains the queue back-to-back with the modal still open.
 */
export function promoteNextBlockingDecision(
  builder: ImpactBuilder,
  remaining: WorldState["decisions"]["pendingDecisions"]
): void {
  const next = (remaining ?? []).find((d) => d.required);
  if (!next) return;
  builder.updateDecisions({
    pendingCrisis: {
      id: next.id,
      type: "loop_decision",
      title: next.description,
      description: next.description,
      // No impactGenerator on stored options — functions can't survive
      // structuredClone or JSON saves (see evaluatePendingDecisions).
      options: next.options.map((o) => ({ id: o.id, label: o.label, description: o.impact })),
    },
  });
}

/**
 * Resolve a loop decision by ID with a chosen option.
 * Returns StateImpact that updates the world accordingly.
 */
export function resolveLoopDecision(
  world: WorldState,
  decisionId: string,
  optionId: string
): StateImpact {
  const builder = createImpactBuilder("resolveLoopDecision");
  const decisions = world.decisions.pendingDecisions ?? [];
  const decision = decisions.find((d) => d.id === decisionId);

  if (!decision) {
    // pendingCrisis and the queue can desync (a same-tick expired-defaults
    // write once dropped the just-promoted decision; old saves may carry the
    // same shape). If this id IS the blocking crisis, still clear it —
    // otherwise the modal is unresolvable and shouldBlockTick swallows every
    // subsequent tick. The option's effect can't apply without the decision.
    if (world.decisions.pendingCrisis?.id === decisionId) {
      builder.updateDecisions({ pendingCrisis: undefined });
      promoteNextBlockingDecision(builder, decisions);
      builder.updateDecisions({
        resolvedDecisionIds: [...(world.decisions.resolvedDecisionIds ?? []), decisionId].slice(
          -RESOLVED_DECISION_ID_CAP
        ),
      });
    }
    return builder.build();
  }

  // Remove the resolved decision
  const remaining = decisions.filter((d) => d.id !== decisionId);
  builder.updateDecisions({ pendingDecisions: remaining });
  builder.updateDecisions({
    resolvedDecisionIds: [...(world.decisions.resolvedDecisionIds ?? []), decisionId].slice(
      -RESOLVED_DECISION_ID_CAP
    ),
  });

  // Clear pendingCrisis if this was the blocking decision — then immediately
  // promote the next required decision from the queue so a backlog drains
  // back-to-back instead of one modal (and one burned day) per tick.
  if (world.decisions.pendingCrisis?.id === decisionId) {
    builder.updateDecisions({ pendingCrisis: undefined });
    promoteNextBlockingDecision(builder, remaining);
  }

  applyDecisionEffect(world, builder, decision.type, optionId, decision.id);

  const summary = decisionConsequenceSummary(world, decision.type, optionId);
  builder.logEvent(
    "DECISION_RESOLVED",
    "narrative",
    {
      title: "Decision Resolved",
      summary,
      decisionType: decision.type,
      decisionId: decision.id,
      optionId,
    },
    world.playerHeyaId
      ? { heyaId: world.playerHeyaId, importance: "notable" }
      : { importance: "notable" }
  );

  return builder.build();
}

type DelegationPolicy = "conservative" | "balanced" | "aggressive";

/** Default option each policy picks per decision type when auto-delegating. */
const DELEGATION_DEFAULTS: Record<DelegationPolicy, Record<string, string>> = {
  conservative: {
    pre_basho_readiness: "rest",
    insolvency_response: "loan",
    weekly_training_emphasis: "conservative",
    welfare_diet: "premium",
    kyujo_decision: "withdraw",
    rikishi_request: "grant",
    chain_stage: "first",
    koenkai_demand: "comply",
    degeiko_invite: "accept",
  },
  balanced: {
    pre_basho_readiness: "rest",
    insolvency_response: "loan",
    weekly_training_emphasis: "intensive",
    welfare_diet: "maintenance",
    kyujo_decision: "withdraw",
    rikishi_request: "grant",
    chain_stage: "first",
    koenkai_demand: "comply",
    degeiko_invite: "accept",
  },
  aggressive: {
    pre_basho_readiness: "push",
    insolvency_response: "austerity",
    weekly_training_emphasis: "intensive",
    welfare_diet: "maintenance",
    kyujo_decision: "compete",
    rikishi_request: "deny",
    chain_stage: "first",
    koenkai_demand: "decline",
    degeiko_invite: "accept",
  },
};

/** Autonomous path: detect due decisions, apply the policy default, log each. Never leaves anything pending. */
export function autonomouslyResolveDecisions(
  world: WorldState,
  policy: DelegationPolicy
): StateImpact {
  const builder = createImpactBuilder("autonomouslyResolveDecisions");
  const due = detectDueDecisions(world);
  if (due.length === 0) return builder.build();
  const table = DELEGATION_DEFAULTS[policy] ?? DELEGATION_DEFAULTS.balanced;
  const heyaId = world.playerHeyaId;
  const resolvedIds: string[] = [];
  for (const d of due) {
    const optionId = table[d.type] ?? d.options[0]?.id;
    if (!optionId) continue;
    applyDecisionEffect(world, builder, d.type, optionId, d.id);
    resolvedIds.push(d.id);
    builder.logEvent(
      "DECISION_AUTO_RESOLVED",
      "narrative",
      {
        title: "Auto-Decided",
        summary: `${d.description} → ${optionId}`,
        status: "auto_resolved",
        decisionType: d.type,
        optionId,
      },
      heyaId ? { heyaId } : undefined
    );
  }
  // Record resolved ids so a persistent trigger doesn't re-issue the same
  // period-deterministic id on the next tick (same suppression as the
  // interactive resolveLoopDecision path).
  if (resolvedIds.length > 0) {
    builder.updateDecisions({
      resolvedDecisionIds: [...(world.decisions.resolvedDecisionIds ?? []), ...resolvedIds].slice(
        -RESOLVED_DECISION_ID_CAP
      ),
    });
  }
  return builder.build();
}

/** Default option per queue decision type when the player ignores it. */
const QUEUE_DEFAULTS: Record<string, string> = {
  weekly_training_emphasis: "balanced",
  welfare_diet: "maintenance",
  // An ignored rikishi request is a denial — the denial consequence applies.
  rikishi_request: "deny",
  // An ignored chain stage resolves via its first (registry-order) option.
  chain_stage: "first",
  // An ignored koenkai demand is a decline — supporters notice.
  koenkai_demand: "decline",
  // An ignored degeiko invite expires as a refusal — the stable is turned away.
  degeiko_invite: "decline",
} as const;

/**
 * Apply sensible defaults to non-required (queue) decisions whose deadline has
 * passed, then drop them. Keeps blocking decisions untouched (they must be
 * resolved by the player). Deterministic — pure function of world state.
 */
export function applyExpiredQueueDefaults(world: WorldState): StateImpact {
  const builder = createImpactBuilder("applyExpiredQueueDefaults");
  if (world.runtime.autonomousSim) return builder.build();
  const decisions = world.decisions.pendingDecisions ?? [];
  const currentWeek = world.week ?? 1;
  const heya = getPlayerHeya(world);

  const expired = decisions.filter((d) => !d.required && currentWeek > d.deadlineWeek);
  if (expired.length === 0) return builder.build();

  for (const d of expired) {
    const def = QUEUE_DEFAULTS[d.type];
    if (!def || !heya) continue;
    if (d.type === "weekly_training_emphasis") {
      setTrainingIntensity(builder, world, heya.id, def);
    } else if (
      d.type === "rikishi_request" ||
      d.type === "chain_stage" ||
      d.type === "koenkai_demand"
    ) {
      applyDecisionEffect(world, builder, d.type, def, d.id);
    } else if (d.type === "welfare_diet") {
      builder.updateHeya(heya.id, {
        welfareState: {
          ...(heya.welfareState ?? {
            welfareRisk: 0,
            complianceState: "compliant",
            weeksInState: 0,
          }),
          activeDiet: def as DietRegimen,
        },
      });
    }
  }

  const remaining = decisions.filter((d) => !expired.includes(d));
  builder.updateDecisions({ pendingDecisions: remaining });
  return builder.build();
}
