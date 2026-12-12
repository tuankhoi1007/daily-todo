import type Database from "@tauri-apps/plugin-sql";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    done_at TEXT,
    sort_order REAL NOT NULL,
    carried_from TEXT,
    carry_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deadline_at TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date)",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
];

export async function migrate(db: Database): Promise<void> {
  for (const statement of STATEMENTS) {
    await db.execute(statement);
  }
  const columns = await db.select<{ name: string }[]>("PRAGMA table_info(tasks)");
  if (!columns.some((column) => column.name === "deadline_at")) {
    await db.execute("ALTER TABLE tasks ADD COLUMN deadline_at TEXT");
  }
  const rows = await db.select<{ version: number }[]>(
    "SELECT version FROM schema_migrations WHERE version = 1",
  );
  if (rows.length === 0) {
    await db.execute("INSERT INTO schema_migrations (version, applied_at) VALUES (1, $1)", [
      new Date().toISOString(),
    ]);
  }
}
