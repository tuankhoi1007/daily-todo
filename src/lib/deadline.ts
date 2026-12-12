import type { DeadlineStyle } from "../types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How many deadline objects the edge tab will show before it folds the rest into +N. */
export const EDGE_MARK_CAP = 4;

/** Extra compact-row height when a horizontal dock draws the object on the outer edge. */
export const ISLAND_MARK_ROW = 16;

export type DeadlineTone = "calm" | "soon" | "urgent" | "overdue";

export interface DeadlineMeter {
  /** 1 is a full day or more left. 0 is due or overdue. */
  level: number;
  overdue: boolean;
  tone: DeadlineTone;
  /** Short phrase such as "còn 2 giờ" or "quá hạn 15 phút". */
  label: string;
}

export interface DeadlineTask {
  id: string;
  title: string;
  done: boolean;
  deadlineAt: string | null;
}

export function deadlineMeter(iso: string, now = Date.now()): DeadlineMeter {
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) {
    return { level: 1, overdue: false, tone: "calm", label: "còn nhiều giờ" };
  }
  const remaining = end - now;
  if (remaining <= 0) {
    return { level: 0, overdue: true, tone: "overdue", label: spanLabel(-remaining, true) };
  }
  const level = Math.min(1, remaining / DAY);
  return { level, overdue: false, tone: toneFor(level), label: spanLabel(remaining, false) };
}

export function toneFor(level: number): DeadlineTone {
  if (level <= 2 / 24) return "urgent";
  if (level <= 6 / 24) return "soon";
  return "calm";
}

/** Open tasks with a deadline, soonest first. */
export function deadlineTasks<T extends DeadlineTask>(tasks: T[]): T[] {
  return tasks
    .filter((task) => !task.done && Boolean(task.deadlineAt))
    .sort((a, b) => Date.parse(a.deadlineAt ?? "") - Date.parse(b.deadlineAt ?? ""));
}

export function openDeadlineCount(tasks: DeadlineTask[]): number {
  return tasks.reduce((count, task) => count + (!task.done && task.deadlineAt ? 1 : 0), 0);
}

/** Rail slots the edge chrome needs: the visible marks, plus one if some are folded. */
export function markSlots(count: number): number {
  if (count <= 0) return 0;
  const visible = Math.min(EDGE_MARK_CAP, count);
  return visible + (count > EDGE_MARK_CAP ? 1 : 0);
}

export function islandExtra(dockIsHorizontal: boolean, deadlineRows: number): number {
  if (!dockIsHorizontal) return 0;
  return Math.min(6, Math.max(0, deadlineRows)) * ISLAND_MARK_ROW;
}

export type DeadlinePreset = "hour" | "tonight" | "morning";

/** Local instant for a quick deadline choice. Tonight rolls to tomorrow once the day is over. */
export function presetDeadline(kind: DeadlinePreset, now = new Date()): string {
  if (kind === "hour") return new Date(now.getTime() + HOUR).toISOString();
  if (kind === "tonight") {
    const end = new Date(now);
    end.setHours(23, 59, 0, 0);
    if (end.getTime() <= now.getTime()) end.setDate(end.getDate() + 1);
    return end.toISOString();
  }
  const morning = new Date(now);
  morning.setDate(morning.getDate() + 1);
  morning.setHours(9, 0, 0, 0);
  return morning.toISOString();
}

/** Value for `<input type="datetime-local">`, in the local timezone. */
export function toDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Short label for a chosen deadline: a clock time today, otherwise day and time. */
export function deadlineChip(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Hạn";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return `${hours}:${minutes}`;
  return `${date.getDate()}/${date.getMonth() + 1} ${hours}:${minutes}`;
}

/** A usable instant, or null when the add box has no deadline. */
export function normalizeDeadline(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

export const DEADLINE_STYLE_LABELS: { id: DeadlineStyle; label: string }[] = [
  { id: "battery", label: "Pin" },
  { id: "glass", label: "Cốc nước" },
  { id: "hourglass", label: "Đồng hồ cát" },
];

function spanLabel(ms: number, overdue: boolean): string {
  const prefix = overdue ? "quá hạn" : "còn";
  const abs = Math.max(0, ms);
  if (abs < MINUTE) return overdue ? "quá hạn dưới 1 phút" : "còn dưới 1 phút";
  if (abs < HOUR) return `${prefix} ${Math.max(1, Math.round(abs / MINUTE))} phút`;
  if (abs < DAY) {
    const hours = Math.floor(abs / HOUR);
    const minutes = Math.round((abs - hours * HOUR) / MINUTE);
    if (minutes >= 60) return `${prefix} ${hours + 1} giờ`;
    if (minutes < 5 || hours >= 10) return `${prefix} ${hours} giờ`;
    return `${prefix} ${hours} giờ ${minutes} phút`;
  }
  const days = Math.max(1, Math.round(abs / DAY));
  return `${prefix} ${days} ngày`;
}
