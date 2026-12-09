import { useTaskStore } from "../store/useTaskStore";

export function UndoToast() {
  const undo = useTaskStore((state) => state.undo);
  const undoRemove = useTaskStore((state) => state.undoRemove);
  const error = useTaskStore((state) => state.error);
  if (!undo && !error) return null;
  return (
    <div className="toast-stack">
      {error && (
        <div className="toast" role="status">
          {error}
        </div>
      )}
      {undo && (
        <div className="toast undo" role="status">
          <span>Đã xoá “{undo.task.title}”</span>
          <button type="button" onClick={() => undoRemove()}>
            Hoàn tác
          </button>
        </div>
      )}
    </div>
  );
}
