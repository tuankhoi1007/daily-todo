import { useEffect } from "react";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { collapse } from "../windows/actions";
import { AllDone } from "./effects/AllDone";
import { Header } from "./Header";
import { HistoryView } from "./HistoryView";
import { QuickAdd } from "./QuickAdd";
import { SettingsView } from "./SettingsView";
import { TaskList } from "./TaskList";
import { UndoToast } from "./UndoToast";

export function ExpandedPanel() {
  const view = useUiStore((state) => state.view);
  const phase = useUiStore((state) => state.phase);

  useEffect(() => {
    if (phase !== "expanded") return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const field = target instanceof HTMLElement ? target.closest("input, textarea") : null;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        useUiStore.getState().requestAddFocus();
        return;
      }
      if (event.key === "Escape") {
        if (target instanceof HTMLTextAreaElement) {
          target.blur();
          return;
        }
        if (target instanceof HTMLInputElement && target.value) return;
        const ui = useUiStore.getState();
        if (ui.view !== "today") {
          ui.setView("today");
          return;
        }
        event.preventDefault();
        void collapse();
        return;
      }
      if (field || useUiStore.getState().view !== "today") return;
      const tasks = useTaskStore.getState().tasks;
      const doneCollapsed = useSettingsStore.getState().settings.doneCollapsed;
      const visible = tasks
        .filter((task) => (doneCollapsed ? !task.done : true))
        .sort((a, b) => Number(a.done) - Number(b.done) || a.sortOrder - b.sortOrder);
      const selected = useUiStore.getState().selectedId;
      const index = visible.findIndex((task) => task.id === selected);
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (visible.length === 0) return;
        const next = event.key === "ArrowDown" ? Math.min(visible.length - 1, index + 1) : Math.max(0, index < 0 ? 0 : index - 1);
        const id = visible[next]?.id ?? null;
        useUiStore.getState().setSelectedId(id);
        if (id) document.getElementById(`task-${id}`)?.scrollIntoView({ block: "nearest" });
      }
      if (event.repeat) return;
      if (event.key === " " && index >= 0) {
        event.preventDefault();
        const id = visible[index]?.id;
        if (id) void useTaskStore.getState().toggle(id);
      }
      if (event.key === "Delete" && index >= 0) {
        const id = visible[index]?.id;
        if (!id) return;
        useUiStore.getState().setSelectedId(null);
        useTaskStore.getState().remove(id);
      }
      if (event.key === "F2" && index >= 0) {
        const id = visible[index]?.id;
        if (id) useUiStore.getState().setEditingId(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

  return (
    <div className="panel">
      <Header />
      <div className="panel-body">
        {view === "today" && (
          <div className="today">
            <QuickAdd />
            <TaskList />
          </div>
        )}
        {view === "history" && <HistoryView />}
        {view === "settings" && <SettingsView />}
      </div>
      <AllDone />
      <UndoToast />
    </div>
  );
}
