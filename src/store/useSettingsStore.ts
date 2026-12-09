import { create } from "zustand";
import { saveSettings } from "../db/settingsRepo";
import { DEFAULT_SETTINGS } from "../lib/settings";
import type { Settings } from "../types";

interface SettingsState {
  settings: Settings;
  replace: (settings: Settings) => void;
  update: (partial: Partial<Settings>) => Promise<void>;
}

let saveQueue: Promise<void> = Promise.resolve();

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  replace: (settings) => set({ settings }),
  update: async (partial) => {
    const settings = { ...get().settings, ...partial };
    set({ settings });
    saveQueue = saveQueue.catch(() => undefined).then(() => saveSettings(settings));
    await saveQueue;
  },
}));
