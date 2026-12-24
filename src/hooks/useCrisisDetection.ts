/**
 * useCrisisDetection.ts
 *
 * Crisis detection for CrisisModal — combines three sources (world
 * pendingCrisis, welfare compliance state, digest items) into a single
 * active crisis, and manages the modal open state (world-backed crises
 * cannot be dismissed without resolving).
 */

import { useState, useMemo, useEffect, useRef } from "react";
import { useGameStore } from "@/state/stores/gameStore";
import { useGame } from "@/state/game/useGame";
import { getPlayerHeya } from "@/presenters/reads";
import type { CrisisOption } from "@/engine/types/crises";
import { resolveDigestItemText } from "@/presenters/eventText";

export interface DetectedCrisis {
  id: string;
  title: string;
  detail: string;
  type: string;
  options?: CrisisOption[];
}

export function useCrisisDetection() {
  const digest = useGameStore((state) => state.digest);
  const { state } = useGame();
  const world = state.world;
  const [isOpen, setIsOpen] = useState(false);

  // Get player heya welfare state
  const playerHeya = world ? (getPlayerHeya(world) ?? null) : null;
  const welfareState = playerHeya?.welfareState;

  // Check for welfare crisis (investigation, sanctioned, high risk)
  const welfareCrisis = useMemo<Omit<DetectedCrisis, "id"> | null>(() => {
    if (!welfareState) return null;

    if (welfareState.complianceState === "sanctioned") {
      return {
        title: "Welfare Sanction",
        detail: `Your stable is under official sanctions. Risk level: ${welfareState.welfareRisk}%`,
        type: "welfare_sanction",
      };
    }
    if (welfareState.complianceState === "investigation" && welfareState.welfareRisk > 75) {
      return {
        title: "Welfare Investigation",
        detail: `Active investigation with critical risk level: ${welfareState.welfareRisk}%`,
        type: "welfare_investigation",
      };
    }
    return null;
  }, [welfareState]);

  // Check for crisis in digest — structured match on the carried event's
  // type, not the resolved display text (D4 phase 1: item text no longer
  // exists worker-side, and parsing prose for semantics was always fragile).
  const digestCrisis = digest?.sections
    ?.find((s) => s.id === "governance" || s.id === "media")
    ?.items?.find((i) => {
      if (!i.event) {
        return i.kind === "generic" && (i.title ?? "").toLowerCase().includes("crisis");
      }
      const t = i.event.type.toUpperCase();
      return t.includes("CRISIS");
    });

  // Combine both crisis sources
  // Hoisted chain value — plain-reference memo deps (see useKenshoData).
  const pendingCrisis = world?.decisions.pendingCrisis;
  const crisis = useMemo<DetectedCrisis | null>(() => {
    if (pendingCrisis) {
      return {
        id: pendingCrisis.id,
        title: pendingCrisis.title,
        detail: pendingCrisis.description,
        type: "pending_crisis",
        options: pendingCrisis.options,
      };
    }
    if (welfareCrisis) return { ...welfareCrisis, id: "welfare_crisis" };
    if (digestCrisis) {
      const text = resolveDigestItemText(digestCrisis);
      return {
        id: "digest_crisis",
        title: text.title,
        detail: text.detail ?? "",
        type: "digest_crisis",
      };
    }
    return null;
  }, [pendingCrisis, welfareCrisis, digestCrisis]);

  // Auto-open when a NEW crisis appears. The crisis object is re-derived
  // on every world sync (new identity, same logical crisis), so gating on
  // object identity would re-open a modal the player already dismissed —
  // e.g. a sanctioned stable re-popping the welfare dialog on every tick
  // (observed e2e: drive loop dismissing "Welfare Sanction" each advance).
  // Keys persist while any crisis is active — a welfare crisis masked by
  // a pendingCrisis and then unmasked was never cleared, so it must not
  // re-open either. The set resets only when the world reports no crisis
  // at all, so a genuinely new occurrence of the same kind still opens.
  const autoOpenedKeys = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!crisis) {
      autoOpenedKeys.current.clear();
      return;
    }
    const key = `${crisis.type}:${crisis.id}`;
    if (autoOpenedKeys.current.has(key)) return;
    autoOpenedKeys.current.add(key);
    setIsOpen(true);
  }, [crisis]);

  const isWorldBacked = crisis?.type === "loop_decision" || crisis?.type === "pending_crisis";
  // World-backed crises derive open state from the world's pendingCrisis —
  // it cannot be dismissed without resolving (ESC/outside-click would
  // softlock a halted sim, since nothing re-triggers the modal while the
  // world is unchanged). Welfare/digest crises remain dismissible.
  const open = isWorldBacked ? !!crisis : isOpen;

  return { world, crisis, isWorldBacked, open, setIsOpen };
}
