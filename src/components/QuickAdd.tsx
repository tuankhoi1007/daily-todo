import { useEffect, useRef, useState, type FocusEvent } from "react";
import { dayChoices, dayLabel } from "../lib/date";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";

const OTHER_DAY = "other";

interface QuickAddProps {
  /** compact is the slimmer row inside the hover card. */
  variant?: "panel" | "compact";
  /** Defaults to adding straight into the task store. Resolves true once saved. */
  onAdd?: (title: string, date: string) => Promise<boolean>;
  /** True while the box is focused or holds text. */
  onActiveChange?: (active: boolean) => void;
}

export function QuickAdd({ variant = "panel", onAdd, onActiveChange }: QuickAddProps) {
  const add = useTaskStore((state) => state.add);
  const today = useTaskStore((state) => state.today);
  const focusAddTick = useUiStore((state) => state.focusAddTick);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [picking, setPicking] = useState(false);
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (variant !== "panel" || focusAddTick === 0) return;
    inputRef.current?.focus();
  }, [focusAddTick, variant]);

  // A chosen day that has gone by (past midnight) falls back to today.
  useEffect(() => {
    if (date < today) setDate(today);
  }, [date, today]);

  useEffect(() => {
    onActiveChange?.(focused || value.length > 0 || picking);
  }, [focused, value, picking, onActiveChange]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 1600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!picking) return;
    const picker = pickerRef.current;
    if (!picker) return;
    picker.focus();
    try {
      picker.showPicker?.();
    } catch {
      // The field itself stays usable when the calendar cannot pop up.
    }
  }, [picking]);

  const submit = async () => {
    const title = value.trim();
    if (!title) return;
    setValue("");
    inputRef.current?.focus();
    const saved = onAdd ? await onAdd(title, date) : Boolean(await add(title, date));
    if (saved && date !== today) setNotice(`Đã thêm vào ${dayLabel(date, today)}`);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setFocused(false);
  };

  const choices = dayChoices(today);
  if (!choices.includes(date)) choices.push(date);

  return (
    <div
      className={variant === "compact" ? "quick-add compact-add" : "quick-add"}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          inputRef.current?.focus();
        }
      }}
    >
      <span aria-hidden="true">+</span>
      <input
        ref={inputRef}
        value={value}
        placeholder={notice ?? (variant === "compact" ? "Thêm nhanh…" : "Thêm việc cần làm…")}
        aria-label="Thêm việc cần làm"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void submit();
          }
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            setValue("");
          }
        }}
      />
      {picking ? (
        <input
          ref={pickerRef}
          type="date"
          className="day-pick"
          min={today}
          defaultValue={date}
          aria-label="Chọn ngày"
          onChange={(event) => {
            const picked = event.target.value;
            if (picked && picked >= today) {
              setDate(picked);
              setPicking(false);
              inputRef.current?.focus();
            }
          }}
          onBlur={() => setPicking(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setPicking(false);
            }
          }}
        />
      ) : (
        <select
          className="day-pick"
          value={date}
          aria-label="Ngày làm"
          title="Ngày làm"
          data-later={date !== today}
          onChange={(event) => {
            if (event.target.value === OTHER_DAY) {
              setPicking(true);
              return;
            }
            setDate(event.target.value);
            inputRef.current?.focus();
          }}
        >
          {choices.map((day) => (
            <option key={day} value={day}>
              {dayLabel(day, today)}
            </option>
          ))}
          <option value={OTHER_DAY}>Ngày khác…</option>
        </select>
      )}
    </div>
  );
}
