import type { CompletionEffect, SinkTint } from "../types";

const celebrating = new Set<string>();

/** Survives the card moving from the open list into the done list. */
export function markCelebrating(id: string): void {
  celebrating.add(id);
  window.setTimeout(() => celebrating.delete(id), 900);
}

export function isCelebrating(id: string): boolean {
  return celebrating.has(id);
}

export function taskSurface(
  effect: CompletionEffect,
  sinkTint: SinkTint,
  done: boolean,
  celebrate: boolean,
): string[] {
  const flow = effect === "glowslide";
  return [
    flow && done ? (sinkTint === "plain" ? "sunk-plain" : "sunk-color") : "",
    celebrate && flow ? "flash-task" : "",
    celebrate && (effect === "liquid" || effect === "spark") ? "bounce" : "",
  ].filter((name) => name.length > 0);
}
