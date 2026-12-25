import { useLayoutEffect, useRef, useState } from "react";
import { dayLabel } from "../lib/date";
import { deadlineChip } from "../lib/deadline";
import { UPCOMING_MIN, upcomingPreview } from "../lib/preview";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { DeadlineMark } from "./DeadlineMark";
import { DeadlinePicks } from "./DeadlinePicks";

/** Tasks planned for later days. Each one joins today's list on its day. */
export function UpcomingList() {
  const upcoming = useTaskStore((state) => state.upcoming);
  const today = useTaskStore((state) => state.today);
  const moveToToday = useTaskStore((state) => state.moveToToday);
  const remove = useTaskStore((state) => state.remove);
  const setDeadline = useTaskStore((state) => state.setDeadline);
  const deadlineStyle = useSettingsStore((state) => state.settings.deadlineStyle);
  // Anything that changes the height of today's list changes the room left here.
  useTaskStore((state) => state.tasks);
  useSettingsStore((state) => state.settings.doneCollapsed);
  useUiStore((state) => state.openTaskId);
  const headRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState(UPCOMING_MIN);
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  const [fullId, setFullId] = useState<string | null>(null);
  const [deadlineId, setDeadlineId] = useState<string | null>(null);

  // Fills the panel instead of leaving a blank area under "Xem thêm".
  useLayoutEffect(() => {
    const head = headRef.current;
    const list = head?.parentElement;
    if (!head || !list) return;
    const measure = () => {
      const top = head.offsetTop - list.offsetTop + head.offsetHeight;
      setPreview(upcomingPreview(useTaskStore.getState().upcoming, list.clientHeight - top - 6));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    // Today's rows can settle a frame later, as when a task's detail closes.
    for (let row = head.previousElementSibling; row; row = row.previousElementSibling) observer.observe(row);
    return () => observer.disconnect();
  });

  if (upcoming.length === 0) return null;
  const shown = all ? upcoming : upcoming.slice(0, preview);

  return (
    <>
      <div className="group-head" ref={headRef}>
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
      {open && upcoming.length > preview && (
        <button type="button" className="text-btn more-btn" onClick={() => setAll(!all)}>
          {all ? "Ẩn bớt" : `Xem thêm ${upcoming.length - shown.length} việc`}
        </button>
      )}
    </>
  );
}
