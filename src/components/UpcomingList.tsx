import { useState } from "react";
import { dayLabel } from "../lib/date";
import { deadlineChip } from "../lib/deadline";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { DeadlineMark } from "./DeadlineMark";
import { DeadlinePicks } from "./DeadlinePicks";

/** Rows shown before "Xem thêm", so a long plan does not bury today's list. */
const UPCOMING_PREVIEW = 5;

/** Tasks planned for later days. Each one joins today's list on its day. */
export function UpcomingList() {
  const upcoming = useTaskStore((state) => state.upcoming);
  const today = useTaskStore((state) => state.today);
  const moveToToday = useTaskStore((state) => state.moveToToday);
  const remove = useTaskStore((state) => state.remove);
  const setDeadline = useTaskStore((state) => state.setDeadline);
  const deadlineStyle = useSettingsStore((state) => state.settings.deadlineStyle);
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  const [fullId, setFullId] = useState<string | null>(null);
  const [deadlineId, setDeadlineId] = useState<string | null>(null);
  if (upcoming.length === 0) return null;
  const shown = all ? upcoming : upcoming.slice(0, UPCOMING_PREVIEW);

  return (
    <>
      <div className="group-head">
        <span>Sắp tới · {upcoming.length}</span>
        <button type="button" className="chip-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Thu gọn" : "Hiện"}
        </button>
      </div>
      {open &&
        shown.map((task) => (
          <div
            key={task.id}
            className={["card", "upcoming-row", fullId === task.id ? "full" : "", deadlineId === task.id ? "picking" : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => setFullId(fullId === task.id ? null : task.id)}
          >
            <span className="day-chip">{dayLabel(task.date, today)}</span>
            {task.deadlineAt && (
              <span className="mark-slot">
                <DeadlineMark style={deadlineStyle} deadlineAt={task.deadlineAt} taskTitle={task.title} size={15} />
              </span>
            )}
            <span className="task-title" title={fullId === task.id ? undefined : task.title}>
              {task.title}
            </span>
            <button
              type="button"
              className="day-pick deadline-toggle"
              data-later={task.deadlineAt ? "true" : "false"}
              aria-pressed={deadlineId === task.id}
              aria-label={task.deadlineAt ? `Đổi hạn ${task.title}` : `Thêm hạn cho ${task.title}`}
              onClick={(event) => {
                event.stopPropagation();
                setDeadlineId(deadlineId === task.id ? null : task.id);
              }}
            >
              {task.deadlineAt ? deadlineChip(task.deadlineAt) : "Hạn"}
            </button>
            <button
              type="button"
              className="text-btn"
              title="Chuyển việc này sang hôm nay"
              onClick={(event) => {
                event.stopPropagation();
                void moveToToday(task.id);
              }}
            >
              Làm hôm nay
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`Xóa ${task.title}`}
              title="Xóa"
              onClick={(event) => {
                event.stopPropagation();
                remove(task.id);
              }}
            >
              ×
            </button>
            {deadlineId === task.id && (
              <DeadlinePicks
                value={task.deadlineAt}
                onPick={(iso, source) => {
                  void setDeadline(task.id, iso);
                  if (source === "preset") setDeadlineId(null);
                }}
                onClear={() => {
                  void setDeadline(task.id, null);
                  setDeadlineId(null);
                }}
                onDismiss={() => setDeadlineId(null)}
              />
            )}
          </div>
        ))}
      {open && upcoming.length > UPCOMING_PREVIEW && (
        <button type="button" className="text-btn more-btn" onClick={() => setAll(!all)}>
          {all ? "Ẩn bớt" : `Xem thêm ${upcoming.length - shown.length} việc`}
        </button>
      )}
    </>
  );
}
