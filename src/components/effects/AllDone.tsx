import { useUiStore } from "../../store/useUiStore";

export function AllDone() {
  const show = useUiStore((state) => state.showAllDone);
  if (!show) return null;
  return (
    <div className="all-done-banner" role="status">
      Xong hết rồi! ✨
    </div>
  );
}
