import { sanitizeSettings, type Settings } from "../lib/settings";
import { getDb } from "./client";

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>("SELECT value FROM settings WHERE key = $1", ["app"]);
  if (!rows[0]) return sanitizeSettings(null);
  try {
    return sanitizeSettings(JSON.parse(rows[0].value));
  } catch {
    return sanitizeSettings(null);
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ["app", JSON.stringify(settings)],
  );
}
