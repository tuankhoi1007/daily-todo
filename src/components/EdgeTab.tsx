import { useState } from "react";
import { EDGE_MARK_CAP, deadlineTasks } from "../lib/deadline";
import { formatShortcut } from "../lib/settings";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { isHorizontalDock } from "../types";
import { openCompact } from "../windows/actions";
import { beginWindowDrag } from "../windows/drag";
import { DeadlineMark } from "./DeadlineMark";
import { Logo } from "./Logo";

export function EdgeTab() {
  const tasks = useTaskStore((state) => state.tasks);
  const upcoming = useTaskStore((state) => state.upcoming);
  const error = useTaskStore((state) => state.error);
  const shortcut = useSettingsStore((state) => state.settings.shortcut);
  const dock = useSettingsStore((state) => state.settings.dock);
  const deadlineStyle = useSettingsStore((state) => state.settings.deadlineStyle);
  const [caption, setCaption] = useState<string | null>(null);
  const horizontal = isHorizontalDock(dock);
  const done = tasks.filter((task) => task.done).length;
  const progress = tasks.length === 0 ? 0 : done / tasks.length;
  const marks = deadlineTasks([...tasks, ...upcoming]);
  const visible = marks.slice(0, EDGE_MARK_CAP);
  const extra = marks.length - visible.length;
  const peek = marks[0]?.title ?? tasks.find((task) => !task.done)?.title ?? "";

  return (
    <div className="edge" onPointerDown={(event) => beginWindowDrag(event, () => void openCompact())}>
      {visible.length > 0 && (
        <div className="edge-rail">
          {visible.map((task) => (
            <DeadlineMark
              key={task.id}
              style={deadlineStyle}
              deadlineAt={task.deadlineAt}
              taskTitle={task.title}
              size={horizontal ? 16 : 14}
              onPreview={setCaption}
            />
          ))}
          {extra > 0 && <span className="edge-more">+{extra}</span>}
        </div>
      )}
      <div
        className="edge-body"
        role="button"
        tabIndex={0}
        aria-label={`${done}/${tasks.length} việc hôm nay. Bấm để xem nhanh`}
        title={caption ? undefined : `Glass Daily · ${formatShortcut(shortcut)}`}
        onKeyDown={(event) => {
          if (event.key === "Enter") void openCompact();
        }}
      >
        <Logo size={horizontal ? 20 : 24} />
        {horizontal ? (
          <span className="edge-glance">
            <strong>{done}</strong>
            <span className="edge-total">/{tasks.length}</span>
            <em>{caption ?? (peek || "Hôm nay")}</em>
          </span>
        ) : caption ? (
          <span className="edge-caption">{caption}</span>
        ) : (
          <span className="edge-count">
            <strong>{done}</strong>
            <span>{tasks.length}</span>
          </span>
        )}
        {horizontal ? (
          <span className="edge-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${progress})` }} />
          </span>
        ) : (
          !caption && (
            <span className="edge-meter" aria-hidden="true">
              <span style={{ transform: `scaleY(${progress})` }} />
            </span>
          )
        )}
      </div>
      {error && <span className="edge-alert" aria-hidden="true" />}
    </div>
  );
}
