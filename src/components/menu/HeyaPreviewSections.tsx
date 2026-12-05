/**
 * HeyaPreviewSections.tsx
 *
 * Section components for the HeyaPreview dossier dialog — hero header,
 * stats row, roster list, and footer actions.
 */

import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Star, ArrowRight, User, Info, Trophy, MapPin, Building } from "lucide-react";
import type { Heya } from "@/engine/types/heya";
import { RANK_HIERARCHY } from "@/presenters/constants";
import { StableName } from "@/components/shared/ClickableName";
import { RikishiAvatarLink, RikishiLink } from "@/components/shared/RikishiEntityLink";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { HEYA_STATS } from "@/constants/ui/heyaPreview";

import type { STATURE_CONFIG } from "@/components/menu/statureConfig";

type StatureConfig = (typeof STATURE_CONFIG)[keyof typeof STATURE_CONFIG];
export type RosterEntry = { rikishi: UIRikishi; age: number };

/** Hero header — dossier badges, stable name, established mark. */
export function PreviewHero({ heya, config }: { heya: Heya; config: StatureConfig }) {
  return (
    <div className="bg-primary pt-6 pb-4 px-6 relative overflow-hidden text-primary-foreground shrink-0">
      <div className="absolute top-0 right-0 p-6 opacity-10 font-display text-7xl font-black pointer-events-none uppercase">
        {heya.name}
      </div>

      <div className="flex items-start justify-between relative z-10">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className="text-[10px] uppercase font-black bg-card text-primary tracking-widest px-2"
            >
              Official Dossier
            </Badge>
            <Badge className={`${config.color} border-0 font-bold h-5`}>{config.label}</Badge>
          </div>
          <h2 className="text-3xl font-display font-black tracking-tight">
            <StableName id={heya.id} name={heya.name} /> Stable
          </h2>
          {heya.nameJa && <p className="text-lg font-display opacity-80">{heya.nameJa}</p>}
        </div>
        <div className="flex flex-col items-end text-right">
          <div className="h-12 w-12 bg-foreground/10 rounded-full flex items-center justify-center border border-foreground/20">
            <Building className="h-6 w-6" />
          </div>
          {heya.foundedYear != null && (
            <div className="mt-2 text-[10px] uppercase font-bold tracking-widest opacity-60">
              Established {heya.foundedYear}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Stats row — prestige, roster size, top rank (driven by HEYA_STATS). */
export function PreviewStats({
  config,
  roster,
  sekitoriCount,
}: {
  config: StatureConfig;
  roster: RosterEntry[];
  sekitoriCount: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-4">
      {HEYA_STATS.map((stat, i) => {
        const value = stat.value(config, roster, sekitoriCount);
        const sub = stat.sub(config, roster);
        return (
          <div
            key={i}
            className="p-3 bg-muted/40 rounded-lg border border-border/50 group hover:border-primary/30 transition-colors"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1 group-hover:text-primary">
              {i === 0 && <Trophy className="h-4 w-4" />}
              {i === 1 && <User className="h-4 w-4" />}
              {i === 2 && <Star className="h-4 w-4 text-gold" />}
              {stat.label}
            </div>
            <div className="text-xl font-mono font-black tabular-nums">{value}</div>
            <div className="text-[10px] uppercase font-bold text-muted-foreground/60">{sub}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Single roster row — avatar initial, name, origin/age, rank. */
function RosterRow({
  entry,
  index,
  onSelect,
}: {
  entry: RosterEntry;
  index: number;
  onSelect: (rikishi: UIRikishi) => void;
}) {
  const r = entry;
  const rankInfo = RANK_HIERARCHY[r.rikishi.rank as keyof typeof RANK_HIERARCHY];
  const isSekitori = !!rankInfo?.isSekitori;
  const rankLabel = rankInfo?.nameJa ?? String(r.rikishi.rank ?? "");

  return (
    <div
      className={`flex items-center justify-between p-3 rounded-lg border transition-all animate-in slide-in-from-left-2 duration-300 fill-mode-both`}
      style={{ animationDelay: `${index * 30}ms` }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <RikishiAvatarLink
          id={r.rikishi.id}
          name={r.rikishi.shikona}
          avatar={r.rikishi.avatar}
          size="sm"
          fallback={r.rikishi.shikona}
          avatarClassName={isSekitori ? "ring-2 ring-primary/40" : ""}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <RikishiLink
              id={r.rikishi.id}
              name={r.rikishi.shikona}
              className={`font-display font-black truncate ${isSekitori ? "text-primary" : "text-foreground"}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[10px] uppercase font-black"
              aria-label={`View ${r.rikishi.shikona} dossier`}
              onClick={() => onSelect(r.rikishi)}
            >
              Dossier
            </Button>
            {isSekitori && (
              <Badge className="bg-gold/20 text-gold-foreground border-gold/30 text-[10px] h-4 font-black">
                SEKITORI
              </Badge>
            )}
          </div>
          <div className="text-[10px] uppercase font-bold text-muted-foreground/70 tracking-widest flex items-center gap-1">
            <MapPin className="h-2 w-2" /> {r.rikishi.origin || "—"} • {r.age} yrs{" "}
            <span className="opacity-40">({r.rikishi.ageDescriptor})</span>
          </div>
        </div>
      </div>

      <div className="text-right">
        <div className="text-xs font-display font-black uppercase">
          {rankLabel}{" "}
          <span className="opacity-40">{r.rikishi.rankNumber > 0 ? r.rikishi.rankNumber : ""}</span>
        </div>
        <div className="text-[10px] font-bold text-muted-foreground uppercase">
          {r.rikishi.side || "—"} Division
        </div>
      </div>
    </div>
  );
}

/** Scrollable active-roster list with record count + empty state. */
export function PreviewRoster({
  roster,
  onSelect,
}: {
  roster: RosterEntry[];
  onSelect: (rikishi: UIRikishi) => void;
}) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between mb-2 shrink-0">
        <h3 className="font-display font-bold text-base uppercase tracking-tight flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" /> Active Roster
        </h3>
        <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-widest px-2">
          {roster.length} Records
        </Badge>
      </div>

      <ScrollArea className="flex-1 pr-2">
        <div className="space-y-2">
          {roster.map((r, idx) => (
            <RosterRow key={r.rikishi.id} entry={r} index={idx} onSelect={onSelect} />
          ))}
          {roster.length === 0 && (
            <div className="py-20 text-center space-y-2 opacity-50">
              <div className="text-4xl text-muted-foreground animate-pulse">?</div>
              <p className="text-sm font-display italic">
                No active rikishi found in the stable records.
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

/** Footer actions — return / inaugurate. */
export function PreviewFooter({
  heyaId,
  onClose,
  onConfirm,
}: {
  heyaId: string;
  onClose: () => void;
  onConfirm: (heyaId: string) => void;
}) {
  return (
    <DialogFooter className="pt-3 border-t gap-3 shrink-0">
      <Button
        variant="ghost"
        className="font-bold uppercase tracking-widest text-muted-foreground h-10"
        onClick={onClose}
      >
        Return
      </Button>
      <Button
        className="gap-2 h-10 px-6 font-display font-black uppercase tracking-widest shadow-xl hover:scale-105 transition-transform"
        onClick={() => {
          onConfirm(heyaId);
          onClose();
        }}
      >
        Inaugurate
        <ArrowRight className="w-4 h-4" />
      </Button>
    </DialogFooter>
  );
}
