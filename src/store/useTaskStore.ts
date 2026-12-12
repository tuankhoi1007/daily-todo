import { create } from "zustand";
import * as tasksRepo from "../db/tasksRepo";
import { localToday } from "../lib/date";
import { normalizeDeadline } from "../lib/deadline";
import type { DayStat, Task } from "../types";

interface UndoState {
  task: Task;
  timer: number;
}

interface TaskState {
  today: string;
  tasks: Task[];
  /** Tasks planned for a later day. They join `tasks` when their day comes. */
  upcoming: Task[];
  history: DayStat[];
  historyTasks: Task[];
  error: string | null;
  undo: UndoState | null;
  init: () => Promise<void>;
  maybeRollover: () => Promise<void>;
  add: (title: string, date?: string, deadlineAt?: string | null) => Promise<Task | null>;
  moveToToday: (id: string) => Promise<void>;
  toggle: (id: string) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
  updateNote: (id: string, note: string) => Promise<void>;
  setDeadline: (id: string, deadlineAt: string | null) => Promise<void>;
  remove: (id: string) => void;
  undoRemove: () => void;
  reorder: (ids: string[]) => Promise<void>;
  loadHistory: () => Promise<void>;
  loadHistoryDay: (date: string) => Promise<void>;
  bringToToday: (id: string) => Promise<void>;
  reportError: (error: unknown, fallback?: string) => void;
  clearError: () => void;
}

let errorTimer = 0;

function message(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  if (!raw || raw === "[object Object]") return fallback;
  return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw;
}

function byOrder(a: Task, b: Task): number {
  return a.sortOrder - b.sortOrder;
}

function byDay(a: Task, b: Task): number {
  return a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder;
}

/** Puts a task back into whichever list its day belongs to. */
function restore(task: Task, today: string, tasks: Task[], upcoming: Task[]): { tasks: Task[]; upcoming: Task[] } {
  if (task.date > today) return { tasks, upcoming: [...upcoming, task].sort(byDay) };
  return { tasks: [...tasks, { ...task, date: today }].sort(byOrder), upcoming };
}

export const useTaskStore = create<TaskState>((set, get) => {
  const fail = (error: unknown, fallback = "Không lưu được. Đã hoàn tác.") => {
    window.clearTimeout(errorTimer);
    set({ error: message(error, fallback) });
    errorTimer = window.setTimeout(() => set({ error: null }), 3200);
    console.error(error);
  };

  const flushUndo = async () => {
    const pending = get().undo;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    set({ undo: null });
    try {
      await tasksRepo.remove(pending.task.id);
    } catch (error) {
      set(restore(pending.task, get().today, get().tasks, get().upcoming));
      fail(error);
    }
  };

  return {
    today: localToday(),
    tasks: [],
    upcoming: [],
    history: [],
    historyTasks: [],
    error: null,
    undo: null,
    reportError: (error, fallback) => fail(error, fallback ?? "Không lưu được. Thử lại."),
    clearError: () => set({ error: null }),
    init: async () => {
      const today = localToday();
      await tasksRepo.rollover(today);
      const [tasks, upcoming] = await Promise.all([tasksRepo.listByDate(today), tasksRepo.listAfter(today)]);
      set({ today, tasks, upcoming });
    },
    maybeRollover: async () => {
      const today = localToday();
      if (today === get().today) return;
      await tasksRepo.rollover(today);
      const [tasks, upcoming] = await Promise.all([tasksRepo.listByDate(today), tasksRepo.listAfter(today)]);
      const undoId = get().undo?.task.id;
      set({
        today,
        tasks: undoId ? tasks.filter((task) => task.id !== undoId) : tasks,
        upcoming: undoId ? upcoming.filter((task) => task.id !== undoId) : upcoming,
      });
    },
    add: async (title, date, deadlineAt = null) => {
      const trimmed = title.trim();
      if (!trimmed) return null;
      const today = get().today;
      // A day already gone would roll straight back to today, so it lands there.
      const day = date && date > today ? date : today;
      const later = day > today;
      const prevTasks = get().tasks;
      const prevUpcoming = get().upcoming;
      const now = new Date().toISOString();
      const siblings = later ? prevUpcoming.filter((task) => task.date === day) : prevTasks.filter((task) => !task.done);
      const task: Task = {
        id: crypto.randomUUID(),
        title: trimmed,
        note: "",
        date: day,
        done: false,
        doneAt: null,
        sortOrder: (siblings[siblings.length - 1]?.sortOrder ?? 0) + 1000,
        carriedFrom: null,
        carryCount: 0,
        createdAt: now,
        updatedAt: now,
        deadlineAt: normalizeDeadline(deadlineAt),
      };
      if (later) set({ upcoming: [...prevUpcoming, task].sort(byDay) });
      else set({ tasks: [...prevTasks, task] });
      try {
        await tasksRepo.insert(task);
        return task;
      } catch (error) {
        set({ tasks: prevTasks, upcoming: prevUpcoming });
        fail(error);
        return null;
      }
    },
    moveToToday: async (id) => {
      const prevTasks = get().tasks;
      const prevUpcoming = get().upcoming;
      const task = prevUpcoming.find((item) => item.id === id);
      if (!task) return;
      const now = new Date().toISOString();
      const open = prevTasks.filter((item) => !item.done);
      const sortOrder = (open[open.length - 1]?.sortOrder ?? 0) + 1000;
      const moved: Task = { ...task, date: get().today, done: false, doneAt: null, sortOrder, updatedAt: now };
      set({ upcoming: prevUpcoming.filter((item) => item.id !== id), tasks: [...prevTasks, moved] });
      try {
        await tasksRepo.bringToToday(id, get().today, sortOrder, now);
      } catch (error) {
        set({ tasks: prevTasks, upcoming: prevUpcoming });
        fail(error);
      }
    },
    toggle: async (id) => {
      const prev = get().tasks;
      const now = new Date().toISOString();
      set({
        tasks: prev.map((task) =>
          task.id === id
            ? { ...task, done: !task.done, doneAt: task.done ? null : now, updatedAt: now }
            : task,
        ),
      });
      try {
        await tasksRepo.toggle(id, now);
      } catch (error) {
        set({ tasks: prev });
        fail(error);
      }
    },
    setDeadline: async (id, deadlineAt) => {
      const prev = { tasks: get().tasks, upcoming: get().upcoming, historyTasks: get().historyTasks };
      const now = new Date().toISOString();
      const patch = (task: Task) => (task.id === id ? { ...task, deadlineAt, updatedAt: now } : task);
      const touched =
        prev.tasks.some((task) => task.id === id) ||
        prev.upcoming.some((task) => task.id === id) ||
        prev.historyTasks.some((task) => task.id === id);
      if (!touched) return;
      set({
        tasks: prev.tasks.map(patch),
        upcoming: prev.upcoming.map(patch),
        historyTasks: prev.historyTasks.map(patch),
      });
      try {
        await tasksRepo.updateDeadline(id, deadlineAt, now);
      } catch (error) {
        set(prev);
        fail(error);
      }
    },
    rename: async (id, title) => {
      const trimmed = title.trim();
      const prev = get().tasks;
      const current = prev.find((task) => task.id === id);
      if (!current || !trimmed || trimmed === current.title) return;
      const now = new Date().toISOString();
      set({
        tasks: prev.map((task) => (task.id === id ? { ...task, title: trimmed, updatedAt: now } : task)),
      });
      try {
        await tasksRepo.updateTitle(id, trimmed, now);
      } catch (error) {
        set({ tasks: prev });
        fail(error);
      }
    },
    updateNote: async (id, note) => {
      const prev = get().tasks;
      const current = prev.find((task) => task.id === id);
      if (!current || current.note === note) return;
      const now = new Date().toISOString();
      set({
        tasks: prev.map((task) => (task.id === id ? { ...task, note, updatedAt: now } : task)),
      });
      try {
        await tasksRepo.updateNote(id, note, now);
      } catch (error) {
        set({ tasks: prev });
        fail(error);
      }
    },
    remove: (id) => {
      const task = get().tasks.find((item) => item.id === id) ?? get().upcoming.find((item) => item.id === id);
      if (!task) return;
      void flushUndo();
      const timer = window.setTimeout(() => {
        if (get().undo?.task.id === id) void flushUndo();
      }, 5000);
      set({
        tasks: get().tasks.filter((item) => item.id !== id),
        upcoming: get().upcoming.filter((item) => item.id !== id),
        undo: { task, timer },
      });
    },
    undoRemove: () => {
      const pending = get().undo;
      if (!pending) return;
      window.clearTimeout(pending.timer);
      set({ undo: null, ...restore(pending.task, get().today, get().tasks, get().upcoming) });
    },
    reorder: async (ids) => {
      const prev = get().tasks;
      const byId = new Map(prev.map((task) => [task.id, task]));
      const nextIds = new Set(ids);
      const ordered = ids.flatMap((id, index) => {
        const task = byId.get(id);
        return task ? [{ ...task, sortOrder: (index + 1) * 1000 }] : [];
      });
      const rest = prev.filter((task) => !nextIds.has(task.id));
      set({ tasks: [...ordered, ...rest].sort(byOrder) });
      try {
        await tasksRepo.reorder(ids);
      } catch (error) {
        set({ tasks: prev });
        fail(error);
      }
    },
    loadHistory: async () => {
      const history = await tasksRepo.listDatesWithStats(get().today);
      set({ history });
    },
    loadHistoryDay: async (date) => {
      const historyTasks = await tasksRepo.listByDate(date);
      set({ historyTasks });
    },
    bringToToday: async (id) => {
      const prevHistory = get().historyTasks;
      const prevTasks = get().tasks;
      const prevStats = get().history;
      const task = prevHistory.find((item) => item.id === id);
      if (!task) return;
      const now = new Date().toISOString();
      const open = prevTasks.filter((item) => !item.done);
      const sortOrder = (open[open.length - 1]?.sortOrder ?? 0) + 1000;
      const moved: Task = {
        ...task,
        done: false,
        doneAt: null,
        date: get().today,
        sortOrder,
        updatedAt: now,
      };
      set({
        historyTasks: prevHistory.filter((item) => item.id !== id),
        tasks: [...prevTasks, moved],
        history: get().history
          .map((day) =>
            day.date === task.date ? { ...day, done: Math.max(0, day.done - 1), total: Math.max(0, day.total - 1) } : day,
          )
          .filter((day) => day.total > 0),
      });
      try {
        await tasksRepo.bringToToday(id, get().today, sortOrder, now);
      } catch (error) {
        set({ historyTasks: prevHistory, tasks: prevTasks, history: prevStats });
        fail(error);
      }
    },
  };
});
