import { create } from "zustand";
import type { Phase, View } from "../types";

interface UiState {
  phase: Phase;
  view: View;
  historyDate: string | null;
  selectedId: string | null;
  editingId: string | null;
  openTaskId: string | null;
  /** Tasks frozen into the hover card so ticked rows stay put until it closes. */
  compactIds: string[];
  focusAddTick: number;
  /** Extra hover-card pixels while the add box is choosing a deadline. */
  compactExtra: number;
  ready: boolean;
  bootError: string | null;
  startupMs: number | null;
  allDoneFlash: boolean;
  reducedMotion: boolean;
  guideStep: number;
  setPhase: (phase: Phase) => void;
  setView: (view: View) => void;
  setHistoryDate: (date: string | null) => void;
  setSelectedId: (id: string | null) => void;
  setEditingId: (id: string | null) => void;
  setOpenTaskId: (id: string | null) => void;
  setCompactIds: (ids: string[]) => void;
  requestAddFocus: () => void;
  setCompactExtra: (extra: number) => void;
  setReady: (startupMs: number | null) => void;
  setBootError: (message: string) => void;
  setReducedMotion: (reduced: boolean) => void;
  setGuideStep: (step: number) => void;
  flashAllDone: () => void;
}

let flashTimer = 0;

export const useUiStore = create<UiState>((set, get) => ({
  phase: "edge",
  view: "today",
  historyDate: null,
  selectedId: null,
  editingId: null,
  openTaskId: null,
  compactIds: [],
  focusAddTick: 0,
  compactExtra: 0,
  ready: false,
  bootError: null,
  startupMs: null,
  allDoneFlash: false,
  reducedMotion: false,
  guideStep: 0,
  setPhase: (phase) => set({ phase }),
  setView: (view) => set({ view, historyDate: view === "history" ? get().historyDate : null }),
  setHistoryDate: (historyDate) => set({ historyDate }),
  setSelectedId: (selectedId) => set({ selectedId }),
  setEditingId: (editingId) => set({ editingId }),
  setOpenTaskId: (openTaskId) => set({ openTaskId }),
  setCompactIds: (compactIds) => set({ compactIds }),
  requestAddFocus: () => set({ focusAddTick: get().focusAddTick + 1, view: "today" }),
  setCompactExtra: (compactExtra) => set({ compactExtra }),
  setReady: (startupMs) => set({ ready: true, startupMs }),
  setBootError: (bootError) => set({ bootError, ready: true }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setGuideStep: (guideStep) => set({ guideStep }),
  flashAllDone: () => {
    window.clearTimeout(flashTimer);
    set({ allDoneFlash: true });
    flashTimer = window.setTimeout(() => set({ allDoneFlash: false }), 700);
  },
}));
