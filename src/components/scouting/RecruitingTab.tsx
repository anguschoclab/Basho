// RecruitingTab.tsx — talent scouting and signing
// Sections live in ./RecruitingTabSections.tsx; state in useRecruitingState.

import { Binoculars } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/ui/EmptyState";
import type { CandidateDigestEntry } from "@/presenters/projections/boutProjections";
import { useRecruitingState } from "@/hooks/useRecruitingState";
import {
  PoolSelector,
  QuotaFilterRow,
  CandidateCard,
  RecruitingDialogs,
} from "@/components/scouting/RecruitingTabSections";

export function RecruitingTab({ playerHeyaId }: { playerHeyaId: string | null }) {
  const state = useRecruitingState(playerHeyaId);

  return (
    <div className="space-y-4">
      <PoolSelector state={state} />
      <QuotaFilterRow state={state} />

      <ScrollArea className="h-[550px]">
        <div className="space-y-3 pr-2">
          {state.digest.candidates.map((c: CandidateDigestEntry) => (
            <CandidateCard key={c.candidateId} c={c} state={state} />
          ))}

          {state.digest.candidates.length === 0 && (
            <EmptyState
              icon={Binoculars}
              title="No visible prospects in this pool yet."
              description='Use "Scout Pool" to reveal hidden prospects.'
            />
          )}
        </div>
      </ScrollArea>

      <RecruitingDialogs state={state} />
    </div>
  );
}
