/**
 * BanzukeReveal.tsx
 * ==================
 * Dramatic reveal sequence for the new Banzuke.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

import type { BanzukeRevealEntry } from "@/presenters/projections/recapBanzukeRevealProjections";
import { RevealEntryCard } from "@/components/banzuke/BanzukeRevealSections";

type RevealEntry = BanzukeRevealEntry;

const EMPTY_ENTRIES: RevealEntry[] = [];

export function BanzukeReveal({
  onComplete,
  entries: entriesProp,
}: {
  onComplete: () => void;
  entries?: RevealEntry[];
}) {
  const [currentIndex, setCurrentIndex] = useState(-1);
  // The entries prop is used directly — the original copied it into state in
  // an effect, which added no semantics (the effect re-ran on every prop
  // identity change anyway) and tripped the compiler's set-state-in-effect
  // rule. Module-level empty array keeps the fallback identity stable.
  const entries = entriesProp ?? EMPTY_ENTRIES;

  useEffect(() => {
    if (entries.length === 0) {
      // No real rank changes to reveal — complete rather than fabricate.
      const timer = setTimeout(onComplete, 500);
      return () => clearTimeout(timer);
    }

    // Initial delay
    const timer = setTimeout(() => setCurrentIndex(0), 1000);
    return () => clearTimeout(timer);
  }, [entries, onComplete]);

  useEffect(() => {
    if (currentIndex >= 0 && currentIndex < entries.length) {
      const timer = setTimeout(() => setCurrentIndex((prev) => prev + 1), 800);
      return () => clearTimeout(timer);
    } else if (currentIndex >= entries.length && entries.length > 0) {
      const timer = setTimeout(onComplete, 2000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [currentIndex, entries.length, onComplete]);

  return (
    <div className="fixed inset-0 z-[100] bg-scrim/90 flex flex-col items-center justify-center p-6 text-on-scrim overflow-hidden">
      <motion.h1
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-4xl font-black mb-12 tracking-tighter uppercase text-gold"
      >
        New Banzuke Announcement
      </motion.h1>

      <div className="w-full max-w-2xl space-y-4">
        <AnimatePresence>
          {entries.slice(0, currentIndex + 1).map((entry, idx) => (
            <RevealEntryCard key={entry.id} entry={entry} isCurrent={idx === currentIndex} />
          ))}
        </AnimatePresence>
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="mt-12 text-xs text-muted-foreground animate-pulse"
      >
        Waiting for Council of Elders to finalize...
      </motion.div>
    </div>
  );
}
