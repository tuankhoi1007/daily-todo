import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { carryLabel } from "../lib/date";
import { isCelebrating, markCelebrating, taskSurface } from "../lib/taskStyle";
import { playTick } from "../lib/sound";
import { accentColors } from "../lib/theme";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import type { Task } from "../types";
import { Checkbox } from "./Checkbox";
import { DeadlineMark } from "./DeadlineMark";
import { sparkFrom } from "./effects/SparkBurst";
import { TaskDetail } from "./TaskDetail";

export function TaskItem({
  task,
  sortable = true,
  readOnly = false,
  openCount = 0,
}: {
  task: Task;
  sortable?: boolean;
  readOnly?: boolean;
  openCount?: number;
}) {
  if (!sortable) return <TaskCard task={task} readOnly={readOnly} openCount={openCount} />;
  return <SortableTask task={task} readOnly={readOnly} openCount={openCount} />;
}

function SortableTask({
  task,
  readOnly,
  openCount,
}: {
  task: Task;
  readOnly: boolean;
  openCount: number;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useSortable({
    id: task.id,
  });
  return (
    <TaskCard
      task={task}
      readOnly={readOnly}
      openCount={openCount}
      setNodeRef={setNodeRef}
      setActivatorNodeRef={setActivatorNodeRef}
      attributes={attributes}
      listeners={listeners}
      transform={transform}
      isDragging={isDragging}
    />
  );
}

function TaskCard({
  task,
  readOnly,
  openCount,
  setNodeRef,
  setActivatorNodeRef,
  attributes,
  listeners,
  transform,
  isDragging = false,
}: {
  task: Task;
  readOnly: boolean;
  openCount: number;
  setNodeRef?: (element: HTMLElement | null) => void;
  setActivatorNodeRef?: (element: HTMLElement | null) => void;
  attributes?: DraggableAttributes;
  listeners?: DraggableSyntheticListeners;
  transform?: { x: number; y: number } | null;
  isDragging?: boolean;
}) {
  const effect = useSettingsStore((state) => state.settings.effect);
  const sinkTint = useSettingsStore((state) => state.settings.sinkTint);
  const deadlineStyle = useSettingsStore((state) => state.settings.deadlineStyle);
  const sound = useSettingsStore((state) => state.settings.sound);
  const reduced = useUiStore((state) => state.reducedMotion);
  const selectedId = useUiStore((state) => state.selectedId);
  const editingId = useUiStore((state) => state.editingId);
  const openTaskId = useUiStore((state) => state.openTaskId);
  const setSelectedId = useUiStore((state) => state.setSelectedId);
  const setEditingId = useUiStore((state) => state.setEditingId);
  const setOpenTaskId = useUiStore((state) => state.setOpenTaskId);
  const today = useTaskStore((state) => state.today);
  const toggle = useTaskStore((state) => state.toggle);
  const rename = useTaskStore((state) => state.rename);
  const remove = useTaskStore((state) => state.remove);
  const bringToToday = useTaskStore((state) => state.bringToToday);
  const [celebrate, setCelebrate] = useState(() => isCelebrating(task.id));
  const clickTimer = useRef(0);
  const label = carryLabel(task.carriedFrom, today, task.done);
  const slide = effect === "glowslide" && !reduced && !isDragging;
  const open = openTaskId === task.id;

  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(false), 650);
    return () => window.clearTimeout(timer);
  }, [celebrate]);

  const onToggle = (source: HTMLButtonElement) => {
    if (readOnly) {
      if (task.done) void bringToToday(task.id);
      return;
    }
    const finishing = !task.done;
    if (finishing) {
      if (effect === "glowslide") markCelebrating(task.id);
      setCelebrate(true);
    }
    void toggle(task.id);
    if (!finishing) return;
    if (sound) playTick();
    if (reduced || effect !== "spark" || openCount <= 1) return;
    sparkFrom(source, accentColors());
  };

  return (
    <motion.div
      id={`task-${task.id}`}
      ref={setNodeRef}
      layout={slide}
      layoutId={effect === "glowslide" ? task.id : undefined}
      className={[
        "card",
        selectedId === task.id ? "selected" : "",
        open ? "open" : "",
        ...taskSurface(effect, sinkTint, task.done, celebrate),
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        x: transform?.x ?? 0,
        y: transform?.y ?? 0,
        zIndex: isDragging ? 2 : 0,
        opacity: isDragging ? 0.85 : 1,
        position: "relative",
      }}
      transition={{ layout: { duration: reduced ? 0 : 0.28, ease: "easeOut" } }}
    >
      <div
        className="card-row"
        onClick={() => {
          if (readOnly) {
            setOpenTaskId(open ? null : task.id);
            return;
          }
          window.clearTimeout(clickTimer.current);
          clickTimer.current = window.setTimeout(() => {
            if (useUiStore.getState().editingId === task.id) return;
            setSelectedId(task.id);
            setOpenTaskId(open ? null : task.id);
          }, 220);
        }}
        onDoubleClick={(event) => {
          if (readOnly) return;
          window.clearTimeout(clickTimer.current);
          event.preventDefault();
          setSelectedId(task.id);
          setEditingId(task.id);
        }}
      >
        {task.deadlineAt && !task.done && (
          <span className="mark-slot">
            <DeadlineMark style={deadlineStyle} deadlineAt={task.deadlineAt} taskTitle={task.title} size={15} />
          </span>
        )}
        {!readOnly && (
          <button
            type="button"
            className="grip"
            aria-label="Kéo để sắp xếp"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            onClick={(event) => event.stopPropagation()}
          >
            <GripIcon />
          </button>
        )}
        <span className="check-slot">
          <Checkbox done={task.done} animate={celebrate} reduced={reduced} onToggle={onToggle} />
        </span>
        <div className="title-wrap">
          {editingId === task.id && !readOnly ? (
            <TitleEditor
              title={task.title}
              onSave={(value) => {
                void rename(task.id, value);
                setEditingId(null);
              }}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <span
              className="task-title"
              title={open ? undefined : task.title}
              data-done={task.done}
              data-animate={celebrate && task.done}
            >
              {task.title}
            </span>
          )}
          {label && <span className="badge">{label}</span>}
        </div>
        {!readOnly && (
          <button
            type="button"
            className="icon-btn danger"
            aria-label="Xoá việc"
            onPointerDown={(event: ReactPointerEvent) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (selectedId === task.id) setSelectedId(null);
              if (open) setOpenTaskId(null);
              remove(task.id);
            }}
          >
            ×
          </button>
        )}
      </div>
      {open && <TaskDetail task={task} readOnly={readOnly} />}
    </motion.div>
  );
}

function TitleEditor({
  title,
  onSave,
  onCancel,
}: {
  title: string;
  onSave: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(title);
  const cancel = useRef(false);
  return (
    <input
      className="title-input"
      value={value}
      autoFocus
      aria-label="Sửa tên việc"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        if (!cancel.current) onSave(value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel.current = true;
          onCancel();
        }
      }}
    />
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 10 16" aria-hidden="true">
      <circle cx="3" cy="3" r="1.1" />
      <circle cx="7" cy="3" r="1.1" />
      <circle cx="3" cy="8" r="1.1" />
      <circle cx="7" cy="8" r="1.1" />
      <circle cx="3" cy="13" r="1.1" />
      <circle cx="7" cy="13" r="1.1" />
    </svg>
  );
}
