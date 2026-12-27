/**
 * phase01_week_rikishi_agency.ts
 * ==============================
 * Pipeline Phase 1 (Weekly) — Rikishi-level agency (WS4).
 *
 * Runs in BOTH weekly pipelines before phase01_week_npc_ai (the welfare phase
 * is off-season only, so it cannot own basho-time agency):
 * 1. Derive each active rikishi's weekly disposition (satisfaction,
 *    restlessness, loyalty band) from visible state.
 * 2. Generate threshold-crossed requests into world.decisions.pendingRikishiRequests —
 *    NPC heyas resolve them in phase01_week_npc_ai; the player's surface as
 *    `rikishi_request` pendingDecisions.
 * 3. Escalate ignored unrest into incidents via canonical paths only
 *    (reportScandal / welfare-risk pressure), seeded-rng gated.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { RikishiAgencyState, RikishiRequest } from "@/engine/npc/agency/types";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { getHeya } from "@/engine/core/queries";
import { reportScandal } from "@/engine/governance/services/ScandalService";
import { rngForWorld } from "@/engine/core/rng";
import { clamp } from "@/engine/utils/math";
import {
  deriveDisposition,
  generateRequests,
  nextFormStress,
  pendingRequestKey,
  shouldEscalate,
} from "@/engine/npc/agency/RikishiAgencyService";
import {
  INCIDENT_PROBABILITY,
  INCIDENT_DISCIPLINE_SCANDAL_MAX,
  INCIDENT_WELFARE_RISK_DELTA,
  INCIDENT_STRESS_RELIEF,
  INCIDENT_MOTIVATION_DELTA,
} from "@/constants/engine/rikishiAgency";

/**
 * D25.0 measurement diagnostic — behavior-neutral counters. Incremented at
 * the exact production branch points only: `request_generated::<type>` when a
 * request is queued into newRequests/pendingKeys in the phase loop (never in
 * pure rule evaluation), `incident_escalated::scandal`/`::welfare` at the
 * escalation arm selection after the incident-probability decision. Plain
 * object, no rng/world/save interaction — invisible to game behavior.
 */
export const AGENCY_DIAG: Record<string, number> = {};

export function phase01_week_rikishi_agency(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_rikishi_agency");
  const week = world.week ?? world.calendar?.currentWeek ?? 0;

  const pending: RikishiRequest[] = [...(world.decisions.pendingRikishiRequests ?? [])];
  const pendingKeys = new Set(pending.map(pendingRequestKey));
  const newRequests: RikishiRequest[] = [];

  for (const [rid, r] of world.rikishi) {
    if (r.isRetired || !r.heyaId) continue;

    const disposition = deriveDisposition(world, r);
    const generated = generateRequests(world, r, disposition, pendingKeys);
    // Minimal-patch conversion (D6 write-volume extinction): the agency
    // object was rewritten wholesale per rikishi per week at 81% no-op.
    // lastEvaluatedWeek rolls every week by design, so the write itself
    // never fully skips — but the other six leaves only write when their
    // values actually change. All leaves are scalar; strict !== is exact,
    // and explicit-undefined carries the same clear semantics the full
    // write had under entity-patch merge.
    const nextAgency =
      generated.length > 0 ? { ...disposition, lastRequestWeek: week } : disposition;
    const agencyPatch: Record<string, unknown> = {};
    for (const key of Object.keys(nextAgency) as Array<keyof RikishiAgencyState>) {
      if (nextAgency[key] !== r.agency?.[key]) agencyPatch[key] = nextAgency[key];
    }
    if (Object.keys(agencyPatch).length > 0) {
      builder.updateRikishi(rid, { agency: agencyPatch as Partial<RikishiAgencyState> });
    }

    // W4 — form-driven stress accrual/relief. Same once-weekly guard as the
    // denial decay (keyed on the PRE-write agency state), same write-volume
    // discipline: only changed values write, and only the stress leaf of the
    // behavior object (deep-merge composes nested patches end-to-end).
    if (r.agency?.lastEvaluatedWeek !== week) {
      const ns = nextFormStress(r);
      if (ns !== (r.behavior?.stress ?? 0)) {
        builder.updateRikishi(rid, { behavior: { stress: ns } });
      }
    }
    for (const req of generated) {
      newRequests.push(req);
      pendingKeys.add(pendingRequestKey(req));
      const reqKey = `request_generated::${req.type}`;
      AGENCY_DIAG[reqKey] = (AGENCY_DIAG[reqKey] ?? 0) + 1;
    }

    // Escalation: ignored misery surfaces through canonical governance/welfare
    // paths — never a direct world write outside ImpactBuilder.
    if (shouldEscalate(r, disposition)) {
      const rng = rngForWorld(world, "rikishiAgency", `${rid}:${week}`);
      if (rng.next() < INCIDENT_PROBABILITY) {
        if ((r.behavior?.discipline ?? 50) < INCIDENT_DISCIPLINE_SCANDAL_MAX) {
          AGENCY_DIAG["incident_escalated::scandal"] =
            (AGENCY_DIAG["incident_escalated::scandal"] ?? 0) + 1;
          // Compose same-heya repeats inside this batch: reportScandal computes
          // the new scandalScore and rebuilds mediaState.headlines off its
          // INPUT world, so N escalations would land as one +5 write and one
          // headline under the last-wins merge. Feed it the builder's queued
          // values instead (precedent: governanceReview's queued-funds read).
          const staged = builder.build();
          const queuedHeya = staged.entities?.heyaUpdates?.get(r.heyaId);
          const stagedMedia = staged.economyUpdates?.mediaState ?? world.economy.mediaState;
          let callWorld = world;
          if (queuedHeya || stagedMedia !== world.economy.mediaState) {
            const heyas = new Map(world.heyas);
            const effectiveHeya = builder.effectiveHeya(world, r.heyaId);
            if (effectiveHeya) heyas.set(r.heyaId, effectiveHeya);
            callWorld = { ...world, heyas, economy: { ...world.economy, mediaState: stagedMedia } };
          }
          builder.merge(
            reportScandal(
              callWorld,
              r.heyaId,
              "minor",
              `${r.shikona ?? rid} involved in misconduct — repeated grievances ignored`
            )
          );
        } else {
          AGENCY_DIAG["incident_escalated::welfare"] =
            (AGENCY_DIAG["incident_escalated::welfare"] ?? 0) + 1;
          const heya = getHeya(world, r.heyaId);
          if (heya) {
            // Compose same-heya escalations in this batch: read the queued
            // welfareState (an earlier escalation may already have bumped the
            // risk), not the stale input snapshot.
            const ws = builder.effectiveHeya(world, r.heyaId)?.welfareState ??
              heya.welfareState ?? {
                welfareRisk: 0,
                activeDiet: "maintenance" as const,
                complianceState: "compliant" as const,
                weeksInState: 0,
              };
            builder.updateHeya(r.heyaId, {
              welfareState: {
                ...ws,
                welfareRisk: clamp((ws.welfareRisk ?? 0) + INCIDENT_WELFARE_RISK_DELTA, 0, 100),
              },
            });
          }
          builder.logEvent(
            "WELFARE_COMPLIANCE",
            "welfare",
            {
              heyaId: r.heyaId,
              rikishiId: rid,
              status: "stable_unrest",
              reason: "ignored_requests",
            },
            { heyaId: r.heyaId, rikishiId: rid, importance: "minor" }
          );
        }
        // The incident vents pressure: stress relieves, motivation dips.
        builder.updateRikishi(rid, {
          motivation: clamp((r.motivation ?? 50) - INCIDENT_MOTIVATION_DELTA, 0, 100),
          behavior: {
            ...r.behavior,
            stress: clamp((r.behavior?.stress ?? 0) - INCIDENT_STRESS_RELIEF, 0, 100),
          },
        });
      }
    }
  }

  if (newRequests.length > 0) {
    builder.updateDecisions({ pendingRikishiRequests: [...pending, ...newRequests] });
  }

  return builder.build();
}
