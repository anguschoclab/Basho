// RecruitSigningDialog.tsx — Confirmation dialog for signing a prospect to your stable

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { UserPlus, GraduationCap, Globe, School, Send } from "lucide-react";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";

import type { AvatarRenderData } from "@/engine/types/avatar";

/** Defines the structure for recruit signing dialog props. */
interface RecruitSigningDialogProps {
  open: boolean;
  onConfirm: (offer: {
    offerType: "standard" | "aggressive";
    interest: "low" | "medium" | "high" | "all_in";
  }) => void;
  onCancel: () => void;
  candidate: {
    shikona?: string;
    candidateId: string;
    nationality?: string;
    age?: number;
    poolType?: string;
    archetype?: string;
    height?: number;
    weight?: number;
    visibilityBand?: string;
    avatar?: AvatarRenderData;
    /** Fogged seed estimate (0–100) from the player's scouting lens. */
    perceivedSeed?: number;
    /** Scouting familiarity level 0–3 — gates how trustworthy the ★s are. */
    scoutLevel?: number;
    /** Dual/native citizens are exempt from the foreign slot entirely. */
    dualCitizen?: boolean;
  } | null;
  playerHeyaName?: string;
  rosterSize?: number;
  /** The stable's organic size goal — appetite gauge, not a legal cap. */
  rosterTarget?: number;
  /** W AB5/DF2 — the stable's single foreign slot is already occupied. */
  foreignSlotFull?: boolean;
  /** Trainees already waiting for the slot to open. */
  traineeQueueDepth?: number;
}

const POOL_ICONS: Record<string, React.ReactNode> = {
  high_school: <School className="h-4 w-4" />,
  university: <GraduationCap className="h-4 w-4" />,
  foreign: <Globe className="h-4 w-4" />,
};

/**
 * Renders the recruit signing dialog.
 */
export function RecruitSigningDialog({
  open,
  onConfirm,
  onCancel,
  candidate,
  playerHeyaName,
  rosterSize,
  rosterTarget,
  foreignSlotFull,
  traineeQueueDepth,
}: RecruitSigningDialogProps) {
  const [offerType, setOfferType] = useState<"standard" | "aggressive">("standard");
  const [interest, setInterest] = useState<"low" | "medium" | "high" | "all_in">("medium");

  if (!candidate) return null;

  const name =
    candidate.visibilityBand === "hidden"
      ? "Unknown Prospect"
      : candidate.shikona || candidate.candidateId.slice(0, 8);

  const poolLabel = candidate.poolType?.replace("_", " ") ?? "recruit";

  // W AB5/DF2 — mirror the engine's slot semantics: a foreign signing with
  // the slot occupied is never rejected; the recruit joins as a trainee.
  const countsAsForeign =
    Boolean(candidate.nationality) &&
    candidate.nationality !== "Japan" &&
    candidate.nationality !== "Japanese" &&
    !candidate.dualCitizen;
  const queuesAsTrainee = countsAsForeign && foreignSlotFull === true;

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            Recruitment Offer: {name}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <SumoAvatar
                  avatar={candidate.visibilityBand === "hidden" ? undefined : candidate.avatar}
                  size="xl"
                  fallback={name}
                  className="border border-border"
                />
                <p className="text-sm text-foreground/80">
                  Submit a formal offer to recruit <strong>{name}</strong> to{" "}
                  <strong>{playerHeyaName || "your stable"}</strong>.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {candidate.poolType && (
                  <Badge variant="outline" className="gap-1 capitalize">
                    {POOL_ICONS[candidate.poolType]}
                    {poolLabel}
                  </Badge>
                )}
                {candidate.nationality && <Badge variant="outline">{candidate.nationality}</Badge>}
              </div>

              {/* Scout-estimated ceiling — ★s on the 0–200 equivalent scale,
                  confidence widens with scouting familiarity. */}
              {candidate.visibilityBand !== "hidden" && candidate.perceivedSeed !== undefined && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gold tracking-tight">
                    {"★".repeat(
                      Math.max(0, Math.min(5, Math.round((candidate.perceivedSeed / 100) * 5)))
                    )}
                    <span className="text-muted-foreground/40">
                      {"☆".repeat(
                        5 -
                          Math.max(0, Math.min(5, Math.round((candidate.perceivedSeed / 100) * 5)))
                      )}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Scout estimate
                    {candidate.scoutLevel !== undefined && candidate.scoutLevel < 2
                      ? " (low confidence)"
                      : ""}
                  </span>
                </div>
              )}

              {/* Offer Controls */}
              <div className="space-y-4 pt-4 border-t border-border/50">
                <div className="grid gap-2">
                  <Label className="text-xs font-bold uppercase tracking-wider">
                    Offer Strategy
                  </Label>
                  <Select
                    value={offerType}
                    onValueChange={(v) => setOfferType(v as "standard" | "aggressive")}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Select strategy" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="standard">Standard Offer</SelectItem>
                      <SelectItem value="aggressive">Aggressive Pursuit (+Cost)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <Label className="text-xs font-bold uppercase tracking-wider">
                    Interest Level
                  </Label>
                  <Select
                    value={interest}
                    onValueChange={(v) => setInterest(v as "low" | "medium" | "high" | "all_in")}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Select interest" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low (Testing waters)</SelectItem>
                      <SelectItem value="medium">Medium (Standard)</SelectItem>
                      <SelectItem value="high">High (Strong interest)</SelectItem>
                      <SelectItem value="all_in">All In (Maximum commitment)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {rosterSize !== undefined && (
                <p className="text-[11px] text-muted-foreground bg-muted/30 p-2 rounded">
                  Stable roster: {rosterSize}
                  {rosterTarget !== undefined && ` of ~${rosterTarget}`} rikishi. Negotiation may
                  take 1-2 weeks.
                </p>
              )}

              {queuesAsTrainee && (
                <p
                  data-testid="trainee-queue-notice"
                  className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 p-2 rounded"
                >
                  Your stable's foreign slot is occupied. If {name} signs, he joins as a{" "}
                  <strong>trainee</strong> — he trains at half rate and cannot enter maezumo until
                  the slot opens.
                  {(traineeQueueDepth ?? 0) > 0 &&
                    ` ${traineeQueueDepth} trainee${traineeQueueDepth === 1 ? " is" : "s are"} already waiting.`}
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-6">
          <AlertDialogCancel>Withdraw</AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm({ offerType, interest })} className="gap-2">
            <Send className="h-3.5 w-3.5" />
            Submit Offer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
