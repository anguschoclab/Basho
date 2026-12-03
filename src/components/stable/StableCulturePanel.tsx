import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import type { StableCultureDTO } from "@/presenters/projections/cultureProjections";
import type { RitualPolicy } from "@/engine/types/uranai";

const OBSERVANCES: Array<[RitualPolicy["observance"], string]> = [
  ["skeptical", "Skeptical"],
  ["casual", "Casual"],
  ["respectful", "Respectful"],
  ["traditional", "Traditional"],
];

export function StableCulturePanel({
  projection,
  onSavePolicy,
  onScheduleObservance,
}: {
  projection: StableCultureDTO;
  onSavePolicy: (policy: RitualPolicy) => boolean;
  onScheduleObservance?: (observance: StableCultureDTO["upcomingObservances"][number]) => boolean;
}) {
  const [observance, setObservance] = useState<RitualPolicy["observance"]>(projection.policy?.observance ?? "casual");
  const [budget, setBudget] = useState(String(projection.policy?.weeklyBudgetYen ?? 250_000));
  const budgetYen = Number(budget);
  const budgetValid = Number.isFinite(budgetYen) && budgetYen >= 0;

  const save = () => {
    const accepted = onSavePolicy({ observance, weeklyBudgetYen: Math.round(budgetYen) });
    if (accepted) toast.success("Stable ritual policy updated");
    else toast.error("Ritual policy was rejected");
  };

  const schedule = (observance: StableCultureDTO["upcomingObservances"][number]) => {
    if (!onScheduleObservance) return;
    const accepted = onScheduleObservance(observance);
    if (accepted) toast.success(`${observance.title} scheduled`);
    else toast.error("Observance was rejected — check cooldowns, funds, and ritual budget.");
  };

  return (
    <Card className="paper">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-display font-black uppercase tracking-tight flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold" /> Fortune & Tradition
            </p>
            <p className="text-xs text-muted-foreground">
              {projection.dateLabel} · {projection.rokuyo.kind} ({projection.rokuyo.lunarLabel}) · next Taian {projection.nextTaianLabel}
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
            {projection.activeEffectCount} active observance{projection.activeEffectCount === 1 ? "" : "s"}
          </Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded border border-border/50 p-3 space-y-2">
            <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Daily horoscope</div>
            <div className="space-y-1 text-xs">
              {projection.horoscopeTop.map((row) => (
                <div key={row.sign} className="flex justify-between gap-2">
                  <span className="capitalize font-bold">#{row.rank} {row.sign}</span>
                  <span className="text-muted-foreground">{row.luckyColor} · {row.luckyItem}</span>
                </div>
              ))}
              {projection.horoscopeBottom && (
                <div className="pt-1 border-t border-border/40 flex justify-between gap-2 text-muted-foreground">
                  <span className="capitalize">#{projection.horoscopeBottom.rank} {projection.horoscopeBottom.sign}</span>
                  <span>lowest-ranked sign</span>
                </div>
              )}
            </div>
          </div>

          <div className="rounded border border-border/50 p-3 space-y-2">
            <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Stable ritual policy</div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                aria-label="Ritual observance"
                value={observance}
                onChange={(e) => setObservance(e.target.value as RitualPolicy["observance"])}
                className="bg-transparent border border-border rounded px-2 py-1"
              >
                {OBSERVANCES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <label className="flex items-center gap-1">
                <span className="text-muted-foreground">Weekly cap</span>
                <input
                  aria-label="Weekly cultural budget"
                  type="number"
                  min={0}
                  step={1000}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-28 bg-transparent border border-border rounded px-2 py-1"
                />
              </label>
              <Button size="sm" variant="outline" disabled={!budgetValid} onClick={save}>Save policy</Button>
            </div>
            {!projection.policy && <p className="text-[10px] text-muted-foreground">No policy saved yet; cultural spending is uncapped until one is set.</p>}
          </div>
        </div>


        {projection.yakudoshiWatch.length > 0 && (
          <div className="rounded border border-gold/30 bg-gold/5 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Yakudoshi watch</div>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              {projection.yakudoshiWatch.map((row) => (
                <Badge key={row.personId} variant="outline" className="font-bold">
                  {row.targetName} · {row.phase} · counted age {row.countedAge}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {projection.upcomingObservances.length > 0 && (
          <div className="rounded border border-border/50 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Seasonal calendar</div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {projection.upcomingObservances.slice(0, 6).map((observance) => (
                <div key={observance.id} className="text-xs rounded bg-muted/20 px-2 py-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">{observance.title}</span>
                    <span className="text-muted-foreground">{observance.dateLabel}</span>
                  </div>
                  <div className="text-muted-foreground line-clamp-2">{observance.description}</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-gold/80">
                      suggested: {observance.recommendedRitual}
                    </span>
                    {observance.targetPersonId && onScheduleObservance && (
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={() => schedule(observance)}>
                        Schedule
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {projection.aishoClimate.pairCount > 0 && (
          <div className="rounded border border-border/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Stable aishō climate</div>
              <Badge variant="outline" className="text-[10px] uppercase tracking-widest">{projection.aishoClimate.climate}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{projection.aishoClimate.summary}</p>
            <div className="flex flex-wrap gap-1.5">
              {projection.aishoClimate.notablePairs.map((pair) => (
                <Badge key={`${pair.personAId}:${pair.personBId}`} variant="outline" className="text-[10px] font-bold" title={pair.note}>
                  {pair.targetAName} × {pair.targetBName}: {pair.band}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {(projection.scheduled.length > 0 || projection.recentReadings.length > 0) && (
          <div className="grid gap-3 md:grid-cols-2">
            {projection.scheduled.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Scheduled observances</div>
                {projection.scheduled.slice(0, 4).map((action) => (
                  <div key={action.id} className="text-xs flex justify-between gap-2">
                    <span>{action.targetName} · {action.eventKind}</span>
                    <span className="text-muted-foreground">{action.dateLabel}</span>
                  </div>
                ))}
              </div>
            )}
            {projection.recentReadings.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Reading history</div>
                {projection.recentReadings.slice(0, 5).map((reading) => (
                  <div key={reading.actionKey} className="text-xs rounded bg-muted/20 px-2 py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{reading.targetName}</span>
                      <span className="text-muted-foreground">{reading.dateLabel}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>{reading.headline}</span>
                      <Badge variant="outline" className="text-[9px] uppercase tracking-wider">{reading.sentiment}</Badge>
                      {reading.fortune && <Badge variant="outline" className="text-[9px] uppercase tracking-wider">{reading.fortune}</Badge>}
                    </div>
                    <div className="mt-1 text-muted-foreground line-clamp-2">{reading.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
