// useAutosaveIndicator.ts — Listens for autosave events and exposes a transient status
import { useState, useEffect } from "react";

/** Type representing autosave status. */
type AutosaveStatus = "idle" | "saving" | "done";

// Simple global event bus for autosave signals
const listeners = new Set<(status: AutosaveStatus) => void>();

/**
 * Broadcasts an autosave status transition to subscribed indicators.
 */
export function signalAutosave(status: AutosaveStatus) {
  listeners.forEach((fn) => fn(status));
}

/** Subscribes to autosave status transitions for display in the UI. */
export function useAutosaveIndicator() {
  const [status, setStatus] = useState<AutosaveStatus>("idle");

  useEffect(() => {
    const handler = (s: AutosaveStatus) => setStatus(s);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return status;
}
