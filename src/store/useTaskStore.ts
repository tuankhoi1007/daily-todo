import { create } from "zustand";
import * as tasksRepo from "../db/tasksRepo";
import { localToday } from "../lib/date";
import type { DayStat, Task } from "../types";

interface UndoState {
  task: Task;
  timer: number;
}

interface TaskState {
  today: string;
  tasks: Task[];
  history: DayStat[];
  historyTasks: Task[];
  error: string | null;
  undo: UndoState | null;
  init: () => Promise<void>;
  maybeRollover: () => Promise<void>;
  add: (title: string) => Promise<void>;
  toggle: (id: string) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
  updateNote: (id: string, note: string) => Promise<void>;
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
      set({ tasks: [...get().tasks, pending.task].sort(byOrder) });
      fail(error);
    }
  };

  return {
    today: localToday(),
    tasks: [],
    history: [],
    historyTasks: [],
    error: null,
    undo: null,
    reportError: (error, fallback) => fail(error, fallback ?? "Không lưu được. Thử lại."),
    clearError: () => set({ error: null }),
    init: async () => {
      const today = localToday();
      await tasksRepo.rollover(today);
      const tasks = await tasksRepo.listByDate(today);
      set({ today, tasks });
    },
    maybeRollover: async () => {
      const today = localToday();
      if (today === get().today) return;
      await tasksRepo.rollover(today);
      const tasks = await tasksRepo.listByDate(today);
      const undoId = get().undo?.task.id;
      set({
        today,
        tasks: undoId ? tasks.filter((task) => task.id !== undoId) : tasks,
      });
    },
    add: async (title) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const prev = get().tasks;
      const now = new Date().toISOString();
      const open = prev.filter((task) => !task.done);
      const task: Task = {
        id: crypto.randomUUID(),
        title: trimmed,
        note: "",
        date: get().today,
        done: false,
        doneAt: null,
        sortOrder: (open[open.length - 1]?.sortOrder ?? 0) + 1000,
        carriedFrom: null,
        carryCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      set({ tasks: [...prev, task] });
      try {
        await tasksRepo.insert(task);
      } catch (error) {
        set({ tasks: prev });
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
      const task = get().tasks.find((item) => item.id === id);
      if (!task) return;
      void flushUndo();
      const timer = window.setTimeout(() => {
        if (get().undo?.task.id === id) void flushUndo();
      }, 5000);
      set({
        tasks: get().tasks.filter((item) => item.id !== id),
        undo: { task, timer },
      });
    },
    undoRemove: () => {
      const pending = get().undo;
      if (!pending) return;
      window.clearTimeout(pending.timer);
      const task = { ...pending.task, date: get().today };
      set({ undo: null, tasks: [...get().tasks, task].sort(byOrder) });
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
