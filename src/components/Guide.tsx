import { useEffect } from "react";
import { formatShortcut } from "../lib/settings";
import { useSettingsStore } from "../store/useSettingsStore";
import { useUiStore } from "../store/useUiStore";
import { isHorizontalDock, type Dock, type Hinge } from "../types";
import { finishGuide } from "../windows/actions";
import { beginWindowDrag } from "../windows/drag";

interface Step {
  kicker: string;
  title: string;
  body: string;
  visual: "spot" | "tab" | "compact" | "panel" | "recall";
}

function edgePlace(dock: Dock, hinge: Hinge, offset: number | null): string {
  if (dock === "top") return "mép trên";
  if (dock === "bottom") return "mép dưới";
  const low = typeof offset === "number" ? offset >= 0.5 : hinge === "end";
  const end = low ? "phía dưới" : "phía trên";
  return dock === "left" ? `mép trái, ${end}` : `mép phải, ${end}`;
}

function steps(dock: Dock, hinge: Hinge, offset: number | null, shortcut: string): Step[] {
  const place = edgePlace(dock, hinge, offset);
  return [
    {
      kicker: "Lần đầu mở",
      title: "Đưa chuột vào đây",
      body: `Glass Daily tự ẩn để không che màn hình. Đưa chuột vào ${place}, chạm đúng mép — vệt sáng cạnh thẻ này. Thanh việc sẽ hiện ra.`,
      visual: "spot",
    },
    {
      kicker: "Dạng nhỏ nhất",
      title: "Thanh việc",
      body: "Bấm vào thanh để mở thẻ rút gọn. Số trên là việc đã xong, số dưới là tổng. Giữ và kéo dọc theo mép màn hình. Sang cạnh trên hoặc dưới, thanh thành viên thuốc ngang.",
      visual: "tab",
    },
    {
      kicker: "Xem nhanh",
      title: "Tích xong ngay trên thẻ",
      body: "Tích ô tròn để hoàn thành. Việc vừa xong trượt xuống dưới cùng. Bấm tên việc, hoặc nút mở rộng, để sửa chi tiết. Đưa chuột ra ngoài là thẻ tự thu.",
      visual: "compact",
    },
    {
      kicker: "Bảng đầy đủ",
      title: "Thêm việc và xem lại",
      body: "Gõ việc mới ở ô trên cùng, rồi bấm Hạn nếu việc có giờ phải xong. Mở một việc để đổi hạn. Pin, cốc nước hoặc đồng hồ cát chọn trong Cài đặt. Đồng hồ mở các ngày trước.",
      visual: "panel",
    },
    {
      kicker: "Khi đã ẩn",
      title: "Gọi app trở lại",
      body: `Đưa chuột lại vào ${place}, hoặc nhấn ${shortcut}. Hướng dẫn này nằm trong Cài đặt nếu bạn muốn xem lại.`,
      visual: "recall",
    },
  ];
}

export function Guide() {
  const dock = useSettingsStore((state) => state.settings.dock);
  const hinge = useSettingsStore((state) => state.settings.hinge);
  const offset = useSettingsStore((state) => state.settings.edgeOffset);
  const shortcut = useSettingsStore((state) => state.settings.shortcut);
  const step = useUiStore((state) => state.guideStep);
  const setStep = useUiStore((state) => state.setGuideStep);
  const list = steps(dock, hinge, offset, formatShortcut(shortcut));
  const index = Math.min(step, list.length - 1);
  const current = list[index];
  const last = index === list.length - 1;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void finishGuide();
        return;
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (index >= list.length - 1) void finishGuide();
      else setStep(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, list.length, setStep]);

  return (
    <div className="guide" onPointerDown={(event) => beginWindowDrag(event)}>
      {current.visual === "spot" && <span className="guide-beacon" aria-hidden="true" />}
      <p className="guide-kicker">{current.kicker}</p>
      <h2>{current.title}</h2>
      <StepVisual kind={current.visual} dock={dock} shortcut={formatShortcut(shortcut)} />
      <p>{current.body}</p>
      <div className="guide-foot">
        <div className="guide-dots" role="tablist" aria-label="Các bước hướng dẫn">
          {list.map((item, dot) => (
            <button
              key={item.title}
              type="button"
              aria-label={item.title}
              aria-current={dot === index ? "step" : undefined}
              onClick={() => setStep(dot)}
            />
          ))}
        </div>
        <button type="button" className="text-btn" onClick={() => void finishGuide()}>
          Bỏ qua
        </button>
        <button
          type="button"
          className="guide-next"
          onClick={() => {
            if (last) void finishGuide();
            else setStep(index + 1);
          }}
        >
          {last ? "Bắt đầu dùng" : "Tiếp"}
        </button>
      </div>
    </div>
  );
}

function StepVisual({ kind, dock, shortcut }: { kind: Step["visual"]; dock: Dock; shortcut: string }) {
  if (kind === "spot") return <CornerDiagram dock={dock} />;
  if (kind === "tab") return <TabMock />;
  if (kind === "compact") return <CompactMock />;
  if (kind === "panel") return <PanelMock />;
  return <ShortcutMock shortcut={shortcut} />;
}

function CornerDiagram({ dock }: { dock: Dock }) {
  const horizontal = isHorizontalDock(dock);
  return (
    <div className="guide-visual" aria-hidden="true">
      <div className="guide-monitor">
        <span className={`guide-hotstrip ${horizontal ? "along" : "side"} ${dock}`} />
        <span className={`guide-cursor to-${dock}`}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M2.2 1.2 13.4 7.6 7.6 8.8 5.8 14.4Z" fill="currentColor" />
          </svg>
        </span>
      </div>
    </div>
  );
}

function TabMock() {
  return (
    <div className="guide-visual guide-row" aria-hidden="true">
      <span className="mock-tab">
        <strong>2</strong>
        <span>5</span>
        <i />
      </span>
      <span className="mock-note">Bấm thanh này</span>
    </div>
  );
}

function CompactMock() {
  return (
    <div className="guide-visual guide-stack" aria-hidden="true">
      <span className="mock-line">
        <i className="mock-check" />
        Viết báo cáo
        <em>mở rộng</em>
      </span>
      <span className="mock-line sunk">
        <i className="mock-check on" />
        Gửi mail
      </span>
    </div>
  );
}

function PanelMock() {
  return (
    <div className="guide-visual guide-stack" aria-hidden="true">
      <span className="mock-line add">+ Thêm việc trong ngày</span>
      <span className="mock-chips">
        <em>Đồng hồ</em>
        <em>Bánh răng</em>
      </span>
    </div>
  );
}

function ShortcutMock({ shortcut }: { shortcut: string }) {
  return (
    <div className="guide-visual guide-row" aria-hidden="true">
      <span className="mock-keys">{shortcut}</span>
    </div>
  );
}
