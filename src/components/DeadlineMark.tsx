import { useEffect, useId, useState } from "react";
import { deadlineMeter, type DeadlineMeter } from "../lib/deadline";
import type { DeadlineStyle } from "../types";

export function DeadlineMark({
  style,
  deadlineAt,
  preview,
  taskTitle,
  size = 16,
  onPreview,
}: {
  style: DeadlineStyle;
  deadlineAt?: string | null;
  preview?: DeadlineMeter;
  taskTitle?: string;
  size?: number;
  onPreview?: (label: string | null) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (preview || !deadlineAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [deadlineAt, preview]);

  const meter = preview ?? (deadlineAt ? deadlineMeter(deadlineAt, now) : null);
  if (!meter) return null;
  const spoken = taskTitle ? `${taskTitle}. ${meter.label}` : meter.label;

  return (
    <button
      type="button"
      className="deadline-mark"
      data-tone={meter.tone}
      data-style={style}
      data-open={open || undefined}
      style={{ width: size, height: size }}
      aria-label={spoken}
      tabIndex={preview ? -1 : undefined}
      onPointerEnter={() => onPreview?.(meter.label)}
      onPointerLeave={() => {
        if (!open) onPreview?.(null);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        const next = !open;
        setOpen(next);
        onPreview?.(next ? meter.label : null);
      }}
    >
      {style === "battery" && <Battery level={meter.level} />}
      {style === "glass" && <Water level={meter.level} />}
      {style === "hourglass" && <Hourglass level={meter.level} />}
      <span className="deadline-label">{meter.label}</span>
    </button>
  );
}

function Battery({ level }: { level: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 22 14" className="glyph" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <rect x="1.5" y="1.7" width="16" height="10.6" rx="1.8" />
        </clipPath>
      </defs>
      <rect className="shell" x="1" y="1.2" width="17" height="11.6" rx="2.4" />
      <rect className="nub" x="18.5" y="4.7" width="2.1" height="4.6" rx="0.7" />
      <g clipPath={`url(#${id})`}>
        <rect className="fill" x="1.5" y="1.7" width="16" height="10.6" style={{ transform: `scaleX(${Math.max(level, 0)})` }} />
      </g>
    </svg>
  );
}

function Water({ level }: { level: number }) {
  const id = useId().replace(/:/g, "");
  const surface = 17.2 - 12.4 * level;
  return (
    <svg viewBox="0 0 16 20" className="glyph" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <path d="M4.15 3.1h7.7L10.7 16.6c-.08.7-.68 1.2-1.38 1.2H6.68c-.7 0-1.3-.5-1.38-1.2z" />
        </clipPath>
      </defs>
      <path className="shell" d="M3.3 2.2h9.4L11.15 16.8a1.7 1.7 0 0 1-1.68 1.45H6.53a1.7 1.7 0 0 1-1.68-1.45z" />
      <g clipPath={`url(#${id})`}>
        <rect className="fill" x="3" y="2.4" width="10" height="15.2" style={{ transform: `scaleY(${Math.max(level, 0)})` }} />
        {level > 0.04 && <ellipse className="wave" cx="8" cy={surface} rx="3.1" ry="0.65" />}
      </g>
    </svg>
  );
}

function Hourglass({ level }: { level: number }) {
  const id = useId().replace(/:/g, "");
  const top = Math.max(level, 0);
  const bottom = Math.max(1 - level, 0);
  return (
    <svg viewBox="0 0 16 20" className="glyph" aria-hidden="true">
      <defs>
        <clipPath id={`${id}t`}>
          <path d="M3.3 2.4h9.4L8 9.15z" />
        </clipPath>
        <clipPath id={`${id}b`}>
          <path d="M8 10.85 12.7 17.6H3.3z" />
        </clipPath>
      </defs>
      <path className="frame" d="M3.2 1.4h9.6M3.2 18.6h9.6" />
      <path className="frame" d="M3.5 2.5 8 9.2 12.5 2.5M3.5 17.5 8 10.8 12.5 17.5" />
      <g clipPath={`url(#${id}t)`}>
        <rect className="fill" x="3" y={9.15 - 6.7 * top} width="10" height={6.7 * top} />
      </g>
      <g clipPath={`url(#${id}b)`}>
        <rect className="fill" x="3" y={17.6 - 6.7 * bottom} width="10" height={6.7 * bottom} />
      </g>
      {top > 0.05 && top < 0.97 && <rect className="stream" x="7.55" y="9.15" width="0.9" height="1.7" />}
    </svg>
  );
}
