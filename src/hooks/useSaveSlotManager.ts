import { useState, useCallback } from "react";
import type { SaveSlotInfo } from "@/engine/persistence/saveload";
import type { BashoName } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import { BASHO_CALENDAR } from "@/presenters/uiDigest";
import { deleteSave, importSave } from "@/presenters/actions";
import { toast } from "@/hooks/use-toast";

export interface UseSaveSlotManagerProps {
  getSaveSlots: () => SaveSlotInfo[];
  loadFromSlot: (slotName: string) => boolean;
  loadFromAutosave: () => boolean;
  hasAutosave: () => boolean;
  onLoadSuccess: () => void;
  /** Loads an imported world verbatim. Required — there is deliberately no
   *  createWorld fallback: regenerating from the seed would silently discard
   *  the imported save's progress (V9-B01). */
  loadWorldDirect: (world: WorldState) => void;
}

export function useSaveSlotManager({
  getSaveSlots,
  loadFromSlot,
  loadFromAutosave,
  hasAutosave,
  onLoadSuccess,
  loadWorldDirect,
}: UseSaveSlotManagerProps) {
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  // Initial slot listing loads lazily at mount — the original re-loaded in a
  // mount effect (post-paint, flagged by the compiler). refreshSlots below
  // still re-reads after import/delete mutations.
  const [saveSlots, setSaveSlots] = useState<SaveSlotInfo[]>(() => {
    try {
      return typeof getSaveSlots === "function" ? getSaveSlots() : [];
    } catch {
      return [];
    }
  });
  const [isImporting, setIsImporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const refreshSlots = useCallback(() => {
    try {
      if (typeof getSaveSlots === "function") setSaveSlots(getSaveSlots());
      else setSaveSlots([]);
    } catch {
      setSaveSlots([]);
    }
  }, [getSaveSlots]);

  const canContinue = hasAutosave() || saveSlots.length > 0;

  const handleContinue = () => {
    if (hasAutosave()) {
      // Only navigate on success — a rejected/corrupt load must not
      // strand the player in a game with no world.
      if (loadFromAutosave()) onLoadSuccess();
      return;
    }
    if (saveSlots.length > 0) setShowLoadDialog(true);
  };

  const handleLoadSlot = (slotName: string) => {
    if (loadFromSlot(slotName)) {
      setShowLoadDialog(false);
      onLoadSuccess();
    }
  };

  const handleDeleteSlot = (slotName: string) => {
    setConfirmDelete(slotName);
  };

  const handleImportSave = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const importedWorld = await importSave(file);
      if (importedWorld) {
        loadWorldDirect(importedWorld);
        onLoadSuccess();
      }
    } catch (err) {
      toast({
        title: "Import Failed",
        description: err instanceof Error ? err.message : "Could not import save file.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
      e.target.value = "";
    }
  };

  const getBashoDisplay = (bashoName?: BashoName) => {
    if (!bashoName) return "";
    const info = BASHO_CALENDAR[bashoName];
    return info ? `${info.nameEn}` : String(bashoName);
  };

  const confirmDeleteAction = () => {
    if (confirmDelete) {
      deleteSave(confirmDelete);
      refreshSlots();
      setConfirmDelete(null);
    }
  };

  return {
    showLoadDialog,
    setShowLoadDialog,
    saveSlots,
    isImporting,
    confirmDelete,
    setConfirmDelete,
    canContinue,
    handleContinue,
    handleLoadSlot,
    handleDeleteSlot,
    handleImportSave,
    getBashoDisplay,
    confirmDeleteAction,
  };
}
