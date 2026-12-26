import type { Settings, Surface, ThemeMode } from "../types";

export function applyTheme(theme: ThemeMode): void {
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function applyAccent(settings: Pick<Settings, "accentFrom" | "accentTo">): void {
  document.documentElement.style.setProperty("--accent-from", settings.accentFrom);
  document.documentElement.style.setProperty("--accent-to", settings.accentTo);
}

export function applySurface(surface: Surface): void {
  document.documentElement.dataset.surface = surface;
}

/** Liquid Glass is the macOS look; Windows keeps the frosted Glass look. */
export function applyLook(mac: boolean): void {
  document.documentElement.dataset.look = mac ? "liquid" : "glass";
}

export function watchSystemTheme(getTheme: () => ThemeMode, onApplied?: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    applyTheme(getTheme());
    onApplied?.();
  };
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function accentColors(): [string, string] {
  const style = getComputedStyle(document.documentElement);
  return [
    style.getPropertyValue("--accent-from").trim() || "#7C5CFF",
    style.getPropertyValue("--accent-to").trim() || "#4FD1FF",
  ];
}
