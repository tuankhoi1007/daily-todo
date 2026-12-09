import { formatShortcut } from "../lib/settings";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { openCompact } from "../windows/actions";
import { beginWindowDrag } from "../windows/drag";
import { Logo } from "./Logo";

export function EdgeTab() {
  const tasks = useTaskStore((state) => state.tasks);
  const error = useTaskStore((state) => state.error);
  const shortcut = useSettingsStore((state) => state.settings.shortcut);
  const done = tasks.filter((task) => task.done).length;
  const progress = tasks.length === 0 ? 0 : done / tasks.length;

  return (
    <div
      className="edge"
      role="button"
      tabIndex={0}
      aria-label={`${done}/${tasks.length} việc hôm nay. Bấm để xem nhanh`}
      title={`Glass Daily · ${formatShortcut(shortcut)}`}
      onPointerDown={(event) => beginWindowDrag(event, () => void openCompact())}
      onKeyDown={(event) => {
        if (event.key === "Enter") void openCompact();
      }}
    >
      <Logo size={24} />
      <span className="edge-count">
        <strong>{done}</strong>
        <span>{tasks.length}</span>
      </span>
      <span className="edge-meter" aria-hidden="true">
        <span style={{ transform: `scaleY(${progress})` }} />
      </span>
      {error && <span className="edge-alert" aria-hidden="true" />}
    </div>
  );
}
