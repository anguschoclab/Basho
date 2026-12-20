import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { usePlayerHeya } from "@/hooks/usePlayerHeya";
import { useGame } from "@/state/game/useGame";
import { calculateHeyaWeeklyFinances } from "@/presenters/reads";
import { FINANCES_RUNWAY_CONFIG } from "@/constants/ui/finances";

export function useFinancesData() {
  const navigate = useNavigate();
  const { heya } = usePlayerHeya();
  const { state } = useGame();
  const world = state.world;

  const config = useMemo(() => {
    if (!heya) return FINANCES_RUNWAY_CONFIG.comfortable;
    const band = (heya as { runwayBand?: string }).runwayBand || "comfortable";
    return FINANCES_RUNWAY_CONFIG[band] ?? FINANCES_RUNWAY_CONFIG.comfortable;
  }, [heya]);

  const finances = useMemo(() => {
    if (!heya || !world) return null;
    return calculateHeyaWeeklyFinances(heya, world);
  }, [heya, world]);

  const history = useMemo(() => {
    const base = heya?.funds ?? 0;
    // No ledger records past balances — only the current value is real.
    // Do not backcast synthetic history; render only recorded Now plus the
    // clearly marked forward projection.
    if (!heya || !world || !finances) {
      // Without the canonical weekly breakdown there is no honest basis for
      // projection — keep the forward points flat at the recorded balance
      // rather than inventing financial inputs.
      return [
        { name: "Now", value: base, projected: false },
        { name: "W+1", value: base, projected: true },
        { name: "W+2", value: base, projected: true },
      ];
    }
    // W+1 is the canonical weekly model's own next-funds result, including
    // the debt floor. W+2 re-evaluates the same canonical model against the
    // hypothetical heya whose funds are W+1 — never a hand-coded linear
    // recurrence — so nonlinear behavior (discretionary cutoffs, the debt
    // floor) is preserved, and negative balances project honestly.
    const w1 = finances.nextFunds;
    const w2 = calculateHeyaWeeklyFinances({ ...heya, funds: w1 }, world).nextFunds;
    return [
      { name: "Now", value: base, projected: false },
      { name: "W+1", value: w1, projected: true },
      { name: "W+2", value: w2, projected: true },
    ];
  }, [heya, world, finances]);

  const headerAction = useMemo(
    () => ({
      label: "Deep Dive",
      onClick: () => navigate({ to: "/office/finances" }),
      tooltip: "Analyze stable financial health and project future runway",
    }),
    [navigate]
  );

  return { heya, config, finances, history, headerAction };
}
