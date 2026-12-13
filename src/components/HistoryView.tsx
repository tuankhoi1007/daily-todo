import { Fragment, useEffect } from "react";
import { DndContext } from "@dnd-kit/core";
import { formatViDate } from "../lib/date";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { IconChevron } from "./icons";
import { TaskItem } from "./TaskItem";

export function HistoryView() {
  const historyDate = useUiStore((state) => state.historyDate);
  const setHistoryDate = useUiStore((state) => state.setHistoryDate);
  const history = useTaskStore((state) => state.history);
  const historyTasks = useTaskStore((state) => state.historyTasks);
  const loadHistory = useTaskStore((state) => state.loadHistory);
  const loadHistoryDay = useTaskStore((state) => state.loadHistoryDay);

  useEffect(() => {
    void loadHistory().catch((error) => useTaskStore.getState().reportError(error));
  }, [loadHistory]);

  useEffect(() => {
    if (!historyDate) return;
    void loadHistoryDay(historyDate).catch((error) => useTaskStore.getState().reportError(error));
  }, [historyDate, loadHistoryDay]);

  if (historyDate) {
    const tasks = [...historyTasks].sort((a, b) => a.sortOrder - b.sortOrder);
    return (
      <DndContext>
        <div className="scroll list">
          {tasks.length === 0 && <p className="empty">Ngày này không còn việc.</p>}
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} sortable={false} readOnly />
          ))}
        </div>
      </DndContext>
    );
  }

  return (
    <div className="scroll list">
      {history.length === 0 && <p className="empty">Chưa có ngày nào trước đây.</p>}
      {history.map((day, index) => {
        const month = monthLabel(day.date);
        const showMonth = index === 0 || monthLabel(history[index - 1]!.date) !== month;
        return (
          <Fragment key={day.date}>
            {showMonth && <p className="group-head month-head">{month}</p>}
            <button type="button" className="day-row" onClick={() => setHistoryDate(day.date)}>
              <span>{formatViDate(day.date)}</span>
              <em>
                {day.done}/{day.total}
              </em>
              <IconChevron />
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

function monthLabel(iso: string): string {
  const [year, month] = iso.split("-");
  const thisYear = String(new Date().getFullYear());
  return year === thisYear ? `Tháng ${Number(month)}` : `Tháng ${Number(month)}, ${year}`;
}
