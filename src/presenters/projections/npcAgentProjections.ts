/**
 * npcAgentProjections.ts — surfaces NPC manager decisions from the event log.
 *
 * NPC oyakata (rival stable masters) make decisions that are logged as
 * NPC_MANAGER_DECISION events. This projection extracts recent decisions
 * for UI display, giving the player visibility into rival strategies.
 *
 * WS6: also surfaces plan shifts (ai_plan_change), crisis responses,
 * rival postures, and NPC media responses.
 */
import type { WorldState } from "@/engine/types/world";
import type { AvatarRenderData } from "@/engine/types/avatar";
import { resolveAvatar, oyakataStageInput } from "@/engine/generation/avatarGenerator";
import { formatYen } from "@/lib/engineUtils";
import {
  explainSurfacedDecision,
  type DecisionExplanation,
} from "@/presenters/projections/cognitionLegibility";
import { applyNoiseBudget, collapseDuplicateReasoning } from "@/presenters/projections/noiseBudget";

export interface NPCDecisionDTO {
  heyaId: string;
  heyaName: string;
  /** The stable's face — its oyakata portrait. */
  oyakataAvatar?: AvatarRenderData;
  category: string;
  decision: string;
  reasoning: string;
  week: number;
  /** Strategic plan associated with the entry, when applicable. */
  planId?: string;
  /** C13 four-question explanation — qualitative, visibility-tiered (L7). */
  explanation?: DecisionExplanation;
  /** noise-budget aggregate marker rows (C13.4). */
  aggregated?: boolean;
  aggregatedCount?: number;
}

export interface NPCAgentProjection {
  decisions: NPCDecisionDTO[];
  hasRecentActivity: boolean;
  decisionsByHeya: Record<string, number>;
}

const MAX_DECISIONS = 20;

type LogEvent = {
  type: string;
  category?: string;
  week?: number;
  importance?: string;
  heyaId?: string;
  data?: Record<string, unknown>;
};

import { primitiveText } from "@/engine/utils/formatters";

/** Local alias — payload display-text reads. */
const txt = primitiveText;

interface SurfacedRow {
  category: string;
  decision: string;
  reasoning: string;
  planId?: string;
}

/** NPC_MANAGER_DECISION rows — recruitment, sponsorship, meta, training. */
function surfaceManagerDecision(data: Record<string, unknown>): SurfacedRow {
  if (data.strategy === "recruitment_bidding") {
    // WS7 — foreign signings (and dual-citizen exemptions) are distinct
    // feed items per the §5.3–5.4 slot-policy contract.
    if (data.isForeign === true || data.dualCitizen === true) {
      return {
        category: "foreign_signing",
        decision: `Signed foreign recruit ${txt(data.candidateName) || "—"}${
          data.dualCitizen === true ? " (dual citizen — slot exempt)" : ""
        }`,
        reasoning: "",
      };
    }
    return {
      category: "recruitment",
      decision: `Bid on recruit ${txt(data.candidateName) || "—"}`,
      reasoning: "",
    };
  }
  if (data.action === "sponsor_recruited") {
    return {
      category: "sponsorship",
      decision: `Recruited sponsor ${txt(data.sponsor) || ""}`.trim(),
      reasoning: txt(data.reasoning) || "",
    };
  }
  if (data.strategy === "rebuild") {
    return { category: "strategy", decision: "Shifted to a rebuild posture", reasoning: "" };
  }
  if (data.domain === "meta_adaptation") {
    return {
      category: "meta",
      decision: txt(data.decision) || "Adapted to the shifting meta",
      reasoning: txt(data.reasoning) || "",
    };
  }
  if (data.intensity !== undefined) {
    return {
      category: "training",
      decision: `Set ${txt(data.intensity)} training${
        data.focus ? `, focus ${txt(data.focus)}` : ""
      }`,
      reasoning: txt(data.reasoning) || "",
    };
  }
  return {
    category: txt(data.category) || "general",
    decision: txt(data.decision ?? data.action) || "Management decision",
    reasoning: txt(data.reasoning ?? data.reason) || "",
  };
}

/** GOVERNANCE_RULING rows — faction postures, appeals, succession events. */
function surfaceGovernanceRuling(data: Record<string, unknown>): SurfacedRow | null {
  switch (data.incident) {
    case "faction_posture":
      return {
        category: "faction",
        decision:
          txt(data.reason) ||
          `The ${txt(data.faction) || "ichimon"} shifts to ${txt(data.posture)}`,
        reasoning: "",
      };
    case "faction_appeal":
      return {
        category: "rescue",
        decision: "Appealed to its ichimon for emergency support",
        reasoning: txt(data.reason) || "",
      };
    case "forced_succession":
      return {
        category: "succession",
        decision: txt(data.reason) || "Forced succession",
        reasoning: "",
      };
    case "succession_readiness_update":
      // Only surface real warnings — the yearly info-level tick is noise.
      if (data.status !== "warning") return null;
      return {
        category: "succession",
        decision: txt(data.reason) || "Succession readiness updated",
        reasoning: "",
      };
    default:
      return null;
  }
}

/** LIFECYCLE_EVENT rows — oyakata promotion, rikishi request outcomes. */
function surfaceLifecycle(data: Record<string, unknown>): SurfacedRow | null {
  if (data.status === "oyakata_promotion") {
    return {
      category: "succession",
      decision: txt(data.reason) || "A new oyakata takes command",
      reasoning: txt(data.incident) || "",
    };
  }
  if (data.status === "culture_shift") {
    // W6.5 — institutional texture must be visible, never silent: a stable's
    // training-culture regime shift is exactly the kind of thing sumo
    // journalism notes ("the house is changing how it trains").
    return {
      category: "training",
      decision: txt(data.description) || "The stable's training culture is shifting",
      reasoning: "",
    };
  }
  if (data.status === "request_granted" || data.status === "request_denied") {
    return {
      category: "rikishi_agency",
      decision: `Rikishi request ${data.status === "request_granted" ? "granted" : "denied"}: ${
        txt(data.requestType) || "—"
      }`,
      reasoning: "",
    };
  }
  return null;
}

/** FINANCIAL_ALERT rows — loans and emergency fundraising as rescue signals. */
function surfaceFinancialAlert(data: Record<string, unknown>): SurfacedRow | null {
  if (data.incident === "loan_issued") {
    return {
      category: "rescue",
      decision: `Took an emergency loan${data.money ? ` (${formatYen(Number(data.money))})` : ""}`,
      reasoning: "",
    };
  }
  if (data.incident === "emergency_sponsor_drive") {
    return {
      category: "rescue",
      decision: "Emergency supporter drive raised stopgap funds",
      reasoning: "",
    };
  }
  return null;
}

/** Map an event to a feed row, or null when it isn't an NPC-AI surface. */
function surfaceEvent(e: LogEvent, world?: WorldState): SurfacedRow | null {
  const data = e.data ?? {};
  switch (e.type) {
    case "NPC_MANAGER_DECISION":
      return surfaceManagerDecision(data);
    case "STRATEGY_SHIFT":
      if (e.category !== "ai_plan_change") return null;
      return {
        category: "plan_shift",
        decision: data.planId
          ? `New strategic plan: ${txt(data.planId)}`
          : `Strategy shift: ${txt(data.intensity) || "—"}`,
        reasoning: txt(data.reasoning) || "",
        planId: data.planId ? txt(data.planId) : undefined,
      };
    case "CRISIS_RESPONSE":
      return {
        category: "crisis",
        decision: `Crisis response: ${txt(data.choiceId) || "—"}`,
        reasoning: "",
      };
    case "RIVAL_POSTURE": {
      // Resolve the rival's heya id to a display name — never render a raw id.
      const rivalName = data.rivalHeyaId
        ? (world?.heyas.get(txt(data.rivalHeyaId))?.name ?? `stable ${txt(data.rivalHeyaId)}`)
        : "";
      const vsSuffix = rivalName ? ` vs ${rivalName}` : "";
      if (data.vendetta === true) {
        return {
          category: "vendetta",
          decision: `Personal vendetta escalates the rivalry${vsSuffix}`,
          reasoning: "",
        };
      }
      return {
        category: "rivalry",
        decision: `Rival posture: ${txt(data.posture) || "—"}${vsSuffix}`,
        reasoning: "",
      };
    }
    case "SCHEDULING_WHISPERS":
      // C11.4 — minor visibility by design: the whisper reaches the news
      // without naming the target stable or the direction's object.
      return {
        category: "rivalry",
        decision: txt(data.summary) || "Whispers in the torikumi office.",
        reasoning: "",
      };
    case "GOVERNANCE_RULING":
      return surfaceGovernanceRuling(data);
    case "LIFECYCLE_EVENT":
      return surfaceLifecycle(data);
    case "WELFARE_COMPLIANCE":
      if (data.status !== "stable_unrest") return null;
      return {
        category: "rikishi_agency",
        decision: "Stable unrest after ignored rikishi requests",
        reasoning: "",
      };
    case "FINANCIAL_ALERT":
      return surfaceFinancialAlert(data);
    case "MANAGEMENT_DECISION":
      // Weekly training directives — only surface the strategically
      // interesting ones (punishing/conservative shifts), not routine weeks.
      if (e.importance !== "notable" && e.importance !== "major" && e.importance !== "headline") {
        return null;
      }
      return {
        category: "training",
        decision: `Training shift: ${txt(data.intensity) || "—"}${
          data.focus ? ` · focus ${txt(data.focus)}` : ""
        }`,
        reasoning: txt(data.reasoningLog) || "",
      };
    case "MEDIA_RESPONSE":
      return {
        category: "media",
        decision: `Media response: ${txt(data.response) || "—"}`,
        reasoning: "",
      };
    case "WORLD_META_EVOLUTION":
      // League-level era headline — unattributed (no heyaId); the row renders
      // under a "Kyokai" attribution via the projection's fallback.
      return {
        category: "meta",
        decision: txt(data.incident) || "The era's dominant style has shifted",
        reasoning: "",
      };
    default:
      return null;
  }
}

/**
 * Projects NPC agent activity for the AI-activity surface — decisions, agent, and rationale.
 */
export function projectNPCAgentActivity(world: WorldState): NPCAgentProjection {
  const log = world.narrative.events?.log ?? [];
  const npcDecisions: NPCDecisionDTO[] = [];

  // Backward scan of the append-only log — avoids O(N) .map()/.filter()
  // intermediate arrays on logs that can reach 12k items, and skips
  // player-heya rows during collection so the result can still fill to
  // MAX_DECISIONS (previously: slice N then filter, which could under-fill).
  for (let i = log.length - 1; i >= 0 && npcDecisions.length < MAX_DECISIONS; i--) {
    const e = log[i] as LogEvent;

    // Skip if it's the player's stable (as the previous filter did)
    const eHeyaId = txt(e.data?.heyaId ?? e.heyaId);
    if (world.playerHeyaId && eHeyaId === world.playerHeyaId) {
      continue;
    }

    const row = surfaceEvent(e, world);
    if (!row) continue;

    const data = e.data ?? {};
    const heyaId = eHeyaId;
    const heya = world.heyas.get(heyaId);
    const oyakata = heya?.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;

    // C13 — the four-question explanation rides the row when the event
    // carries decision content. Viewer is the player stable; without one
    // (observer tooling) the tier defaults to public.
    const explanation = world.playerHeyaId
      ? explainSurfacedDecision(world, e as never, world.playerHeyaId, row.decision) ?? undefined
      : undefined;

    npcDecisions.push({
      heyaId,
      heyaName: heya?.name ?? (txt(data.heyaName) || (heyaId ? "Unknown" : "Kyokai")),
      oyakataAvatar: oyakata
        ? resolveAvatar({
            id: oyakata.id,
            stored: oyakata.avatarConfig,
            seedAliases: oyakata.formerRikishiId ? [oyakata.formerRikishiId] : [],
            ...oyakataStageInput(oyakata),
          })
        : undefined,
      category: row.category,
      decision: row.decision,
      reasoning: row.reasoning,
      week: Number(e.week ?? data.week ?? 0),
      planId: row.planId,
      ...(explanation ? { explanation } : {}),
    });
  }

  // C13.4 noise discipline: collapse duplicated reasoning strings first
  // (they carry no information past the first occurrence), then apply the
  // per-heya-per-week routine budget — material rows always survive.
  const budgeted = applyNoiseBudget(collapseDuplicateReasoning(npcDecisions));

  const decisionsByHeya: Record<string, number> = {};
  for (const d of budgeted) {
    if (d.aggregated) continue;
    decisionsByHeya[d.heyaId] = (decisionsByHeya[d.heyaId] ?? 0) + 1;
  }

  return {
    decisions: budgeted,
    hasRecentActivity: budgeted.length > 0,
    decisionsByHeya,
  };
}
