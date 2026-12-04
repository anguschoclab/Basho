/**
 * Action Queue Presenter
 * Builds a severity-sorted list of actionable items for the Dashboard.
 */

import type { WorldState } from "@/engine/types/world";
import { scanRecentEvents } from "@/engine/events/events";
import type { Heya } from "@/engine/types/heya";
import type { TrainingSummary } from "@/presenters/projections/trainingProjections";
import type { FinanceSummary } from "@/presenters/projections/financeProjections";

export type ActionSeverity = "critical" | "warning" | "info";

export type ActionItem =
  | {
      kind: "navigate";
      severity: ActionSeverity;
      title: string;
      link: string;
      icon?: string;
    }
  | {
      kind: "resolve";
      severity: ActionSeverity;
      title: string;
      decisionId: string;
      /** Blocking decisions halt multi-day advance and never auto-resolve. */
      required: boolean;
      options: { id: string; label: string; impact: string }[];
      icon?: string;
    };

const SEVERITY_ORDER: Record<ActionSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export function buildActionQueue(
  world: WorldState,
  playerHeya: Heya | null,
  training: TrainingSummary | null,
  finance: FinanceSummary | null
): ActionItem[] {
  const items: ActionItem[] = [];

  // 1. Critical/desperate funds
  if (finance?.runwayBand === "critical" || finance?.runwayBand === "desperate") {
    items.push({
      kind: "navigate",
      severity: "critical",
      title: "Funds critical — insolvency risk",
      link: "/office/finances",
      icon: "coins",
    });
  }

  // 2. High injury risk wrestlers
  if (training && training.injuryRiskHighCount > 2) {
    items.push({
      kind: "navigate",
      severity: "warning",
      title: `${training.injuryRiskHighCount} wrestlers at high injury risk`,
      link: "/stable/medical",
      icon: "heart-pulse",
    });
  }

  // 3. Pending exhibitions (World Circuit) — only the player heya's LIVE
  // invitations. pendingExhibitions is league-global (rival heyas receive
  // their own) and lapsed entries linger until the yearly sweep; the engine's
  // dead-letter rule is expiresAtWeek < world.week (WorldCircuitService /
  // npcAIWorkers). Counting anything else sends the player to a page showing
  // fewer cards than the queue promised.
  if (playerHeya && world.competition.pendingExhibitions) {
    const liveCount = world.competition.pendingExhibitions.filter(
      (i) => i.heyaId === playerHeya.id && i.expiresAtWeek >= world.week
    ).length;
    if (liveCount > 0) {
      items.push({
        kind: "navigate",
        severity: "info",
        title: `${liveCount} exhibition invitation${liveCount > 1 ? "s" : ""} pending`,
        link: "/world-circuit",
        icon: "globe",
      });
    }
  }

  // 4. Promotion deliberation event — recent only. The event type is durable
  // (never evicted from the live log), so an unbounded existence check keeps
  // this item sticky forever. The engine's recency convention for it is the
  // last 20 log entries (see phase06_narrative).
  if (world.narrative.events?.log) {
    const hasDeliberation =
      scanRecentEvents(world.narrative.events.log.slice(-20), {
        types: ["PROMOTION_DELIBERATION"],
        limit: 1,
      }).length > 0;
    if (hasDeliberation) {
      items.push({
        kind: "navigate",
        severity: "info",
        title: "Promotion deliberation available",
        link: "/stable/roster",
        icon: "trophy",
      });
    }
  }

  // 5. Active basho reminder
  if (world.cyclePhase === "active_basho") {
    items.push({
      kind: "navigate",
      severity: "info",
      title: "Tournament is active — manage your bouts",
      link: "/basho",
      icon: "trophy",
    });
  }

  // 6. Pre-basho phase reminder
  if (world.cyclePhase === "pre_basho") {
    items.push({
      kind: "navigate",
      severity: "info",
      title: "Basho starts soon — review your roster",
      link: "/basho",
      icon: "calendar",
    });
  }

  // 7. Welfare state compliance
  if (playerHeya?.welfareState) {
    const ws = playerHeya.welfareState;
    if (ws.complianceState === "sanctioned") {
      items.push({
        kind: "navigate",
        severity: "critical",
        title: "Welfare sanction — stable under investigation",
        link: "/stable/training",
        icon: "shield-alert",
      });
    } else if (ws.complianceState === "investigation" && ws.welfareRisk > 75) {
      items.push({
        kind: "navigate",
        severity: "warning",
        title: `Welfare investigation — risk at ${ws.welfareRisk}%`,
        link: "/stable/training",
        icon: "shield-alert",
      });
    }
  }

  // 8. Pending loop decisions
  if (world.decisions.pendingDecisions && world.decisions.pendingDecisions.length > 0) {
    for (const decision of world.decisions.pendingDecisions) {
      items.push({
        kind: "resolve",
        severity: decision.required ? "critical" : "warning",
        title: decision.description,
        decisionId: decision.id,
        required: decision.required,
        options: decision.options.map((o) => ({
          id: o.id,
          label: o.label,
          impact: o.impact,
        })),
        icon: "git-branch",
      });
    }
  }

  // 9. Sponsor contract expiry (if sponsorPool has expiring contracts)
  // Deferred: sponsor expiry system not yet verified

  return items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
