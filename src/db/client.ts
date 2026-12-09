import Database from "@tauri-apps/plugin-sql";
import { migrate } from "./migrations";

const DB_PATH = "sqlite:glass-daily.db";

let opening: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  if (!opening) {
    opening = Database.load(DB_PATH).then(async (db) => {
      await migrate(db);
      return db;
    });
  }
  return opening;
}
