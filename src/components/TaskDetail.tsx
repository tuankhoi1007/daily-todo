import { useEffect, useRef, useState } from "react";
import { deadlineMeter } from "../lib/deadline";
import { carryLabel, formatStamp, formatViDate } from "../lib/date";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import type { Task } from "../types";
import { DeadlineMark } from "./DeadlineMark";
import { DeadlinePicks } from "./DeadlinePicks";

export function TaskDetail({ task, readOnly = false }: { task: Task; readOnly?: boolean }) {
  const today = useTaskStore((state) => state.today);
  const updateNote = useTaskStore((state) => state.updateNote);
  const [note, setNote] = useState(task.note);
  const carried = carryLabel(task.carriedFrom, today, false);

  useEffect(() => setNote(task.note), [task.note]);

  useEffect(() => {
    if (readOnly || note === task.note) return;
    const timer = window.setTimeout(() => {
      void updateNote(task.id, note);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [note, readOnly, task.id, task.note, updateNote]);

  return (
    <div className="detail">
      {readOnly ? (
        <p className="note-read">{task.note || "Không có ghi chú"}</p>
      ) : (
        <textarea
          value={note}
          placeholder="Ghi chú"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => setNote(event.target.value)}
        />
      )}
      <DeadlineEditor task={task} readOnly={readOnly} />
      <div className="detail-meta">
        <p className="meta">Tạo {formatStamp(task.createdAt)}</p>
        {task.doneAt && <p className="meta">Xong {formatStamp(task.doneAt)}</p>}
        {task.carriedFrom && (
          <p className="meta">
            Chuyển từ {formatViDate(task.carriedFrom)}
            {carried ? ` · ${carried}` : ""}
          </p>
        )}
      </div>
    </div>
  );
}

function DeadlineEditor({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const style = useSettingsStore((state) => state.settings.deadlineStyle);
  const setDeadline = useTaskStore((state) => state.setDeadline);
  const [picking, setPicking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const picksRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!task.deadlineAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [task.deadlineAt]);

  const meter = task.deadlineAt ? deadlineMeter(task.deadlineAt, now) : null;

  useEffect(() => {
    if (!picking) return;
    picksRef.current?.scrollIntoView({ block: "nearest" });
  }, [picking]);

  if (readOnly) {
    if (!task.deadlineAt) return null;
    return <p className="meta">Hạn {formatStamp(task.deadlineAt)}</p>;
  }

  return (
    <div className="deadline-editor">
      {meter && task.deadlineAt && !task.done && (
        <div className="deadline-current">
          <DeadlineMark style={style} deadlineAt={task.deadlineAt} taskTitle={task.title} size={22} />
          <div className="deadline-copy">
            <strong>{meter.label}</strong>
            <span>Hạn {formatStamp(task.deadlineAt)}</span>
          </div>
        </div>
      )}
      {task.done && task.deadlineAt && <p className="meta">Hạn {formatStamp(task.deadlineAt)}</p>}
      <div className="deadline-actions">
        {!task.done && (
          <button
            type="button"
            className="text-btn"
            onClick={(event) => {
              event.stopPropagation();
              setPicking((value) => !value);
            }}
          >
            {task.deadlineAt ? "Đổi hạn" : "Thêm hạn"}
          </button>
        )}
        {task.deadlineAt && !task.done && (
          <button
            type="button"
            className="text-btn"
            onClick={(event) => {
              event.stopPropagation();
              setPicking(false);
              void setDeadline(task.id, null);
            }}
          >
            Bỏ hạn
          </button>
        )}
      </div>
      {picking && !task.done && (
        <DeadlinePicks
          ref={picksRef}
          value={task.deadlineAt}
          onPick={(iso, source) => {
            void setDeadline(task.id, iso);
            if (source === "preset") setPicking(false);
          }}
          onDismiss={() => setPicking(false)}
        />
      )}
    </div>
  );
}
