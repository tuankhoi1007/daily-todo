import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { formatShortcut, isMacPlatform, shortcutFromKeyboard } from "../lib/settings";
import { playTick } from "../lib/sound";
import { accentColors } from "../lib/theme";
import { useSettingsStore } from "../store/useSettingsStore";
import { useUiStore } from "../store/useUiStore";
import type { Anchor, CompletionEffect, SinkTint, Surface, ThemeMode, WindowMaterial } from "../types";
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

const ANCHOR_LABELS: { id: Anchor; label: string }[] = [
  { id: "top-left", label: "Trên trái" },
  { id: "top-right", label: "Trên phải" },
  { id: "bottom-left", label: "Dưới trái" },
  { id: "bottom-right", label: "Dưới phải" },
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
        <h2>Cửa sổ</h2>
        <div className="anchor-grid" role="group" aria-label="Góc neo">
          {ANCHOR_LABELS.map((anchor) => (
            <button
              key={anchor.id}
              type="button"
              aria-pressed={settings.anchor === anchor.id}
              onClick={() => void commitSettings({ anchor: anchor.id, edgeOffset: null })}
            >
              {anchor.label}
            </button>
          ))}
        </div>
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

      <section>
        <button type="button" className="text-btn danger-text" onClick={() => void getCurrentWindow().close()}>
          Thoát
        </button>
        {startupMs != null && <p className="hint">Lần mở này: {startupMs} ms</p>}
      </section>
    </div>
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

