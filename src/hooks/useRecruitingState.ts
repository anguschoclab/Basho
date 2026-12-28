/**
 * useRecruitingState.ts
 *
 * RecruitingTab state & command handlers — pool/scope filters,
 * candidate selection, signing flow, and scouting commands.
 */

import { useMemo, useState } from "react";
import { useGame } from "@/state/game/useGame";
import { useToast } from "@/hooks/use-toast";
import { useGameStore } from "@/state/stores/gameStore";
import { projectRecruitmentUIDigest } from "@/presenters/uiDigest";
import { FOREIGN_RIKISHI_LIMIT_PER_HEYA } from "@/presenters/constants";
import { getHeyaForeignUsage, getHeyaRoster } from "@/presenters/reads";
import { makePlayerSignChance } from "@/presenters/projections/signChanceProjection";
import type { CandidateDigestEntry } from "@/presenters/projections/boutProjections";
import { compareBy, type SortDirection } from "@/lib/sortUtils";
import { toKeyedMap } from "@/presenters/utils";

export function useRecruitingState(playerHeyaId: string | null) {
  const { state } = useGame();
  const { sendCommand } = useGameStore();
  const world = state.world;
  const { toast } = useToast();
  const [activePool, setActivePool] = useState<"high_school" | "university" | "foreign">(
    "high_school"
  );
  const [citizensOnly, setCitizensOnly] = useState(false);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [sortKey, setSortKey] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<SortDirection>("asc");

  const [signingCandidate, setSigningCandidate] = useState<CandidateDigestEntry | null>(null);

  const digest = useMemo(() => {
    if (!world) return { candidates: [] };
    const d = projectRecruitmentUIDigest(world, activePool);
    if (citizensOnly) {
      d.candidates = d.candidates.filter(
        (c: CandidateDigestEntry) => c.nationality === "Japan" || c.nationality === "Japanese"
      );
    }
    const accessor: Record<string, (c: CandidateDigestEntry) => string | number | undefined> = {
      name: (c) => c.name,
      age: (c) => c.age,
      potential: (c) => c.perceivedSeed,
      scoutLevel: (c) => c.scoutLevel,
    };
    const fn = accessor[sortKey];
    if (fn) {
      d.candidates = [...d.candidates].sort((a, b) => compareBy(a, b, fn, sortOrder));
    }
    return d;
  }, [world, activePool, citizensOnly, sortKey, sortOrder]);

  const foreignUsage = useMemo(() => {
    if (!world || !playerHeyaId) return 0;
    const rikishi = getHeyaRoster(world, playerHeyaId);
    return getHeyaForeignUsage(rikishi, world.year);
  }, [world, playerHeyaId]);

  // W AB5/DF2 — trainees waiting for the foreign slot to open. Surfaced so
  // the offer flow can preview queueing instead of implying a hard block.
  const traineeCount = useMemo(() => {
    if (!world || !playerHeyaId) return 0;
    return getHeyaRoster(world, playerHeyaId).filter((r) => r.isTrainee === true).length;
  }, [world, playerHeyaId]);

  const limitReached = foreignUsage >= FOREIGN_RIKISHI_LIMIT_PER_HEYA;

  const { handleScoutPool, handleScoutCandidate, handleOfferClick, handleConfirmSigning } =
    useRecruitingCommands({
      world,
      sendCommand,
      toast,
      activePool,
      playerHeyaId,
      signingCandidate,
      setSigningCandidate,
    });

  const toggleSelection = (id: string) => {
    setSelectedCandidates((prev) =>
      prev.includes(id)
        ? prev.filter((i) => i !== id)
        : prev.length < 2
          ? [...prev, id]
          : [prev[1], id]
    );
  };

  const candidateById = useMemo(
    () => toKeyedMap(digest.candidates, (c) => c.candidateId),
    [digest.candidates]
  );

  const comparisonPair = useMemo(() => {
    if (selectedCandidates.length < 2) return null;
    const a = candidateById.get(selectedCandidates[0]);
    const b = candidateById.get(selectedCandidates[1]);
    if (!a || !b) return null;
    return { a, b };
  }, [selectedCandidates, candidateById]);

  const playerHeya = playerHeyaId ? world?.heyas?.get(playerHeyaId) : null;
  const signChanceFor = usePlayerSignChance(world, playerHeya);

  return {
    world,
    activePool,
    setActivePool,
    citizensOnly,
    setCitizensOnly,
    selectedCandidates,
    showCompare,
    setShowCompare,
    setSortKey,
    setSortOrder,
    signingCandidate,
    setSigningCandidate,
    digest,
    foreignUsage,
    traineeCount,
    limitReached,
    handleScoutPool,
    handleScoutCandidate,
    handleOfferClick,
    handleConfirmSigning,
    toggleSelection,
    comparisonPair,
    playerHeya,
    signChanceFor,
  };
}

/** P4 — player-side sign-chance context: the same model the engine uses to
 *  resolve suitors (prestige + best-scout negotiation + dormitory hook). */
function usePlayerSignChance(
  world: ReturnType<typeof useGame>["state"]["world"],
  playerHeya: import("@/engine/types/heya").Heya | null | undefined
) {
  const signChanceBase = useMemo(
    () => (world ? makePlayerSignChance(world, playerHeya) : null),
    [world, playerHeya]
  );
  return useMemo(
    () =>
      signChanceBase
        ? (c: CandidateDigestEntry) => signChanceBase(c.competingSuitors?.length ?? 0)
        : null,
    [signChanceBase]
  );
}

/** Scouting + signing command handlers for the recruiting tab. */
function useRecruitingCommands({
  world,
  sendCommand,
  toast,
  activePool,
  playerHeyaId,
  signingCandidate,
  setSigningCandidate,
}: {
  world: ReturnType<typeof useGame>["state"]["world"];
  sendCommand: (command: import("@/engine/worker/types").EngineCommand) => boolean;
  toast: ReturnType<typeof useToast>["toast"];
  activePool: "high_school" | "university" | "foreign";
  playerHeyaId: string | null;
  signingCandidate: CandidateDigestEntry | null;
  setSigningCandidate: (c: CandidateDigestEntry | null) => void;
}) {
  const handleScoutPool = () => {
    if (!world) return;
    sendCommand({ type: "SCOUT_POOL", pool: activePool, revealCount: 2 });
    toast({ title: "Scouting initiated", description: "Dispatching scouts to the pool..." });
  };

  const handleScoutCandidate = (candidateId: string) => {
    if (!world) return;
    sendCommand({ type: "SCOUT_CANDIDATE", candidateId, effort: 1 });
    toast({
      title: "Scout report requested",
      description: "Gathering a deeper scout report on this prospect...",
    });
  };

  const handleOfferClick = (candidate: CandidateDigestEntry) => setSigningCandidate(candidate);

  const handleConfirmSigning = (offer: {
    offerType: "standard" | "aggressive";
    interest: "low" | "medium" | "high" | "all_in";
  }) => {
    if (!world || !playerHeyaId || !signingCandidate) return;
    sendCommand({
      type: "OFFER_CONTRACT",
      candidateId: signingCandidate.candidateId,
      heyaId: playerHeyaId,
      offerType: offer.offerType,
      interest: offer.interest,
    });
    toast({
      title: "Offer submitted",
      description: "Decision pending — the prospect is considering offers.",
    });
    setSigningCandidate(null);
  };

  return { handleScoutPool, handleScoutCandidate, handleOfferClick, handleConfirmSigning };
}
