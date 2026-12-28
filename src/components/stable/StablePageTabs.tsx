/**
 * StablePageTabs.tsx
 *
 * Tab content sections of StablePage — roster grid with mentor
 * assignment, stable health panel, tsukebito attendants, and youth academy.
 */

import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { TabsContent } from "@/components/ui/tabs";
import { TooltipWrap } from "@/components/ui/tooltip-wrap";
import { AlertTriangle, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";
import { StableHealthPanel } from "@/components/stable/StableHealthPanel";
import { StableCulturePanel } from "@/components/stable/StableCulturePanel";
import { projectStableCulture } from "@/presenters/projections/cultureProjections";
import { StableFormChart } from "@/components/stable/StableFormChart";
import { StableLeagueChart } from "@/components/stable/StableLeagueChart";
import { StableStatsTable } from "@/components/stable/StableStatsTable";
import {
  projectHeyaData,
  projectStableBashoForm,
  projectStableLeague,
} from "@/presenters/projections/heyaProjections";
import { MentorAssignmentPanel } from "@/components/training/MentorAssignmentPanel";
import { TsukebitoPanel } from "@/components/training/TsukebitoPanel";
import { YouthAcademyPanel } from "@/components/recruitment/YouthAcademyPanel";
import { projectTsukebito } from "@/presenters/projections/tsukebitoProjections";
import { projectYouthAcademy } from "@/presenters/projections/youthAcademyProjections";
import { LOYALTY_BAND_META } from "@/components/stable/loyaltyBandMeta";
import type { WorldState } from "@/presenters/uiDigest";
import type { projectRikishi } from "@/presenters/rikishi/index";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import { evaluatePlayerFounding } from "@/presenters/reads";
import { FOUNDING_SEED_FUNDS, FOUNDING_FOLLOWER_MAX } from "@/constants/engine/economic";
import { activationKeyHandler } from "@/lib/a11y";

type RikishiDTO = ReturnType<typeof projectRikishi>;

/** Roster grid with per-rikishi mentor assignment panels. */
export function RosterTab({
  world,
  heya,
  rikishiList,
  rawRoster,
}: {
  world: WorldState;
  heya: Heya;
  rikishiList: RikishiDTO[];
  rawRoster: Rikishi[];
}) {
  const navigate = useNavigate();
  const { assignMentor, removeMentor } = useGame();

  return (
    <TabsContent value="roster" className="space-y-4">
      {rikishiList.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Empty Roster"
          description="Your stable has no rikishi yet."
          action={{
            label: "Visit Dashboard to Recruit",
            onClick: () => navigate({ to: "/dashboard" }),
            variant: "outline",
          }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rikishiList.map((r) => {
            const isHighRisk = !r.isInjured && (r.condition < 40 || r.fatigue > 70);
            return (
              <TooltipWrap
                key={r.id}
                content={`View detailed statistics and career history for ${r.shikona}`}
                side="top"
              >
                <Card
                  role="button"
                  tabIndex={0}
                  aria-label={`View ${r.shikona}`}
                  className="paper hover:border-primary transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() =>
                    navigate({ to: "/rikishi/$rikishiId", params: { rikishiId: r.id } })
                  }
                  onKeyDown={activationKeyHandler(
                    () => navigate({ to: "/rikishi/$rikishiId", params: { rikishiId: r.id } }),
                    { selfOnly: true }
                  )}
                >
                  <CardContent className="p-4 flex justify-between items-center">
                    <div className="flex items-center gap-3 min-w-0">
                      <SumoAvatar avatar={r.avatar} size="sm" fallback={r.shikona} />
                      <div className="min-w-0">
                        <div className="font-bold flex items-center gap-1.5">
                          {r.shikona}
                          {r.isInjured && (
                            <TooltipWrap content={r.injurySummary ?? "Injured"} side="top">
                              <Badge
                                variant="destructive"
                                className="text-[10px] px-1.5 h-4 cursor-help"
                              >
                                INJURED
                              </Badge>
                            </TooltipWrap>
                          )}
                          {r.isTrainee && (
                            <TooltipWrap
                              content="Foreign-slot trainee — awaiting registration; trains but cannot yet enter maezumo"
                              side="top"
                            >
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 h-4 cursor-help"
                              >
                                TRAINEE
                              </Badge>
                            </TooltipWrap>
                          )}
                          {isHighRisk && (
                            <TooltipWrap
                              content="High injury risk — low condition or elevated fatigue"
                              side="top"
                            >
                              <AlertTriangle className="h-3.5 w-3.5 text-gold cursor-help shrink-0" />
                            </TooltipWrap>
                          )}
                          {r.loyaltyBand && r.loyaltyBand !== "loyal" && (
                            <TooltipWrap
                              content={`Weekly disposition: ${LOYALTY_BAND_META[r.loyaltyBand].label}`}
                              side="top"
                            >
                              <Badge
                                variant={LOYALTY_BAND_META[r.loyaltyBand].badgeVariant}
                                className="text-[10px] px-1.5 h-4 cursor-help"
                              >
                                {LOYALTY_BAND_META[r.loyaltyBand].label}
                              </Badge>
                            </TooltipWrap>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground uppercase">
                          {r.rankLabel}
                          {r.rankNumber && r.rankNumber > 0 ? ` #${r.rankNumber}` : ""}
                          {r.side ? ` ${r.side === "east" ? "E" : "W"}` : ""}
                        </div>
                      </div>
                    </div>
                    <Badge variant="secondary">
                      {r.currentBashoWins}-{r.currentBashoLosses}
                    </Badge>
                  </CardContent>
                  {world && heya && (
                    <CardContent
                      className="p-4 pt-0"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <MentorAssignmentPanel
                        apprenticeId={r.id}
                        mentorId={r.mentorId}
                        roster={rawRoster}
                        currentYear={world.year}
                        onAssignMentor={(mentorId) => assignMentor(mentorId, r.id)}
                        onRemoveMentor={() => removeMentor(r.id)}
                      />
                    </CardContent>
                  )}
                </Card>
              </TooltipWrap>
            );
          })}
        </div>
      )}
    </TabsContent>
  );
}

/** Stable health panel for the viewed heya. */
export function HeyaTab({ world, heya }: { world: WorldState; heya: Heya }) {
  const data = projectHeyaData(world, heya.id);
  const sendCommand = useGameStore((s) => s.sendCommand);
  if (!data) return null;
  return (
    <TabsContent value="heya" className="space-y-4">
      {heya.id === world.playerHeyaId && (
        <StableCulturePanel
          projection={projectStableCulture(world, heya.id)}
          onSavePolicy={(policy) =>
            sendCommand({ type: "SET_RITUAL_POLICY", heyaId: heya.id, policy })
          }
          onScheduleObservance={(observance) =>
            observance.targetPersonId
              ? sendCommand({
                  type: "SCHEDULE_CULTURAL_EVENT",
                  heyaId: heya.id,
                  targetPersonId: observance.targetPersonId,
                  eventKind: observance.recommendedEventKind,
                  date: observance.date,
                })
              : false
          }
        />
      )}
      <StableHealthPanel
        heya={heya}
        oyakata={data.oyakata ?? null}
        oyakataQuirks={data.oyakataQuirks}
        oyakataTraits={data.oyakataTraits ?? null}
        custodyHostName={data.custodyHostName}
      />
      {heya.id === world.playerHeyaId && <FoundBranchSection world={world} />}
    </TabsContent>
  );
}

/** Dokuritsu branching — the master leaves to open a new stable and the
 *  player goes with it. Parent bankrolls the seed; the JSA seats a
 *  caretaker on the old chair. One-way action, so it asks first. */
function FoundBranchSection({ world }: { world: WorldState }) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  const [confirming, setConfirming] = useState(false);
  const eligibility = evaluatePlayerFounding(world);

  return (
    <Card className="paper">
      <CardContent className="p-4 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-display font-black uppercase tracking-tight">
            Found a Branch Stable
          </p>
          <p className="text-xs text-muted-foreground max-w-md">
            Your master leaves this stable to open a new heya under your control — taking up to{" "}
            {FOUNDING_FOLLOWER_MAX} unsalaried deshi and the {FOUNDING_SEED_FUNDS.toLocaleString()}{" "}
            seed from this stable's funds. The JSA seats a caretaker here.
          </p>
          {!eligibility.canFound && (
            <p className="text-[10px] font-bold uppercase tracking-widest text-destructive">
              {eligibility.reason === "insufficient_funds"
                ? "Stable funds cannot cover the founding seed"
                : eligibility.reason === "sanctioned"
                  ? "A sanctioned stable cannot charter a branch"
                  : eligibility.reason === "league_full"
                    ? "The association is at its stable-count limit"
                    : "Founding is not currently available"}
            </p>
          )}
        </div>
        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="outline" disabled={!eligibility.canFound}>
              Found Stable
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Found a branch stable?</AlertDialogTitle>
              <AlertDialogDescription>
                You will leave this stable and take over the new heya. Up to {FOUNDING_FOLLOWER_MAX}{" "}
                of your unsalaried deshi follow you; the old stable pays the seed and gets a JSA
                caretaker master. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => sendCommand({ type: "PLAYER_FOUND_STABLE" })}>
                Found the stable
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

/** Basho form, league comparison, and per-rikishi stats for the viewed heya. */
export function PerformanceTab({
  world,
  heya,
  rikishiList,
}: {
  world: WorldState;
  heya: Heya;
  rikishiList: RikishiDTO[];
}) {
  const bashoFormData = useMemo(() => projectStableBashoForm(world, heya.id), [world, heya.id]);
  const stableLeague = useMemo(() => projectStableLeague(world), [world]);
  return (
    <TabsContent value="performance">
      <div className="space-y-6">
        <StableFormChart data={bashoFormData} />
        <StableLeagueChart data={stableLeague} highlightHeyaId={heya.id} />
        <StableStatsTable rikishiList={rikishiList} />
      </div>
    </TabsContent>
  );
}

/** Tsukebito attendant assignments. */
export function AttendantsTab({ world, heya }: { world: WorldState; heya: Heya }) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  return (
    <TabsContent value="attendants" className="space-y-4">
      <TsukebitoPanel
        projection={projectTsukebito(world, heya.id)}
        onSet={(seniorId, juniorId) =>
          sendCommand({ type: "SET_TSUKEBITO", seniorId, tsukebitoIds: [juniorId] })
        }
        onClear={(seniorId, juniorId) => {
          // SET_TSUKEBITO only appends and early-returns if the junior is
          // already present, so dispatching it with the remaining list is a
          // no-op and never removes anyone. Dispatch REMOVE_TSUKEBITO instead,
          // which calls clearTsukebito(seniorId, juniorId) for the one junior.
          sendCommand({ type: "REMOVE_TSUKEBITO", seniorId, juniorId });
        }}
      />
    </TabsContent>
  );
}

/** Youth academy build/invest/promote panel. */
export function AcademyTab({ world, heya }: { world: WorldState; heya: Heya }) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  return (
    <TabsContent value="academy" className="space-y-4">
      <YouthAcademyPanel
        projection={projectYouthAcademy(world, heya.id)}
        cash={heya.funds}
        onBuild={() => sendCommand({ type: "BUILD_YOUTH_ACADEMY", heyaId: heya.id })}
        onUpgrade={() => sendCommand({ type: "UPGRADE_YOUTH_ACADEMY", heyaId: heya.id })}
        onInvest={(amount) => sendCommand({ type: "INVEST_ACADEMY", heyaId: heya.id, amount })}
        onHireStaff={(role) => sendCommand({ type: "HIRE_ACADEMY_STAFF", heyaId: heya.id, role })}
        onPromote={(prospectId) =>
          sendCommand({ type: "PROMOTE_INTAKE", heyaId: heya.id, prospectId })
        }
      />
    </TabsContent>
  );
}
