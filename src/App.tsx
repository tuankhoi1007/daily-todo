import { useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { boot } from "./boot";
import { CompactCard } from "./components/CompactCard";
import { EdgeTab } from "./components/EdgeTab";
import { ExpandedPanel } from "./components/ExpandedPanel";
import { Guide } from "./components/Guide";
import { useSettingsStore } from "./store/useSettingsStore";
import { isHorizontalDock } from "./types";
import { useTaskStore } from "./store/useTaskStore";
import { useUiStore } from "./store/useUiStore";
import "./styles/globals.css";

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export default function App() {
  const ready = useUiStore((state) => state.ready);
  const phase = useUiStore((state) => state.phase);
  const bootError = useUiStore((state) => state.bootError);
  const flash = useUiStore((state) => state.allDoneFlash);
  const tasks = useTaskStore((state) => state.tasks);
  const allDone = tasks.length > 0 && tasks.every((task) => task.done);
  const dock = useSettingsStore((state) => state.settings.dock);
  const edgeHint = useSettingsStore((state) => state.settings.edgeHint);
  const lastShape = useRef<"edge" | "compact" | "expanded" | "guide">("edge");

  useEffect(() => {
    if (!inTauri) return;
    void boot();
    const blockMenu = (event: MouseEvent) => event.preventDefault();
    window.addEventListener("contextmenu", blockMenu);
    return () => window.removeEventListener("contextmenu", blockMenu);
  }, []);

  useEffect(() => {
    if (!ready || !inTauri) return;
    if (useUiStore.getState().phase === "hidden") return;
    void getCurrentWindow().show().catch(() => undefined);
  }, [ready]);

  if (!inTauri) {
    return (
      <div className="stage">
        <div className="glass boot-error">
          <p>Glass Daily chạy trong cửa sổ desktop.</p>
        </div>
      </div>
    );
  }
  if (!ready) return null;
  if (bootError) {
    return (
      <div className="stage">
        <div className="glass boot-error">
          <p>{bootError}</p>
        </div>
      </div>
    );
  }

  if (phase === "edge" || phase === "compact" || phase === "expanded" || phase === "guide") lastShape.current = phase;
  const shape = lastShape.current;
  const motion = phase === "leaving" ? " leaving" : " entering";
  const flags = shape === "expanded" || shape === "guide" ? "" : `${allDone ? " all-done" : ""}${flash ? " flash" : ""}`;
  return (
    <div className="stage" data-dock={dock} data-axis={isHorizontalDock(dock) ? "horizontal" : "vertical"}>
      {phase === "hidden" && edgeHint && <div className="edge-hint" aria-hidden="true" />}
      {phase !== "hidden" && shape === "guide" && (
        <div className={`glass glass-guide${motion}`}>
          <Guide />
        </div>
      )}
      {phase !== "hidden" && shape === "edge" && (
        <div className={`glass glass-edge${motion}${flags}`}>
          <EdgeTab />
        </div>
      )}
      {phase !== "hidden" && shape === "compact" && (
        <div className={`glass glass-compact${motion}${flags}`}>
          <CompactCard />
        </div>
      )}
      {phase !== "hidden" && shape === "expanded" && (
        <div className={`glass glass-panel${motion}`}>
          <ExpandedPanel />
        </div>
      )}
    </div>
  );
}
