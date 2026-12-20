/**
 * CompareModePanelSections.tsx
 *
 * Sections of CompareModePanel — rikishi header cards, stat comparison
 * table, and the trial-clash action/result block.
 */

import type { WorldState } from "@/presenters/uiDigest";
import type { AvatarRenderData } from "@/engine/types/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sword, RotateCcw, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  PublicInjuryAvailability,
  PublicAvailabilityStatus,
} from "@/presenters/rikishi/transformers/publicInjury";
import { RikishiIdentityLink } from "@/components/shared/RikishiEntityLink";

/**
 * Minimal contract for one side of the comparison panel. Both `UIRikishi`
 * (roster entries) and `CandidateDigestEntry` (scouting prospects) satisfy it
 * structurally — prospects carry `candidateId`/`name` instead of `id`/`shikona`,
 * so every field is optional and consumers must tolerate absence.
 */
export interface ComparableEntry {
  /** Rikishi id — present on roster entries, absent on talent candidates. */
  id?: string;
  /** Talent-candidate id — present on scouting prospects. */
  candidateId?: string;
  /** Prospect display name (candidates carry `name`; rikishi carry `shikona`). */
  name?: string;
  shikona?: string;
  heyaName?: string;
  rankLabel?: string;
  avatar?: AvatarRenderData;
}

/** Badge tint per public availability status — always-public information. */
const AVAILABILITY_BADGE_CLASS: Record<PublicAvailabilityStatus, string> = {
  healthy: "bg-success/10 text-success border-success/30",
  injured: "bg-destructive/10 text-destructive border-destructive/30",
  kyujo: "bg-destructive/10 text-destructive border-destructive/30",
  returning: "bg-secondary/10 text-secondary border-secondary/30",
  retired: "bg-muted/40 text-muted-foreground border-muted",
  no_record: "bg-muted/20 text-muted-foreground border-muted",
};

/** One side of the versus header — avatar, shikona, heya, rank + status badges. */
export function CompareRikishiHeader({
  rikishi,
  highlight,
  availability,
}: {
  rikishi: ComparableEntry;
  highlight: boolean;
  availability?: PublicInjuryAvailability;
}) {
  return (
    <div
      className={cn(
        "text-center space-y-2 p-4 rounded-xl border",
        highlight ? "bg-primary/5 border-primary/20" : "bg-muted/20 border-primary/10"
      )}
    >
      <RikishiIdentityLink
        id={rikishi.id}
        name={rikishi.shikona ?? rikishi.name ?? "—"}
        avatar={rikishi.avatar}
        size="xl"
        avatarClassName="mx-auto"
        expression="neutral"
        className="flex-col gap-2"
        nameClassName={cn("font-display font-bold text-lg", highlight && "text-primary")}
      />
      {rikishi.heyaName && (
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
          {rikishi.heyaName}
        </p>
      )}
      <div className="flex items-center justify-center gap-1.5 flex-wrap">
        <Badge
          variant="outline"
          className={highlight ? "bg-primary/10 text-primary border-primary/30" : "bg-primary/5"}
        >
          {rikishi.rankLabel}
        </Badge>
        {availability && (
          <Badge variant="outline" className={AVAILABILITY_BADGE_CLASS[availability.status]}>
            {availability.statusLabel}
          </Badge>
        )}
      </div>
    </div>
  );
}

/** One stat row — valA, label+diff indicator, valB. */
function CompareStatRow({ label, valA, valB }: { label: string; valA: number; valB: number }) {
  const diff = valA - valB;
  return (
    <div className="group flex items-center justify-between py-2 border-b border-primary/5 last:border-0">
      <div className="w-16 text-right font-mono tabular-nums font-bold text-lg">{valA}</div>

      <div className="flex flex-col items-center gap-1 flex-1 px-4">
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold text-center w-full">
          {label}
        </span>
        <div className="flex items-center gap-1">
          {diff > 0 ? (
            <TrendingUp className="h-3 w-3 text-success" />
          ) : diff < 0 ? (
            <TrendingDown className="h-3 w-3 text-destructive" />
          ) : (
            <Minus className="h-3 w-3 text-muted-foreground" />
          )}
          <span
            className={cn(
              "text-[10px] font-mono font-bold",
              diff > 0 ? "text-success" : diff < 0 ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {diff > 0 ? `+${diff}` : diff === 0 ? "even" : diff}
          </span>
        </div>
      </div>

      <div className="w-16 text-left font-mono tabular-nums font-bold text-lg text-primary">{valB}</div>
    </div>
  );
}

/** Comparison stats card — eight stat rows from the raw rikishi records. */
export function CompareStats({
  world,
  rikishiA,
  rikishiB,
}: {
  world: WorldState | null;
  rikishiA: ComparableEntry;
  rikishiB: ComparableEntry;
}) {
  const rawA = rikishiA.id ? world?.rikishi.get(rikishiA.id) : undefined;
  const rawB = rikishiB.id ? world?.rikishi.get(rikishiB.id) : undefined;
  const owned =
    !!world?.playerHeyaId &&
    rawA?.heyaId === world.playerHeyaId &&
    rawB?.heyaId === world.playerHeyaId;

  return (
    <Card className="bg-background shadow-xl overflow-hidden border-primary/10">
      <CardContent className="p-6">
        {!rawA || !rawB || !owned ? (
          <p className="text-center text-muted-foreground">Stats unavailable</p>
        ) : (
          <div className="space-y-2">
            <CompareStatRow label="Strength" valA={rawA.stats.power} valB={rawB.stats.power} />
            <CompareStatRow label="Speed" valA={rawA.stats.speed} valB={rawB.stats.speed} />
            <CompareStatRow label="Balance" valA={rawA.stats.balance} valB={rawB.stats.balance} />
            <CompareStatRow
              label="Technique"
              valA={rawA.stats.technique}
              valB={rawB.stats.technique}
            />
            <CompareStatRow label="Stamina" valA={rawA.stats.stamina} valB={rawB.stats.stamina} />
            <CompareStatRow label="Spirit" valA={rawA.stats.mental} valB={rawB.stats.mental} />
            <CompareStatRow label="Weight" valA={rawA.weight} valB={rawB.weight} />
            <CompareStatRow label="Height" valA={rawA.height} valB={rawB.height} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** One injury/availability row — valA, centered label, valB. "—" = no public record. */
function CompareAvailabilityRow({
  label,
  valA,
  valB,
  subA,
  subB,
}: {
  label: string;
  valA: string;
  valB: string;
  subA?: string;
  subB?: string;
}) {
  return (
    <div className="flex items-start justify-between py-2 border-b border-primary/5 last:border-0">
      <div className="w-28 text-right">
        <div className="text-sm font-medium leading-tight">{valA}</div>
        {subA && <div className="text-[10px] text-muted-foreground">{subA}</div>}
      </div>
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold text-center flex-1 px-3 pt-1">
        {label}
      </span>
      <div className="w-28 text-left">
        <div className="text-sm font-medium leading-tight text-primary">{valB}</div>
        {subB && <div className="text-[10px] text-muted-foreground">{subB}</div>}
      </div>
    </div>
  );
}

/**
 * Injury & Availability card — the always-public surface (constitution
 * §42.3.6): presence, duration, public career record. Diagnosis wording is
 * disclosure-tiered upstream in the projection; this section renders exactly
 * what public information exists — "No public record" / "—" for prospects.
 */
export function CompareInjuryAvailability({
  availabilityA,
  availabilityB,
}: {
  availabilityA: PublicInjuryAvailability;
  availabilityB: PublicInjuryAvailability;
}) {
  const emDash = "—";
  return (
    <Card className="bg-background shadow-xl overflow-hidden border-primary/10">
      <CardContent className="p-6 space-y-1">
        <h4 className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold text-center pb-2">
          Injury &amp; Availability
        </h4>
        <CompareAvailabilityRow
          label="Status"
          valA={availabilityA.statusLabel}
          valB={availabilityB.statusLabel}
        />
        {(availabilityA.episodeLabel || availabilityB.episodeLabel) && (
          <CompareAvailabilityRow
            label="Episode"
            valA={availabilityA.episodeLabel ?? emDash}
            valB={availabilityB.episodeLabel ?? emDash}
          />
        )}
        <CompareAvailabilityRow
          label="Weeks out"
          valA={
            availabilityA.weeksRemaining !== undefined ? `${availabilityA.weeksRemaining}w` : emDash
          }
          valB={
            availabilityB.weeksRemaining !== undefined ? `${availabilityB.weeksRemaining}w` : emDash
          }
        />
        <CompareAvailabilityRow
          label="Record"
          valA={availabilityA.missedDaysLabel ?? emDash}
          valB={availabilityB.missedDaysLabel ?? emDash}
          subA={availabilityA.recordedBashoLabel}
          subB={availabilityB.recordedBashoLabel}
        />
        {(availabilityA.bashosMissedEntirely > 0 || availabilityB.bashosMissedEntirely > 0) && (
          <CompareAvailabilityRow
            label="Basho missed"
            valA={String(availabilityA.bashosMissedEntirely)}
            valB={String(availabilityB.bashosMissedEntirely)}
          />
        )}
        <CompareAvailabilityRow
          label="Durability"
          valA={availabilityA.durabilityLabel}
          valB={availabilityB.durabilityLabel}
        />
      </CardContent>
    </Card>
  );
}

/** Trial-clash action area — run button, simulating spinner, verdict card. */
export function TrialClashSection({
  rikishiA,
  rikishiB,
  isSimulating,
  results,
  unavailable,
  onRun,
  onReset,
}: {
  rikishiA: ComparableEntry;
  rikishiB: ComparableEntry;
  isSimulating: boolean;
  results: { winner: "A" | "B"; score: string } | null;
  unavailable?: boolean;
  onRun: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-4">
      {!results && !isSimulating && unavailable && (
        <p className="text-sm text-muted-foreground">
          Trial clash unavailable — prospect data could not be resolved.
        </p>
      )}

      {!results && !isSimulating && !unavailable && (
        <Button
          size="lg"
          className="group h-14 px-12 gap-3 bg-primary hover:bg-primary/90 text-primary-foreground font-display text-xl rounded-full shadow-lg shadow-primary/20 hover:scale-105 transition-all"
          onClick={onRun}
        >
          <Sword className="h-6 w-6 group-hover:rotate-12 transition-transform" />
          Run Trial Clash
        </Button>
      )}

      {isSimulating && (
        <div className="flex flex-col items-center gap-4 py-4">
          <div className="h-14 flex items-center gap-3 text-lg font-display animate-pulse">
            <Sword className="h-6 w-6 animate-spin" />
            Simulating Clash...
          </div>
        </div>
      )}

      {results && (
        <div className="w-full flex flex-col items-center gap-4 animate-in zoom-in-95 duration-500">
          <div className="flex items-center gap-8">
            <div
              className={cn(
                "p-4 rounded-2xl border-2 flex flex-col items-center gap-1",
                results.winner === "A"
                  ? "border-success/50 bg-success/10"
                  : "border-muted opacity-50"
              )}
            >
              <span className="text-[10px] font-bold uppercase tracking-widest">Score</span>
              <span className="text-3xl font-mono tabular-nums font-black">
                {results.score.split(" - ")[0]}
              </span>
            </div>

            <div className="flex flex-col items-center text-center max-w-[200px]">
              <Badge className="bg-success text-success-foreground hover:bg-success/90 mb-2">
                TRIAL VERDICT
              </Badge>
              <h4 className="font-display font-bold text-xl uppercase tracking-tight">
                {(results.winner === "A" ? rikishiA : rikishiB).shikona ??
                  (results.winner === "A" ? rikishiA : rikishiB).name}{" "}
                Wins
              </h4>
            </div>

            <div
              className={cn(
                "p-4 rounded-2xl border-2 flex flex-col items-center gap-1",
                results.winner === "B"
                  ? "border-primary/50 bg-primary/10"
                  : "border-muted opacity-50"
              )}
            >
              <span className="text-[10px] font-bold uppercase tracking-widest">Score</span>
              <span className="text-3xl font-mono tabular-nums font-black text-primary">
                {results.score.split(" - ")[1]}
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={onReset}
            className="gap-2 rounded-full h-12 px-8 border-primary/20"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Comparison
          </Button>
        </div>
      )}
    </div>
  );
}
