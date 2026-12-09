import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { playTick } from "../lib/sound";
import { taskSurface } from "../lib/taskStyle";
import { accentColors } from "../lib/theme";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import type { Task } from "../types";
import { closeCompact, expand } from "../windows/actions";
import { Checkbox } from "./Checkbox";
import { sparkFrom } from "./effects/SparkBurst";
import { IconExpand } from "./icons";
import { ProgressRing } from "./ProgressRing";

/** Quick card: ticking a task sends it to the bottom, same as the full list. */
export function CompactCard() {
  const tasks = useTaskStore((state) => state.tasks);
  const ids = useUiStore((state) => state.compactIds);
  const done = tasks.filter((task) => task.done).length;
  const rows = ids
    .map((id) => tasks.find((task) => task.id === id))
    .filter((task): task is Task => Boolean(task));
  const left = tasks.length - done;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") void closeCompact();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="compact">
      <div className="compact-head">
        <ProgressRing done={done} total={tasks.length} size={26} stroke={2.5} />
        <div className="compact-title">
          <strong>Hôm nay</strong>
          <span>
            {tasks.length === 0 ? "Chưa có việc" : left === 0 ? "Xong hết rồi" : `Còn ${left} việc`} · {done}/{tasks.length}
          </span>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Mở rộng để sửa chi tiết"
          title="Mở rộng để sửa chi tiết"
          onClick={() => void expand()}
        >
          <IconExpand />
        </button>
      </div>
      <div className="compact-list">
        {rows.length === 0 ? (
          <button type="button" className="compact-empty" onClick={() => void expand({ focusAdd: true })}>
            {tasks.length === 0 ? "+ Thêm việc đầu tiên" : "+ Thêm việc mới"}
          </button>
        ) : (
          rows.map((task) => <CompactRow key={task.id} task={task} openCount={left} />)
        )}
      </div>
    </div>
  );
}

function CompactRow({ task, openCount }: { task: Task; openCount: number }) {
  const toggle = useTaskStore((state) => state.toggle);
  const effect = useSettingsStore((state) => state.settings.effect);
  const sinkTint = useSettingsStore((state) => state.settings.sinkTint);
  const sound = useSettingsStore((state) => state.settings.sound);
  const reduced = useUiStore((state) => state.reducedMotion);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(false), 650);
    return () => window.clearTimeout(timer);
  }, [celebrate]);

  return (
    <motion.div
      layout={!reduced}
      className={["compact-row", ...taskSurface(effect, sinkTint, task.done, celebrate)].join(" ")}
      transition={{ layout: { duration: reduced ? 0 : 0.28, ease: "easeOut" } }}
    >
      <span className="check-slot">
        <Checkbox
          done={task.done}
          animate={celebrate}
          reduced={reduced}
          onToggle={(source) => {
            const finishing = !task.done;
            if (finishing) setCelebrate(true);
            void toggle(task.id);
            sinkCompactTask(task.id, finishing);
            if (!finishing) return;
            if (sound) playTick();
            if (!reduced && effect === "spark" && openCount > 1) sparkFrom(source, accentColors());
          }}
        />
      </span>
      <button
        type="button"
        className="compact-open"
        title="Mở chi tiết"
        onClick={() => void expand({ openTaskId: task.id })}
      >
        <span className="task-title" data-done={task.done} data-animate={celebrate && task.done}>
          {task.title}
        </span>
      </button>
    </motion.div>
  );
}

/** Finished rows sit under the open ones, newest completion last. */
function sinkCompactTask(id: string, done: boolean): void {
  const ids = useUiStore.getState().compactIds;
  if (!ids.includes(id)) return;
  const rest = ids.filter((item) => item !== id);
  const finished = new Set(
    useTaskStore
      .getState()
      .tasks.filter((task) => task.done && task.id !== id)
      .map((task) => task.id),
  );
  const open = rest.filter((item) => !finished.has(item));
  const sunk = rest.filter((item) => finished.has(item));
  useUiStore.getState().setCompactIds(done ? [...open, ...sunk, id] : [...open, id, ...sunk]);
}
