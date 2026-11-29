// InjuryRecoveryPage.tsx — Dedicated health & welfare management screen
import { useCallback, useMemo, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { STABLE_TABS } from "@/constants/ui/navigation";
import { PageHeader } from "@/components/layout/page-shell/index";
import { useGame } from "@/state/game/useGame";
import { InjuryRecoveryPanel } from "@/components/training/InjuryRecoveryPanel";
import { WelfarePanel } from "@/components/stable/WelfarePanel";
import { projectMedicalUIDigest } from "@/presenters/uiDigest";
import { InjuryRiskHeatmap } from "@/components/training/InjuryRiskHeatmap";
import type { DietRegimen } from "@/engine/types/economy";
import type { Rikishi } from "@/engine/types/rikishi";
import { resolveRegistryLabel } from "@/presenters/uiUtilities";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import { BardEngine } from "@/presenters/engineAccess";
import { SeededRNG } from "@/presenters/engineAccess";
import { getHeyaRoster } from "@/presenters/engineAccess";
import { useDomainsReady } from "@/hooks/useDomainsReady";

/** Bard-resolved injury summary line for a roster row, or undefined when healthy. */
function injurySummaryFor(r: Rikishi, rng: SeededRNG): string | undefined {
  // W AA16 — a diagnosed serious illness isn't an injuryStatus but must
  // still flag the row; weeks-remaining is unknown (progression-gated), so
  // the WEEKS slot carries the illness type instead.
  if (r.seriousIllness) {
    return BardEngine.resolve(rng, "ui.labels.injury.summary_format", {
      SEV: r.seriousIllness.terminal ? "Terminal" : "Diagnosed",
      LOC: "",
      WEEKS: r.seriousIllness.type,
    }).text;
  }
  if (!r.injured || !r.injuryStatus) return undefined;
  const loc = r.injuryStatus.location ? ` ${r.injuryStatus.location}` : "";
  // InjurySeverity is "minor" | "moderate" | "serious" | "none" — map to BardEngine key
  const rawSev = r.injuryStatus.severity as string;
  const sevKey = rawSev === "minor" ? "minor" : rawSev === "serious" ? "severe" : "moderate";
  const sevLabel = BardEngine.resolve(rng, `ui.labels.injury.severity.${sevKey}`).text;
  const weeks = r.injuryWeeksRemaining?.toString() ?? "?";
  return BardEngine.resolve(rng, "ui.labels.injury.summary_format", {
    SEV: sevLabel,
    LOC: loc,
    WEEKS: weeks,
  }).text;
}

/** injury recovery page. */
export default function InjuryRecoveryPage() {
  const navigate = useNavigate();
  const { state, setHeyaDiet } = useGame();
  const domainsReady = useDomainsReady();

  useEffect(() => {
    if (!state.world) navigate({ to: "/main-menu", replace: true });
  }, [state.world, navigate]);
  const digest = useMemo(
    () => (state.world ? projectMedicalUIDigest(state.world) : null),
    [state.world]
  );

  const rikishiList = useMemo(() => {
    if (!state.world || !state.playerHeyaId || !domainsReady) return [];
    const world = state.world;
    const rng = world.rng || new SeededRNG(world.seed || "medical_heatmap");
    return getHeyaRoster(world, state.playerHeyaId)
      .filter((r) => !r.isRetired)
      .map((r) => ({
        id: r.id,
        shikona: r.shikona,
        rankLabel: resolveRegistryLabel("ranks", r.rank),
        isInjured: r.injured || r.seriousIllness !== undefined,
        condition: r.condition ?? 100,
        fatigue: r.fatigue ?? 0,
        injurySummary: injurySummaryFor(r, rng),
        avatar: resolveAvatar({
          id: r.id,
          stored: r.avatarConfig,
          nationality: r.nationality,
          ...rikishiStageInput(r, world.year),
        }),
      }));
  }, [state.world, state.playerHeyaId, domainsReady]);

  const handleSetDiet = useCallback(
    (diet: DietRegimen) => {
      if (!state.playerHeyaId) return;
      setHeyaDiet(state.playerHeyaId, diet);
    },
    [state.playerHeyaId, setHeyaDiet]
  );

  if (!digest) {
    return null;
  }

  if (!domainsReady) {
    return (
      <AppLayout pageTitle="Performance Center" subNavTabs={STABLE_TABS} activeSubTab="medical">
        <div className="flex items-center justify-center py-20" data-testid="domains-loading">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout pageTitle="Performance Center" subNavTabs={STABLE_TABS} activeSubTab="medical">
      <title>Performance Center — {digest.heyaName} | Basho</title>

      <div className="space-y-8">
        <PageHeader
          eyebrow="MY STABLE"
          title="Performance Center"
          lede="Monitor and manage injured wrestlers. Better recovery facilities speed healing."
        />
        <div className="lg:col-span-2 space-y-6">
          <InjuryRiskHeatmap rikishiList={rikishiList} />
          <InjuryRecoveryPanel digest={digest} />
        </div>

        <div className="space-y-6">
          <WelfarePanel digest={digest} onSetDiet={handleSetDiet} />
        </div>
      </div>
    </AppLayout>
  );
}
