import { getCurrentWindow } from "@tauri-apps/api/window";
import type { PointerEvent as ReactPointerEvent } from "react";
import { markDragging } from "./windowController";

export function beginWindowDrag(event: ReactPointerEvent, onClick?: () => void): void {
  if (event.button !== 0) return;
  const target = event.target;
  if (target instanceof Element && target.closest("button, a, input, textarea")) return;
  const startX = event.screenX;
  const startY = event.screenY;
  let dragged = false;
  const move = (ev: PointerEvent) => {
    if (dragged) return;
    if (Math.abs(ev.screenX - startX) > 4 || Math.abs(ev.screenY - startY) > 4) {
      dragged = true;
      markDragging();
      void getCurrentWindow().startDragging();
    }
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (!dragged) onClick?.();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}
