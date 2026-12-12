import type { DayStat, Task } from "../types";
import { ROLLOVER_SQL } from "../lib/rollover";
import { getDb } from "./client";

interface TaskRow {
  id: string;
  title: string;
  note: string;
  date: string;
  done: number | boolean;
  done_at: string | null;
  sort_order: number;
  carried_from: string | null;
  carry_count: number;
  created_at: string;
  updated_at: string;
  deadline_at: string | null;
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    date: row.date,
    done: row.done === 1 || row.done === true,
    doneAt: row.done_at,
    sortOrder: row.sort_order,
    carriedFrom: row.carried_from,
    carryCount: row.carry_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deadlineAt: row.deadline_at,
  };
}

const TASK_COLUMNS =
  "id, title, note, date, done, done_at, sort_order, carried_from, carry_count, created_at, updated_at, deadline_at";

export async function listByDate(date: string): Promise<Task[]> {
  const db = await getDb();
  const rows = await db.select<TaskRow[]>(
    `SELECT ${TASK_COLUMNS} FROM tasks WHERE date = $1 ORDER BY sort_order ASC`,
    [date],
  );
  return rows.map(toTask);
}

/** Tasks planned for a later day, soonest first. */
export async function listAfter(date: string): Promise<Task[]> {
  const db = await getDb();
  const rows = await db.select<TaskRow[]>(
    `SELECT ${TASK_COLUMNS} FROM tasks WHERE date > $1 ORDER BY date ASC, sort_order ASC`,
    [date],
  );
  return rows.map(toTask);
}

export async function insert(task: Task): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO tasks
      (id, title, note, date, done, done_at, sort_order, carried_from, carry_count, created_at, updated_at, deadline_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      task.id,
      task.title,
      task.note,
      task.date,
      task.done ? 1 : 0,
      task.doneAt,
      task.sortOrder,
      task.carriedFrom,
      task.carryCount,
      task.createdAt,
      task.updatedAt,
      task.deadlineAt,
    ],
  );
}

export async function updateTitle(id: string, title: string, updatedAt: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET title = $1, updated_at = $2 WHERE id = $3", [title, updatedAt, id]);
}

export async function updateDeadline(id: string, deadlineAt: string | null, updatedAt: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET deadline_at = $1, updated_at = $2 WHERE id = $3", [deadlineAt, updatedAt, id]);
}

export async function updateNote(id: string, note: string, updatedAt: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET note = $1, updated_at = $2 WHERE id = $3", [note, updatedAt, id]);
}

export async function toggle(id: string, updatedAt: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE tasks
     SET done = CASE WHEN done = 1 THEN 0 ELSE 1 END,
         done_at = CASE WHEN done = 1 THEN NULL ELSE $2 END,
         updated_at = $2
     WHERE id = $1`,
    [id, updatedAt],
  );
}

export async function remove(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
}

export async function reorder(ids: string[]): Promise<void> {
  const db = await getDb();
  const updatedAt = new Date().toISOString();
  for (let index = 0; index < ids.length; index += 1) {
    await db.execute("UPDATE tasks SET sort_order = $1, updated_at = $2 WHERE id = $3", [
      (index + 1) * 1000,
      updatedAt,
      ids[index],
    ]);
  }
}

export async function bringToToday(id: string, today: string, sortOrder: number, updatedAt: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE tasks
     SET done = 0, done_at = NULL, date = $1, sort_order = $2, updated_at = $3
     WHERE id = $4`,
    [today, sortOrder, updatedAt, id],
  );
}

export async function rollover(today: string): Promise<void> {
  const db = await getDb();
  await db.execute(ROLLOVER_SQL, [today, new Date().toISOString()]);
}

export async function listDatesWithStats(before: string): Promise<DayStat[]> {
  const db = await getDb();
  const rows = await db.select<{ date: string; done: number; total: number }[]>(
    `SELECT date, SUM(done) AS done, COUNT(*) AS total
     FROM tasks
     WHERE date < $1
     GROUP BY date
     ORDER BY date DESC`,
    [before],
  );
  return rows.map((row) => ({
    date: row.date,
    done: Number(row.done) || 0,
    total: Number(row.total) || 0,
  }));
}
