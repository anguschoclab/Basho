/**
 * WeightJourneysSection.tsx
 *
 * Weight-journey card grid for TrainingPage — only rendered when at least
 * one roster member has an active journey.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import { WeightJourneyCard } from "@/components/training/WeightJourneyCard";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";

export function WeightJourneysSection({
  rikishiList,
  currentYear = DEFAULT_START_YEAR,
}: {
  rikishiList: Rikishi[];
  currentYear?: number;
}) {
  if (!rikishiList.some((r) => r.weightJourney)) return null;
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold tracking-tight uppercase">Weight Journeys</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rikishiList
          .filter((r) => r.weightJourney)
          .map((r) => (
            <WeightJourneyCard
              key={r.id}
              rikishiId={r.id}
              journey={r.weightJourney}
              shikona={r.shikona}
              avatar={resolveAvatar({
                id: r.id,
                stored: r.avatarConfig,
                nationality: r.nationality,
                ...rikishiStageInput(r, currentYear),
              })}
            />
          ))}
      </div>
    </div>
  );
}
