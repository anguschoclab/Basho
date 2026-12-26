/**
 * StableHealthPanelSections.tsx
 *
 * Stable health panel sections — welfare risk, governance, and the
 * oyakata persona block — plus the shared tone/badge helpers.
 */

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { HeartPulse, AlertTriangle, Gavel, UserCog } from "lucide-react";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";
import { resolveAvatar, oyakataStageInput } from "@/presenters/projections/avatarProjections";
import { formatYen } from "@/lib/engineUtils";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata, ManagerTraits, ManagerQuirkId } from "@/engine/types/oyakata";
import { MANAGER_QUIRK_LABELS } from "@/constants/engine/cognition";
import { SCANDAL_LABELS, TRAIT_LABELS, getArchetypeDescription, toTraitBand } from "@/presenters/uiDigest";
import { toScandalBand } from "@/presenters/format";
import { clamp } from "@/presenters/utils";

export type WelfarePanelState = {
  welfareRisk?: number;
  complianceState?: string;
  investigation?: { progress?: number; severity?: string };
  sanctions?: {
    recruitmentFreezeWeeks?: number;
    trainingIntensityCap?: string;
    fineYen?: number;
  };
};

function getGovernanceStatusLabel(status: string): string {
  const labelMap: Record<string, string> = {
    good_standing: "Good Standing",
    warning: "Warning",
    probation: "Probation",
    sanctioned: "Sanctioned",
  };
  return labelMap[status] || status;
}

function complianceBadge(state: string) {
  switch (state) {
    case "compliant":
      return <Badge variant="secondary">Compliant</Badge>;
    case "watch":
      return <Badge variant="outline">Watch</Badge>;
    case "investigation":
      return <Badge variant="destructive">Investigation</Badge>;
    case "sanctioned":
      return <Badge variant="destructive">Sanctioned</Badge>;
    default:
      return <Badge variant="outline">Unknown</Badge>;
  }
}

function riskTone(risk: number): { label: string; icon: React.ElementType } {
  if (risk >= 80) return { label: "Severe", icon: AlertTriangle };
  if (risk >= 60) return { label: "High", icon: AlertTriangle };
  if (risk >= 40) return { label: "Elevated", icon: HeartPulse };
  return { label: "Managed", icon: HeartPulse };
}

/** Welfare risk row — progress bar, compliance badge, sanctions detail. */
export function WelfareSection({
  risk,
  compliance,
  welfare,
}: {
  risk: number;
  compliance: string;
  welfare: WelfarePanelState | undefined;
}) {
  const inv = welfare?.investigation;
  const sanc = welfare?.sanctions;
  const tone = riskTone(risk);
  const ToneIcon = tone.icon;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ToneIcon className="h-4 w-4" />
          <div className="text-sm font-medium">Welfare Risk</div>
          <Badge variant="outline">{tone.label}</Badge>
        </div>
        <div className="flex items-center gap-2">
          {complianceBadge(compliance)}
          {(sanc?.recruitmentFreezeWeeks ?? 0) > 0 && (
            <Badge variant="destructive">Recruitment Freeze</Badge>
          )}
        </div>
      </div>
      <Progress value={risk} />
      <div className="text-xs text-muted-foreground">
        {inv
          ? `Investigation progress: ${Math.round(inv.progress ?? 0)}% — severity ${inv.severity}.`
          : compliance === "watch"
            ? "Regulators are watching closely. Reduce injuries and improve recovery."
            : compliance === "sanctioned"
              ? "Sanctions active. Remediation required."
              : "Normal monitoring."}
      </div>
      {sanc?.trainingIntensityCap && (
        <div className="text-xs text-muted-foreground">
          Training cap:{" "}
          <span className="font-medium">{String(sanc.trainingIntensityCap).toUpperCase()}</span>
          {sanc.recruitmentFreezeWeeks ? ` · Freeze: ${sanc.recruitmentFreezeWeeks}w` : ""}
          {sanc.fineYen ? ` · Fine: ${formatYen(Number(sanc.fineYen))}` : ""}
        </div>
      )}
    </div>
  );
}

/** Governance row — standing badge + custody/foreign-slot exceptions + scandal band. */
export function GovernanceSection({
  heya,
  custodyHostName,
}: {
  heya: Heya;
  custodyHostName?: string;
}) {
  const custody = heya.custodyStatus;
  const grandfathered = heya.grandfatheredForeignCount ?? 0;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <Gavel className="h-4 w-4" />
        <div className="text-sm font-medium">Governance</div>
        <Badge variant="outline">{getGovernanceStatusLabel(heya.governanceStatus)}</Badge>
        {custody && (
          <Badge variant="destructive">
            In Custody{custodyHostName ? ` — ${custodyHostName}` : ""}
          </Badge>
        )}
        {grandfathered > 0 && (
          <Badge variant="outline">Foreign slot +{grandfathered} grandfathered</Badge>
        )}
        {heya.hadForeigner && <Badge variant="outline">Foreign pipeline established</Badge>}
        {heya.scandalScore >= 20 && (
          <Badge variant="outline">{SCANDAL_LABELS[toScandalBand(heya.scandalScore)]}</Badge>
        )}
      </div>
      <div className="text-xs text-muted-foreground">
        {custody
          ? `Stable inactive under ${custodyHostName ?? "host stable"} supervision since ${custody.sinceYear}. Roster trains under the host.`
          : "Scandal score decays slowly over time. Welfare issues can escalate scrutiny even faster."}
      </div>
      {grandfathered > 0 && (
        <div className="text-xs text-muted-foreground">
          Merger-absorbed foreign rikishi exceed the one-slot quota — foreign recruitment stays
          frozen until they retire or transfer out.
        </div>
      )}
    </div>
  );
}

/** Oyakata persona — archetype description, trait bars, quirks. */
export function PersonaSection({
  oyakata,
  quirks,
  traits,
}: {
  oyakata: Oyakata | null | undefined;
  quirks: string[];
  traits: ManagerTraits | null | undefined;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {oyakata ? (
          <SumoAvatar
            avatar={resolveAvatar({
              id: oyakata.id,
              stored: oyakata.avatarConfig,
              seedAliases: oyakata.formerRikishiId ? [oyakata.formerRikishiId] : [],
              ...oyakataStageInput(oyakata),
            })}
            size="sm"
            fallback={oyakata.name}
          />
        ) : (
          <UserCog className="h-4 w-4" />
        )}
        <div className="text-sm font-medium">Oyakata Persona</div>
        {oyakata?.archetype && <Badge variant="secondary">{oyakata.archetype}</Badge>}
      </div>
      {oyakata?.archetype && (
        <div className="text-xs text-muted-foreground">
          {getArchetypeDescription(oyakata.archetype)}
        </div>
      )}

      {traits && (
        <div className="grid grid-cols-2 gap-3 pt-1">
          {(
            // L1 display conversion: legacy 5-slot layout preserved, canonical
            // traits scaled back to 0–100 for the band/progress UI. Full
            // 16-trait surfacing is L7 legibility work, not schema migration.
            [
              ["Ambition", traits.starBias * 100],
              ["Patience", traits.patience * 100],
              ["Risk", traits.riskTolerance * 100],
              ["Tradition", traits.identityRigidity * 100],
              ["Compassion", traits.welfareSensitivity * 100],
            ] as Array<[string, number]>
          ).map(([label, v]) => {
            const band = toTraitBand(v);
            return (
              <div key={label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium">{TRAIT_LABELS[band]}</span>
                </div>
                <Progress value={clamp(v, 0, 100)} />
              </div>
            );
          })}
        </div>
      )}

      {quirks.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-2">
          {quirks.slice(0, 6).map((q) => (
            <Badge key={q} variant="outline">
              {MANAGER_QUIRK_LABELS[q as ManagerQuirkId] ?? q}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
