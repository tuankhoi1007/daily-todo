import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { dayChoices, dayLabel, formatStamp } from "../lib/date";
import { deadlineChip } from "../lib/deadline";
import { COMPACT_PICK_EXTRA } from "../lib/layout";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { refitDock } from "../windows/actions";
import { DeadlinePicks } from "./DeadlinePicks";
import { IconDown } from "./icons";

const OTHER_DAY = "other";

interface QuickAddProps {
  /** compact is the slimmer row inside the hover card. */
  variant?: "panel" | "compact";
  /** Defaults to adding straight into the task store. Resolves true once saved. */
  onAdd?: (title: string, date: string, deadlineAt: string | null) => Promise<boolean>;
  /** True while the box is focused or holds text. */
  onActiveChange?: (active: boolean) => void;
}

export function QuickAdd({ variant = "panel", onAdd, onActiveChange }: QuickAddProps) {
  const add = useTaskStore((state) => state.add);
  const today = useTaskStore((state) => state.today);
  const focusAddTick = useUiStore((state) => state.focusAddTick);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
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
    onActiveChange?.(focused || value.length > 0 || picking || deadlineOpen || deadline !== null);
  }, [focused, value, picking, deadlineOpen, deadline, onActiveChange]);

  useEffect(() => {
    if (variant !== "compact") return;
    const extra = deadlineOpen ? COMPACT_PICK_EXTRA : 0;
    if (useUiStore.getState().compactExtra === extra) return;
    useUiStore.getState().setCompactExtra(extra);
    void refitDock();
  }, [deadlineOpen, variant]);

  useEffect(() => {
    if (variant !== "compact") return;
    return () => {
      if (useUiStore.getState().compactExtra !== 0) useUiStore.getState().setCompactExtra(0);
    };
  }, [variant]);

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
    const chosen = deadline;
    setValue("");
    setDeadlineOpen(false);
    if (variant === "compact") useUiStore.getState().setCompactExtra(0);
    inputRef.current?.focus();
    const saved = onAdd ? await onAdd(title, date, chosen) : Boolean(await add(title, date, chosen));
    if (!saved) {
      setValue(title);
      return;
    }
    setDeadline(null);
    if (chosen && date !== today) setNotice(`Đã thêm · hạn ${formatStamp(chosen)}`);
    else if (date !== today) setNotice(`Đã thêm vào ${dayLabel(date, today)}`);
    else if (chosen) setNotice(`Đã thêm, hạn ${formatStamp(chosen)}`);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setFocused(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && deadlineOpen) {
      event.preventDefault();
      event.stopPropagation();
      setDeadlineOpen(false);
      inputRef.current?.focus();
    }
  };

  const choices = dayChoices(today);
  if (!choices.includes(date)) choices.push(date);

  return (
    <div
      className={variant === "compact" ? "quick-add compact-add" : "quick-add"}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          inputRef.current?.focus();
        }
      }}
    >
      <div className="quick-add-row">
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
            if (event.key === "Escape") {
              if (deadlineOpen) {
                event.preventDefault();
                event.stopPropagation();
                setDeadlineOpen(false);
                return;
              }
              if (value) {
                event.preventDefault();
                event.stopPropagation();
                setValue("");
              }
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
          <span className="day-pick-wrap">
          <select
            className="day-pick"
            value={date}
            style={{ width: `calc(${dayLabel(date, today).length}ch + 26px)` }}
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
          <IconDown />
          </span>
        )}
        <button
          type="button"
          className="day-pick deadline-toggle"
          data-later={deadline ? "true" : "false"}
          aria-pressed={deadlineOpen}
          aria-label={deadline ? `Hạn ${formatStamp(deadline)}. Bấm để đổi` : "Thêm hạn cho việc mới"}
          onClick={() => setDeadlineOpen((open) => !open)}
        >
          {deadline ? deadlineChip(deadline) : "Hạn"}
        </button>
      </div>
      {deadlineOpen && (
        <DeadlinePicks
          value={deadline}
          onPick={(iso, source) => {
            setDeadline(iso);
            if (source === "preset") {
              setDeadlineOpen(false);
              inputRef.current?.focus();
            }
          }}
          onClear={() => {
            setDeadline(null);
            setDeadlineOpen(false);
            inputRef.current?.focus();
          }}
          onDismiss={() => {
            setDeadlineOpen(false);
            inputRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
