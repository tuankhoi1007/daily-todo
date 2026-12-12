import { forwardRef } from "react";
import { fromDatetimeLocal, presetDeadline, toDatetimeLocal } from "../lib/deadline";

export const DeadlinePicks = forwardRef<
  HTMLDivElement,
  {
    value: string | null;
    onPick: (iso: string, source: "preset" | "custom") => void;
    onClear?: () => void;
    onDismiss?: () => void;
  }
>(function DeadlinePicks({ value, onPick, onClear, onDismiss }, ref) {
  return (
    <div
      ref={ref}
      className="deadline-picks"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onDismiss?.();
      }}
    >
      <button type="button" onClick={() => onPick(presetDeadline("hour"), "preset")}>
        1 giờ nữa
      </button>
      <button type="button" onClick={() => onPick(presetDeadline("tonight"), "preset")}>
        Cuối hôm nay
      </button>
      <button type="button" onClick={() => onPick(presetDeadline("morning"), "preset")}>
        Sáng mai
      </button>
      <label className="deadline-custom">
        Tự chọn
        <input
          type="datetime-local"
          aria-label="Chọn ngày giờ hạn"
          value={value ? toDatetimeLocal(value) : ""}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const next = fromDatetimeLocal(event.target.value);
            if (next) onPick(next, "custom");
          }}
        />
      </label>
      {value && onClear && (
        <button type="button" onClick={onClear}>
          Bỏ hạn
        </button>
      )}
    </div>
  );
});
