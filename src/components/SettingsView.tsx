import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { installAvailableUpdate, subscribeUpdate, updateStatusText, updatesEnabled, type UpdatePhase } from "../lib/updates";
import { formatShortcut, isMacPlatform, shortcutFromKeyboard } from "../lib/settings";
import { playTick } from "../lib/sound";
import { accentColors } from "../lib/theme";
import { useSettingsStore } from "../store/useSettingsStore";
import { useUiStore } from "../store/useUiStore";
import { DEADLINE_STYLE_LABELS } from "../lib/deadline";
import type { CompletionEffect, Dock, Hinge, SinkTint, Surface, ThemeMode, WindowMaterial } from "../types";
import { isHorizontalDock } from "../types";
import { DeadlineMark } from "./DeadlineMark";
import { resumeShortcut, suspendShortcut } from "../windows/shortcuts";
import { commitSettings, startGuide } from "../windows/actions";
import { Checkbox } from "./Checkbox";
import { sparkFrom } from "./effects/SparkBurst";

const EFFECTS: { id: CompletionEffect; name: string; detail: string }[] = [
  { id: "liquid", name: "Liquid Check", detail: "Dấu tick lan từ tâm, gạch ngang tiêu đề." },
  { id: "spark", name: "Spark Burst", detail: "Liquid Check kèm hạt sáng từ ô tích." },
  {
    id: "glowslide",
    name: "Glow & Slide",
    detail: "Khi xong, thẻ nháy sáng rồi trượt xuống nhóm đã xong.",
  },
];

const ACCENTS: { from: string; to: string; name: string }[] = [
  { from: "#7C5CFF", to: "#4FD1FF", name: "Tím" },
  { from: "#2EE6A6", to: "#4FD1FF", name: "Ngọc" },
  { from: "#FF7A59", to: "#FFD166", name: "Cam" },
  { from: "#FF5C8A", to: "#C084FC", name: "Hồng" },
  { from: "#FF375F", to: "#FF9F0A", name: "Đỏ" },
  { from: "#0A84FF", to: "#5E5CE6", name: "Xanh" },
  { from: "#30D158", to: "#64D2FF", name: "Lá" },
  { from: "#FFD60A", to: "#FF375F", name: "Vàng" },
];

const DOCK_PRESETS: { id: Dock; label: string; offset: number | null; hinge: Hinge }[] = [
  { id: "top", label: "Trên", offset: 0.5, hinge: "start" },
  { id: "left", label: "Trái", offset: null, hinge: "start" },
  { id: "right", label: "Phải", offset: null, hinge: "start" },
  { id: "bottom", label: "Dưới", offset: 0.5, hinge: "start" },
];

export function SettingsView() {
  const settings = useSettingsStore((state) => state.settings);
  const startupMs = useUiStore((state) => state.startupMs);
  const [demoToken, setDemoToken] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const captureCommitted = useRef(false);

  useEffect(() => {
    if (!capturing) return;
    captureCommitted.current = false;
    void suspendShortcut();
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        setCapturing(false);
        return;
      }
      const shortcut = shortcutFromKeyboard(event);
      if (!shortcut) return;
      captureCommitted.current = true;
      setCapturing(false);
      void commitSettings({ shortcut });
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".keycap")) return;
      setCapturing(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      if (!captureCommitted.current) void resumeShortcut();
    };
  }, [capturing]);

  const tryEffect = (effect: CompletionEffect) => {
    void commitSettings({ effect });
    setDemoToken((value) => value + 1);
  };

  return (
    <div className="scroll settings">
      <section>
        <h2>Hiệu ứng khi xong</h2>
        <EffectPreview token={demoToken} />
        {EFFECTS.map((effect) => (
          <div key={effect.id} className={settings.effect === effect.id ? "choice selected" : "choice"}>
            <button type="button" className="choice-main" onClick={() => void commitSettings({ effect: effect.id })}>
              <strong>{effect.name}</strong>
              <span>{effect.detail}</span>
            </button>
            <button type="button" className="text-btn" onClick={() => tryEffect(effect.id)}>
              Xem thử
            </button>
          </div>
        ))}
        {settings.effect === "glowslide" && (
          <>
            <p className="hint">Khi việc chìm xuống</p>
            <Segmented
              value={settings.sinkTint}
              options={[
                { id: "color" as SinkTint, label: "Có màu" },
                { id: "plain" as SinkTint, label: "Không màu" },
              ]}
              onChange={(sinkTint) => void commitSettings({ sinkTint })}
            />
          </>
        )}
        <Toggle label="Âm thanh tick" on={settings.sound} onChange={(sound) => void commitSettings({ sound })} />
      </section>

      <section>
        <h2>Giao diện</h2>
        <p className="hint">Kiểu màu</p>
        <Segmented
          value={settings.surface}
          options={[
            { id: "glass" as Surface, label: "Kính" },
            { id: "island" as Surface, label: "Island" },
          ]}
          onChange={(surface) => void commitSettings({ surface })}
        />
        <div
          className="island-sample"
          style={{
            background: `radial-gradient(90% 140% at 0% 0%, ${settings.accentFrom}cc, transparent 62%), radial-gradient(80% 120% at 100% 100%, ${settings.accentTo}bb, transparent 58%), linear-gradient(180deg, #2a2a2e, #09090b)`,
          }}
        />
        <p className="hint">
          Island là viên thuốc tối, màu nhấn loang ra như Dynamic Island khi đang phát nhạc.
        </p>
        <p className="hint">Màu nhấn</p>
        <div className="swatches">
          {ACCENTS.map((accent) => (
            <button
              key={accent.name}
              type="button"
              className="swatch"
              aria-label={accent.name}
              aria-pressed={settings.accentFrom === accent.from}
              style={{ background: `linear-gradient(135deg, ${accent.from}, ${accent.to})` }}
              onClick={() => void commitSettings({ accentFrom: accent.from, accentTo: accent.to })}
            />
          ))}
        </div>
        <p className="hint">Nền</p>
        <Segmented
          value={settings.theme}
          options={[
            { id: "system" as ThemeMode, label: "Theo hệ thống" },
            { id: "dark" as ThemeMode, label: "Tối" },
            { id: "light" as ThemeMode, label: "Sáng" },
          ]}
          onChange={(theme) => void commitSettings({ theme })}
        />
        <p className="hint">Kính cửa sổ</p>
        <Segmented
          value={settings.material}
          options={[
            { id: "clear" as WindowMaterial, label: "Trong suốt" },
            { id: "acrylic" as WindowMaterial, label: "Mờ" },
            { id: "mica" as WindowMaterial, label: "Mica" },
            { id: "blur" as WindowMaterial, label: "Blur" },
          ]}
          onChange={(material) => void commitSettings({ material })}
        />
        <p className="hint">
          Trong suốt giống Liquid Glass của macOS. Mờ, Mica và Blur làm mờ nền phía sau và được cắt đúng góc bo, không còn viền vuông.
        </p>
      </section>

      <section>
        <h2>Hạn chót</h2>
        <p className="hint">Việc có hạn hiện một vật nhỏ. Mực là thời gian còn lại trong 24 giờ. Quá hạn thì vật đổi màu.</p>
        <Segmented
          value={settings.deadlineStyle}
          options={DEADLINE_STYLE_LABELS}
          onChange={(deadlineStyle) => void commitSettings({ deadlineStyle })}
        />
        <div className="deadline-preview" aria-hidden="true">
          <DeadlineMark
            style={settings.deadlineStyle}
            size={26}
            preview={{ level: 0.72, overdue: false, tone: "calm", label: "còn 17 giờ" }}
          />
          <DeadlineMark
            style={settings.deadlineStyle}
            size={26}
            preview={{ level: 0.12, overdue: false, tone: "urgent", label: "còn 3 giờ" }}
          />
          <DeadlineMark
            style={settings.deadlineStyle}
            size={26}
            preview={{ level: 0, overdue: true, tone: "overdue", label: "quá hạn 20 phút" }}
          />
        </div>
      </section>

      <section>
        <h2>Cửa sổ</h2>
        <DockPicker
          dock={settings.dock}
          hinge={settings.hinge}
          offset={settings.edgeOffset}
          onPick={(dock, hinge, edgeOffset) => void commitSettings({ dock, hinge, edgeOffset })}
        />
        <p className="hint">
          Kéo thanh việc dọc theo mép màn hình. Trái và phải giữ thanh dọc. Trên và dưới thành viên thuốc ngang, mở ra thì thẻ mọc vào trong.
        </p>
        <Toggle
          label="Tự ẩn, chạm mép màn hình để hiện"
          on={settings.autoHide}
          onChange={(autoHide) => void commitSettings({ autoHide })}
        />
        {settings.autoHide && (
          <Toggle
            label="Vạch mờ báo chỗ tab khi ẩn"
            on={settings.edgeHint}
            onChange={(edgeHint) => void commitSettings({ edgeHint })}
          />
        )}
        <button type="button" className="text-btn guide-replay" onClick={() => void startGuide()}>
          Xem lại hướng dẫn
        </button>
        <Toggle
          label="Tự thu gọn khi mất focus"
          on={settings.collapseOnBlur}
          onChange={(collapseOnBlur) => void commitSettings({ collapseOnBlur })}
        />
        <Toggle
          label="Chạy khi đăng nhập"
          on={settings.autostart}
          onChange={(autostart) => void commitSettings({ autostart })}
        />
        <Toggle
          label="Thu gọn nhóm đã xong"
          on={settings.doneCollapsed}
          onChange={(doneCollapsed) => void commitSettings({ doneCollapsed })}
        />
        <p className="hint">Phím tắt toàn cục</p>
        <button
          type="button"
          className={capturing ? "keycap active" : "keycap"}
          onClick={() => setCapturing((value) => !value)}
        >
          {capturing ? "Nhấn tổ hợp phím…" : formatShortcut(settings.shortcut)}
        </button>
        <p className="hint">
          {capturing
            ? "Bấm tổ hợp muốn dùng. Esc để giữ phím cũ."
            : "Bấm vào phím tắt rồi nhấn tổ hợp mới. Cần ít nhất một phím Ctrl, ⌘, Alt hoặc Shift."}
        </p>
        {isMacPlatform() && (
          <p className="hint">⌥⌘Space mở ô tìm kiếm của Finder, nên phím tắt mặc định trên macOS là ⌥⇧⌘D.</p>
        )}
      </section>

      <UpdateSection />

      <section>
        <button type="button" className="text-btn danger-text" onClick={() => void getCurrentWindow().close()}>
          Thoát
        </button>
        {startupMs != null && <p className="hint">Lần mở này: {startupMs} ms</p>}
      </section>
    </div>
  );
}

function UpdateSection() {
  const [version, setVersion] = useState<string | null>(null);
  const [phase, setPhase] = useState<UpdatePhase>({ state: "idle" });
  const dev = !updatesEnabled();
  const busy = phase.state === "checking" || phase.state === "downloading" || phase.state === "ready";

  useEffect(() => subscribeUpdate(setPhase), []);
  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    void getVersion().then(setVersion).catch(() => setVersion(null));
  }, []);

  return (
    <section>
      <h2>Cập nhật</h2>
      <p className="hint">{version ? `Phiên bản ${version}` : "Phiên bản 0.1.1"}</p>
      <p className="hint">{dev ? updateStatusText({ state: "dev" }) : updateStatusText(phase)}</p>
      <button
        type="button"
        className="text-btn guide-replay"
        disabled={dev || busy}
        onClick={() => void installAvailableUpdate()}
      >
        Kiểm tra bản mới
      </button>
    </section>
  );
}

function EffectPreview({ token }: { token: number }) {
  const effect = useSettingsStore((state) => state.settings.effect);
  const sinkTint = useSettingsStore((state) => state.settings.sinkTint);
  const sound = useSettingsStore((state) => state.settings.sound);
  const reduced = useUiStore((state) => state.reducedMotion);
  const [done, setDone] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const slotRef = useRef<HTMLSpanElement>(null);
  const flow = effect === "glowslide";

  useEffect(() => {
    if (token === 0) return;
    setDone(false);
    setCelebrate(false);
    const timer = window.setTimeout(() => {
      setDone(true);
      setCelebrate(true);
      if (sound) playTick();
      const current = useSettingsStore.getState().settings.effect;
      if (!reduced && current === "spark" && slotRef.current) sparkFrom(slotRef.current, accentColors());
    }, 40);
    return () => window.clearTimeout(timer);
  }, [token, reduced, sound]);

  return (
    <div className="preview">
      <motion.div animate={flow && done && !reduced ? { y: 26 } : { y: 0 }} transition={{ duration: 0.28 }}>
        <div
          className={[
            "card",
            flow && done ? (sinkTint === "plain" ? "sunk-plain" : "sunk-color") : "",
            celebrate && flow && done ? "flash-task" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div className="card-row">
            <span className="check-slot" ref={slotRef}>
              <Checkbox
                done={done}
                animate={celebrate}
                reduced={reduced}
                onToggle={(source) => {
                  const next = !done;
                  setDone(next);
                  setCelebrate(next);
                  if (!next) return;
                  if (sound) playTick();
                  if (!reduced && effect === "spark") sparkFrom(source, accentColors());
                }}
              />
            </span>
            <div className="title-wrap">
              <span className="task-title" data-done={done} data-animate={celebrate && done}>
                Xem trước hiệu ứng
              </span>
            </div>
            </div>
        </div>
      </motion.div>
    </div>
  );
}

function DockPicker({
  dock,
  hinge,
  offset,
  onPick,
}: {
  dock: Dock;
  hinge: Hinge;
  offset: number | null;
  onPick: (dock: Dock, hinge: Hinge, offset: number | null) => void;
}) {
  const along =
    typeof offset === "number" ? offset : isHorizontalDock(dock) ? 0.5 : hinge === "end" ? 1 : 0;
  const pip =
    dock === "left"
      ? { left: 0, top: `${10 + along * 68}%` }
      : dock === "right"
        ? { right: 0, top: `${10 + along * 68}%` }
        : dock === "top"
          ? { top: 0, left: `${10 + along * 62}%` }
          : { bottom: 0, left: `${10 + along * 62}%` };
  const preset = (id: Dock) => DOCK_PRESETS.find((item) => item.id === id)!;
  return (
    <div className="dock-picker" role="group" aria-label="Cạnh màn hình">
      <DockHit preset={preset("top")} pressed={dock === "top"} onPick={onPick} />
      <div className="dock-mid">
        <DockHit preset={preset("left")} pressed={dock === "left"} onPick={onPick} />
        <div className="dock-screen" aria-hidden="true">
          <span className={`dock-pip ${dock}`} style={pip} />
        </div>
        <DockHit preset={preset("right")} pressed={dock === "right"} onPick={onPick} />
      </div>
      <DockHit preset={preset("bottom")} pressed={dock === "bottom"} onPick={onPick} />
    </div>
  );
}

function DockHit({
  preset,
  pressed,
  onPick,
}: {
  preset: (typeof DOCK_PRESETS)[number];
  pressed: boolean;
  onPick: (dock: Dock, hinge: Hinge, offset: number | null) => void;
}) {
  return (
    <button
      type="button"
      className={`dock-hit ${preset.id}`}
      aria-pressed={pressed}
      onClick={() => onPick(preset.id, preset.hinge, preset.offset)}
    >
      {preset.label}
    </button>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" className="toggle-row" aria-pressed={on} onClick={() => onChange(!on)}>
      <span>{label}</span>
      <span className={on ? "switch on" : "switch"} />
    </button>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

