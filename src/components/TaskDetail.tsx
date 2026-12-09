import { useEffect, useState } from "react";
import { carryLabel, formatStamp, formatViDate } from "../lib/date";
import { useTaskStore } from "../store/useTaskStore";
import type { Task } from "../types";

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
      <p className="meta">Tạo {formatStamp(task.createdAt)}</p>
      <p className="meta">Xong {formatStamp(task.doneAt)}</p>
      {task.carriedFrom && (
        <p className="meta">
          Chuyển từ {formatViDate(task.carriedFrom)}
          {carried ? ` · ${carried}` : ""}
        </p>
      )}
    </div>
  );
}
