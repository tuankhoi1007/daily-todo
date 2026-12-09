export interface RolloverInput {
  date: string;
  done: boolean;
  carriedFrom: string | null;
  carryCount: number;
}

/**
 * Mirrors the SQL in `ROLLOVER_SQL`: open tasks from before today move forward,
 * finished tasks stay on the day they were completed, and the original day is kept.
 */
export function rolloverTask<T extends RolloverInput>(task: T, today: string): T {
  if (task.done || task.date >= today) return task;
  return {
    ...task,
    date: today,
    carriedFrom: task.carriedFrom ?? task.date,
    carryCount: task.carryCount + 1,
  };
}

export const ROLLOVER_SQL = `
UPDATE tasks
SET date = $1,
    carried_from = COALESCE(carried_from, date),
    carry_count = carry_count + 1,
    updated_at = $2
WHERE done = 0 AND date < $1
`;
