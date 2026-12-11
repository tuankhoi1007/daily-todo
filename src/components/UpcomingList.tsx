import { useState } from "react";
import { dayLabel } from "../lib/date";
import { useTaskStore } from "../store/useTaskStore";

/** Tasks planned for later days. Each one joins today's list on its day. */
export function UpcomingList() {
  const upcoming = useTaskStore((state) => state.upcoming);
  const today = useTaskStore((state) => state.today);
  const moveToToday = useTaskStore((state) => state.moveToToday);
  const remove = useTaskStore((state) => state.remove);
  const [open, setOpen] = useState(true);
  const [fullId, setFullId] = useState<string | null>(null);
  if (upcoming.length === 0) return null;

  return (
    <>
      <button type="button" className="group-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Thu gọn" : "Hiện"} sắp tới · {upcoming.length}
      </button>
      {open &&
        upcoming.map((task) => (
          <div
            key={task.id}
            className={fullId === task.id ? "card upcoming-row full" : "card upcoming-row"}
            onClick={() => setFullId(fullId === task.id ? null : task.id)}
          >
            <span className="day-chip">{dayLabel(task.date, today)}</span>
            <span className="task-title" title={fullId === task.id ? undefined : task.title}>
              {task.title}
            </span>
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
          </div>
        ))}
    </>
  );
}
