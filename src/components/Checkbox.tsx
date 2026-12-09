import type { PointerEvent as ReactPointerEvent } from "react";
import { LiquidCheck } from "./effects/LiquidCheck";

export function Checkbox({
  done,
  animate,
  reduced,
  onToggle,
}: {
  done: boolean;
  animate: boolean;
  reduced: boolean;
  onToggle: (source: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className={reduced ? "check reduced" : "check"}
      data-done={done}
      data-animate={animate && done}
      aria-pressed={done}
      aria-label={done ? "Đánh dấu chưa xong" : "Đánh dấu đã xong"}
      onPointerDown={(event: ReactPointerEvent) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(event.currentTarget);
      }}
    >
      <LiquidCheck />
    </button>
  );
}
