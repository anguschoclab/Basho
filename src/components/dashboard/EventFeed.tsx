/**
 * EventFeed.tsx
 * ============
 * Real-time event feed for dashboard showing Global Cup and other game events.
 */

import React, { useMemo, useState, useCallback } from "react";
import {
  Trophy,
  Bell,
  TrendingUp,
  AlertTriangle,
  Info,
  ShieldAlert,
  Zap,
  Target,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { useGame } from "@/state/game/useGame";
import { useEventReadStore } from "@/state/stores/eventReadStore";
import { BaseWidget } from "@/components/dashboard/BaseWidget";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { EngineEvent, EventImportance } from "@/engine/types/events";
import { scanRecentEvents } from "@/presenters/selectors";
import { resolveEventText } from "@/presenters/eventText";
import { MentionText } from "@/components/shared/MentionText";
import { EventDetailDialog } from "@/components/shared/EventDetailDialog";
import { activationKeyHandler } from "@/lib/a11y";

interface EventFeedProps {
  maxEvents?: number;
  filterTypes?: string[];
  minImportance?: EventImportance;
}

const importanceStyles: Record<EventImportance, string> = {
  minor: "opacity-60",
  notable: "bg-card/20",
  major: "border-l-2 border-gold pl-2 bg-gold/5",
  headline: "border-l-2 border-destructive pl-2 bg-destructive/20",
};

const typeIcons: Record<string, React.ReactNode> = {
  GLOBAL_CUP: <Trophy className="w-4 h-4 text-gold" />,
  BASHO_STATUS: <TrendingUp className="w-4 h-4 text-primary" />,
  FINANCIAL_ALERT: <AlertTriangle className="w-4 h-4 text-destructive" />,
  NPC_MANAGER_DECISION: <Target className="w-4 h-4 text-accent" />,
  GOVERNANCE_RULING: <ShieldAlert className="w-4 h-4 text-gold" />,
  RIVALRY_HEAT_SPIKE: <Zap className="w-4 h-4 text-warning" />,
  STRATEGY_SHIFT: <TrendingUp className="w-4 h-4 text-success" />,
  DECISION_RESOLVED: <CheckCircle2 className="w-4 h-4 text-success" />,
  DECISION_AUTO_RESOLVED: <CheckCircle2 className="w-4 h-4 text-success" />,
  WORLD_META_EVOLUTION: <Sparkles className="w-4 h-4 text-accent" />,
  default: <Info className="w-4 h-4 text-muted-foreground" />,
};

function formatEventTime(event: EngineEvent): string {
  return `Year ${event.year}, Week ${event.week}`;
}

const EventFeedItem = React.memo(
  ({ event, onSelect }: { event: EngineEvent; onSelect: (e: EngineEvent) => void }) => {
    const Icon = typeIcons[event.type] || typeIcons.default;
    const importanceClass = importanceStyles[event.importance] || importanceStyles.notable;
    const { title, summary } = resolveEventText(event);

    return (
      <div
        className={`flex gap-3 p-2 rounded hover:bg-card/50 transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${importanceClass}`}
        role="button"
        aria-label={title}
        tabIndex={0}
        onClick={() => onSelect(event)}
        onKeyDown={activationKeyHandler(() => onSelect(event))}
      >
        <div className="mt-0.5 flex-shrink-0">{Icon}</div>
        <div className="flex-1 min-w-0">
          <MentionText
            text={title}
            className="text-sm font-medium text-muted-foreground truncate block"
          />
          <MentionText
            text={summary}
            className="text-xs text-muted-foreground line-clamp-2"
          />
          <p className="text-xs text-muted-foreground mt-1">{formatEventTime(event)}</p>
        </div>
      </div>
    );
  },
  (prev, next) => prev.event.id === next.event.id && prev.onSelect === next.onSelect
);

export function EventFeed({ maxEvents = 10, filterTypes, minImportance }: EventFeedProps) {
  const { state } = useGame();
  const world = state.world;
  const [selectedEvent, setSelectedEvent] = useState<EngineEvent | null>(null);
  const markRead = useEventReadStore((s) => s.markRead);
  const handleSelect = useCallback(
    (e: EngineEvent) => {
      markRead(e.id);
      setSelectedEvent(e);
    },
    [markRead]
  );

  const events = useMemo(
    () =>
      scanRecentEvents(world?.narrative.events?.log, {
        types: filterTypes,
        minImportance,
        limit: maxEvents,
      }),
    [world?.narrative.events?.log, maxEvents, filterTypes, minImportance]
  );

  return (
    <BaseWidget title="Event Feed" icon={Bell}>
      <ScrollArea className="max-h-[400px]">
        <div className="space-y-2 pr-3">
          {events.length === 0 ? (
            <EmptyState icon={Bell} title="No recent events" compact />
          ) : (
            events.map((event: EngineEvent) => (
              <EventFeedItem key={event.id} event={event} onSelect={handleSelect} />
            ))
          )}
        </div>
      </ScrollArea>
      <EventDetailDialog
        event={selectedEvent}
        isOpen={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </BaseWidget>
  );
}

export function GlobalCupEventFeed() {
  return <EventFeed filterTypes={["GLOBAL_CUP"]} maxEvents={5} />;
}
