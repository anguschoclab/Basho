/**
 * RivalStablesPage — shows all NPC rival stables with their oyakata profiles.
 *
 * Surfaces NPC_MANAGER_DECISION events so the player can see what rival
 * oyakata are doing — their archetypes, focus areas, and recent decisions.
 */
import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingPanel } from "@/components/ui/LoadingPanel";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users } from "lucide-react";
import { useGame } from "@/state/game/useGame";
import { projectNPCAgentActivity } from "@/presenters/projections/npcAgentProjections";
import { projectRivalStables } from "@/presenters/projections/rivalStablesProjections";
import type { RivalStableDTO } from "@/presenters/projections/rivalStablesProjections";
import { RivalOyakataCard } from "@/components/governance/RivalOyakataCard";
import { OyakataProfileDrawer } from "@/components/governance/OyakataProfileDrawer";
import { NPCAgentFeed } from "@/components/npc/NPCAgentFeed";
import { activationKeyHandler } from "@/lib/a11y";

export default function RivalStablesPage() {
  const { state } = useGame();
  const world = state.world;
  const [selectedRival, setSelectedRival] = useState<RivalStableDTO | null>(null);

  if (!world) {
    return (
      <AppLayout pageTitle="Rival Stables">
        <title>Rival Stables — Basho</title>
        <LoadingPanel title="Loading Rival Stables" description="Surveying the sumo world..." />
      </AppLayout>
    );
  }

  const npcProjection = projectNPCAgentActivity(world);
  const projection = projectRivalStables(
    world,
    npcProjection.decisions,
    npcProjection.decisionsByHeya
  );

  return (
    <AppLayout pageTitle="Rival Stables">
      <title>Rival Stables — Basho</title>

      <div className="space-y-4 p-4" data-testid="rival-stables-page">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Rival Oyakata ({projection.rivals.length})</h2>
        </div>

        {projection.rivals.length === 0 ? (
          <p className="text-sm text-muted-foreground">No rival stables found in this world.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {projection.rivals.map((rival) => (
              <div
                key={rival.heyaId}
                onClick={() => setSelectedRival(rival)}
                className="cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background rounded"
                role="button"
                tabIndex={0}
                onKeyDown={activationKeyHandler(() => setSelectedRival(rival))}
              >
                <RivalOyakataCard
                  heyaId={rival.heyaId}
                  heyaName={rival.heyaName}
                  ichimon={rival.ichimon}
                  legacyTier={rival.legacyTier}
                  decisions={rival.recentDecisions}
                  scouted={rival.scouted}
                  archetypeLabel={rival.archetypeLabel}
                  mood={rival.mood}
                  tenureSummary={rival.tenureSummary}
                  factionPosture={rival.factionPosture}
                  planId={rival.planId}
                  oyakataAvatar={rival.oyakataAvatar}
                />
              </div>
            ))}
          </div>
        )}

        <div className="pt-4">
          <h3 className="text-sm font-medium mb-2">Recent NPC Activity Feed</h3>
          <ScrollArea className="h-[300px] rounded border border-border/30">
            <NPCAgentFeed projection={npcProjection} />
          </ScrollArea>
        </div>

        <OyakataProfileDrawer
          open={selectedRival !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedRival(null);
          }}
          rival={selectedRival}
        />
      </div>
    </AppLayout>
  );
}
