import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { formatViDate } from "../lib/date";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { collapse } from "../windows/actions";
import { beginWindowDrag } from "../windows/drag";
import { IconBack, IconCollapse, IconHistory, IconSettings } from "./icons";
import { Logo } from "./Logo";
import { ProgressRing } from "./ProgressRing";

export function Header() {
  const today = useTaskStore((state) => state.today);
  const tasks = useTaskStore((state) => state.tasks);
  const view = useUiStore((state) => state.view);
  const historyDate = useUiStore((state) => state.historyDate);
  const setView = useUiStore((state) => state.setView);
  const setHistoryDate = useUiStore((state) => state.setHistoryDate);
  const done = tasks.filter((task) => task.done).length;
  const left = tasks.length - done;
  const title =
    view === "settings" ? "Cài đặt" : view === "history" ? (historyDate ? formatViDate(historyDate) : "Các ngày trước") : "Hôm nay";
  const subtitle =
    view === "settings"
      ? "Tuỳ chỉnh Glass Daily"
      : view === "history"
        ? historyDate
          ? "Xem lại một ngày"
          : "Nhật ký công việc"
        : tasks.length === 0
          ? `Chưa có việc · ${formatViDate(today)}`
          : `${left === 0 ? "Xong hết rồi" : `Còn ${left} việc`} · ${done}/${tasks.length}`;

  const back = () => {
    if (view === "history" && historyDate) {
      setHistoryDate(null);
      return;
    }
    setView("today");
  };

  return (
    <header className="header" onPointerDown={(event) => beginWindowDrag(event)}>
      {view !== "today" ? (
        <IconButton label="Quay lại" onClick={back}>
          <IconBack />
        </IconButton>
      ) : (
        <Logo size={28} />
      )}
      <div className="header-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {view === "today" && tasks.length > 0 && <ProgressRing done={done} total={tasks.length} size={26} stroke={2.5} />}
      {view === "today" && (
        <>
          <IconButton label="Các ngày trước" onClick={() => setView("history")}>
            <IconHistory />
          </IconButton>
          <IconButton label="Cài đặt" onClick={() => setView("settings")}>
            <IconSettings />
          </IconButton>
        </>
      )}
      <IconButton label="Thu về cạnh màn hình" onClick={() => void collapse()}>
        <IconCollapse />
      </IconButton>
    </header>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onPointerDown={(event: ReactPointerEvent) => event.stopPropagation()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
