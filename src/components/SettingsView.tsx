import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { installAvailableUpdate, subscribeUpdate, updateStatusText, updatesEnabled, type UpdatePhase } from "../lib/updates";
import { formatShortcut, isMacPlatform, isModifierKey, shortcutFromKeyboard, shortcutProblem } from "../lib/settings";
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
  { id: "liquid", name: "Liquid Check", detail: "Dấu tick lan từ giữa rồi gạch ngang tiêu đề." },
  { id: "spark", name: "Spark Burst", detail: "Tia sáng bung ra từ ô đánh dấu." },
  { id: "glowslide", name: "Glow & Slide", detail: "Hàng phát sáng rồi trượt xuống nhóm đã xong." },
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
  const [captureProblem, setCaptureProblem] = useState<string | null>(null);
  const captureCommitted = useRef(false);

  useEffect(() => {
    if (!capturing) return;
    captureCommitted.current = false;
    setCaptureProblem(null);
    // Key presses only reach the page while the widget window holds focus.
    if ("__TAURI_INTERNALS__" in window) void getCurrentWindow().setFocus().catch(() => undefined);
    void suspendShortcut();
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape" && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        setCapturing(false);
        return;
      }
      if (isModifierKey(event)) return;
      const shortcut = shortcutFromKeyboard(event);
      if (!shortcut) {
        setCaptureProblem(shortcutProblem(event));
        return;
      }
      captureCommitted.current = true;
      setCaptureProblem(null);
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
      setCaptureProblem(null);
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
        <h2>Giao diện</h2>
        <SettingRow label="Nền">
          <Segmented
            value={settings.surface}
            options={[
              { id: "glass" as Surface, label: "Kính" },
              { id: "island" as Surface, label: "Island" },
            ]}
            onChange={(surface) => void commitSettings({ surface })}
          />
        </SettingRow>
        <SettingRow label="Kiểu màu">
          <Segmented
            value={settings.theme}
            options={[
              { id: "system" as ThemeMode, label: "Theo hệ thống" },
              { id: "dark" as ThemeMode, label: "Tối" },
              { id: "light" as ThemeMode, label: "Sáng" },
            ]}
            onChange={(theme) => void commitSettings({ theme })}
          />
        </SettingRow>
        {settings.surface === "glass" && (
          <SettingRow label="Kính cửa sổ">
            <Segmented
              value={settings.material}
              options={[
                { id: "clear" as WindowMaterial, label: "Trong suốt" },
                { id: "blur" as WindowMaterial, label: "Blur" },
                { id: "acrylic" as WindowMaterial, label: "Mờ đục" },
              ]}
              onChange={(material) => void commitSettings({ material })}
            />
          </SettingRow>
        )}
        <h2 className="sub-head">Màu nhấn</h2>
        <div className="swatches">
          {ACCENTS.map((accent) => (
            <button
              key={accent.name}
              type="button"
              className="swatch"
              aria-label={accent.name}
              title={accent.name}
              aria-pressed={settings.accentFrom === accent.from}
              style={{ background: `linear-gradient(135deg, ${accent.from}, ${accent.to} 71%)` }}
              onClick={() => void commitSettings({ accentFrom: accent.from, accentTo: accent.to })}
            >
              {settings.accentFrom === accent.from && (
                <svg viewBox="0 0 15 15" aria-hidden="true">
                  <path d="M3.13 7.5 5.69 10.06 11.88 4.06" />
                </svg>
              )}
            </button>
          ))}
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
        <Toggle
          label="Tự thu gọn khi bấm ra ngoài"
          on={settings.collapseOnBlur}
          onChange={(collapseOnBlur) => void commitSettings({ collapseOnBlur })}
        />
        <Toggle
          label="Chạy khi đăng nhập"
          on={settings.autostart}
          onChange={(autostart) => void commitSettings({ autostart })}
        />
        <div className="setting-row shortcut-row">
          <p>Phím tắt hiện/ẩn từ mọi ứng dụng</p>
          <button
            type="button"
            className={capturing ? "keycap active" : "keycap"}
            onClick={() => setCapturing((value) => !value)}
          >
            {capturing ? "Nhấn tổ hợp…" : formatShortcut(settings.shortcut)}
          </button>
        </div>
        {(capturing || captureProblem) && (
          <p className={captureProblem ? "hint warn" : "hint"}>
            {captureProblem ?? "Bấm tổ hợp muốn dùng. Esc để giữ phím cũ."}
          </p>
        )}
        {isMacPlatform() && capturing && !captureProblem && (
          <p className="hint">⌥⌘Space mở ô tìm kiếm của Finder, nên phím tắt mặc định trên macOS là ⌥⇧⌘D.</p>
        )}
      </section>

      <section>
        <h2>Danh sách việc</h2>
        <Toggle
          label="Thu gọn nhóm đã xong"
          on={settings.doneCollapsed}
          onChange={(doneCollapsed) => void commitSettings({ doneCollapsed })}
        />
        <h2 className="sub-head">Dấu hạn chót</h2>
        <div className="deadline-table" role="radiogroup" aria-label="Kiểu dấu hạn chót">
          <div className="deadline-levels" aria-hidden="true">
            <span />
            {DEADLINE_LEVELS.map((level) => (
              <span key={level.label}>{level.label}</span>
            ))}
          </div>
          {DEADLINE_STYLE_LABELS.map((style) => (
            <button
              key={style.id}
              type="button"
              role="radio"
              aria-checked={settings.deadlineStyle === style.id}
              className={settings.deadlineStyle === style.id ? "deadline-style selected" : "deadline-style"}
              onClick={() => void commitSettings({ deadlineStyle: style.id })}
            >
              <strong>{style.label}</strong>
              {DEADLINE_LEVELS.map((level) => (
                <span key={level.label} className="deadline-cell">
                  <DeadlineMark style={style.id} size={19} preview={level} />
                </span>
              ))}
            </button>
          ))}
        </div>
        <p className="hint">Việc có hạn hiện một vật nhỏ. Mực là thời gian còn lại trong 24 giờ. Quá hạn thì vật đổi màu.</p>
      </section>

      <section>
        <h2>Hiệu ứng khi xong</h2>
        {demoToken > 0 && <EffectPreview token={demoToken} />}
        {EFFECTS.map((effect) => (
          <div key={effect.id} className={settings.effect === effect.id ? "choice selected" : "choice"}>
            <button type="button" className="choice-main" onClick={() => void commitSettings({ effect: effect.id })}>
              <span className="choice-radio" aria-hidden="true" />
              <span className="choice-copy">
                <strong>{effect.name}</strong>
                <span>{effect.detail}</span>
              </span>
            </button>
            <button type="button" className="text-btn" onClick={() => tryEffect(effect.id)}>
              Xem thử
            </button>
          </div>
        ))}
        {settings.effect === "glowslide" && (
          <SettingRow label="Khi việc chìm xuống">
            <Segmented
              value={settings.sinkTint}
              options={[
                { id: "color" as SinkTint, label: "Có màu" },
                { id: "plain" as SinkTint, label: "Không màu" },
              ]}
              onChange={(sinkTint) => void commitSettings({ sinkTint })}
            />
          </SettingRow>
        )}
        <Toggle label="Âm thanh tick" on={settings.sound} onChange={(sound) => void commitSettings({ sound })} />
      </section>

      <UpdateSection />

      <section className="settings-foot">
        <button type="button" className="text-btn" onClick={() => void startGuide()}>
          Xem lại hướng dẫn
        </button>
        <button type="button" className="text-btn danger-text" onClick={() => void getCurrentWindow().close()}>
          Thoát
        </button>
        {import.meta.env.DEV && startupMs != null && <p className="hint">Lần mở này: {startupMs} ms</p>}
      </section>
    </div>
  );
}

const DEADLINE_LEVELS = [
  { level: 0.72, overdue: false, tone: "calm" as const, label: "còn 17 giờ" },
  { level: 0.12, overdue: false, tone: "urgent" as const, label: "còn 3 giờ" },
  { level: 0, overdue: true, tone: "overdue" as const, label: "quá hạn 20 phút" },
];

function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="setting-row">
      <span>{label}</span>
      {children}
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
      <div className="update-card">
        <strong>Glass Daily {version ?? ""}</strong>
        <div className="update-line">
          <span>{dev ? updateStatusText({ state: "dev" }) : updateStatusText(phase)}</span>
          <button type="button" className="chip-btn" disabled={dev || busy} onClick={() => void installAvailableUpdate()}>
            Kiểm tra cập nhật
          </button>
        </div>
      </div>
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

