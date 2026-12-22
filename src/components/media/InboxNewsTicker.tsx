/**
 * InboxNewsTicker.tsx
 * ===================
 * A persistent, unobtrusive ticker for minor drama and engine updates.
 */

import { useGame } from "@/state/game/useGame";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MentionText } from "@/components/shared/MentionText";
import { resolveDigestItemText } from "@/presenters/eventText";

export function InboxNewsTicker() {
  const { digest } = useGame();
  if (!digest || !digest.sections) return null;

  // Flatten all items from all sections for the ticker
  const allItems = digest.sections.flatMap((s) =>
    s.items.map((i) => ({ ...i, sectionTitle: s.title }))
  );

  if (allItems.length === 0) return null;

  return (
    <div className="w-full bg-background/80 border-b h-10 flex items-center overflow-hidden px-4">
      <div className="flex-shrink-0 mr-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">
        Latest News
      </div>
      <div className="flex gap-8 animate-marquee whitespace-nowrap">
        {allItems.map((item, idx) => {
          const itemText = resolveDigestItemText(item);
          return (
          <div key={`${item.id}-${idx}`} className="flex items-center gap-2 text-sm">
            <Badge
              variant="outline"
              className={cn(
                "text-[10px] h-4",
                item.kind === "injury"
                  ? "border-destructive text-destructive"
                  : item.kind === "economy"
                    ? "border-gold text-gold"
                    : "border-muted-foreground"
              )}
            >
              {item.sectionTitle}
            </Badge>
            <MentionText text={itemText.title} className="font-semibold" />
            {itemText.detail && (
              <>
                <span className="text-muted-foreground">— </span>
                <MentionText text={itemText.detail} className="text-muted-foreground" />
              </>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
}
