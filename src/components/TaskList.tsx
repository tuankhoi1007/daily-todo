import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { commitSettings } from "../windows/actions";
import { useSettingsStore } from "../store/useSettingsStore";
import { TaskItem } from "./TaskItem";
import { UpcomingList } from "./UpcomingList";

function ordered<T extends { done: boolean; sortOrder: number }>(tasks: T[], done: boolean): T[] {
  return tasks.filter((task) => task.done === done).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function TaskList() {
  const tasks = useTaskStore((state) => state.tasks);
  const reorder = useTaskStore((state) => state.reorder);
  const doneCollapsed = useSettingsStore((state) => state.settings.doneCollapsed);
  const selectedId = useUiStore((state) => state.selectedId);
  const open = ordered(tasks, false);
  const done = ordered(tasks, true);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const id = String(active.id);
    const source = open.some((task) => task.id === id) ? open : done;
    const ids = source.map((task) => task.id);
    const oldIndex = ids.indexOf(id);
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    void reorder(arrayMove(ids, oldIndex, newIndex));
  };

  if (tasks.length === 0) {
    return (
      <div className="list">
        <p className="empty">Chưa có việc nào hôm nay. Thêm một việc ở trên.</p>
        <UpcomingList />
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <div className="list">
        <SortableContext items={open.map((task) => task.id)} strategy={verticalListSortingStrategy}>
          {open.map((task) => (
            <TaskItem key={task.id} task={task} openCount={open.length} />
          ))}
        </SortableContext>
        {done.length > 0 && (
          <div className="group-head">
            <span>Đã xong · {done.length}</span>
            <button
              type="button"
              className="chip-btn"
              aria-expanded={!doneCollapsed}
              onClick={() => void commitSettings({ doneCollapsed: !doneCollapsed })}
            >
              {doneCollapsed ? "Hiện" : "Thu gọn"}
            </button>
          </div>
        )}
        {!doneCollapsed && (
          <SortableContext items={done.map((task) => task.id)} strategy={verticalListSortingStrategy}>
            {done.map((task) => (
              <TaskItem key={task.id} task={task} openCount={open.length} />
            ))}
          </SortableContext>
        )}
        <UpcomingList />
        {selectedId && <span className="sr-only">Đang chọn một việc</span>}
      </div>
    </DndContext>
  );
}
