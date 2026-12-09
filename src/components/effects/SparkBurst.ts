import confetti from "canvas-confetti";

export function sparkFrom(element: HTMLElement, colors: [string, string]): void {
  const rect = element.getBoundingClientRect();
  void confetti({
    particleCount: 14,
    spread: 60,
    scalar: 0.6,
    startVelocity: 18,
    gravity: 0.9,
    ticks: 70,
    disableForReducedMotion: true,
    origin: {
      x: (rect.left + rect.width / 2) / window.innerWidth,
      y: (rect.top + rect.height / 2) / window.innerHeight,
    },
    colors,
  });
}

export function celebratePanel(colors: [string, string]): void {
  void confetti({
    particleCount: 80,
    spread: 75,
    scalar: 0.8,
    origin: { x: 0.5, y: 0.35 },
    disableForReducedMotion: true,
    colors: [...colors, "#ffffff"],
  });
}
