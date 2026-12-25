/** Upcoming rows shown even when the panel is short on room; the list scrolls then. */
export const UPCOMING_MIN = 5;

/** Row height plus the list gap. A row with a deadline chip is 2px taller. */
const ROW = 38;
const DEADLINE_ROW = 40;
/** "Xem thêm" button with its margins and gap. */
const MORE_BUTTON = 36;

/** How many upcoming rows fill `room` pixels, leaving space for "Xem thêm" when some stay hidden. */
export function upcomingPreview(rows: { deadlineAt?: string | null }[], room: number): number {
  let used = 0;
  let fit = 0;
  for (const row of rows) {
    used += row.deadlineAt ? DEADLINE_ROW : ROW;
    if (used <= room - MORE_BUTTON) fit += 1;
  }
  if (used <= room) return rows.length;
  return Math.min(rows.length, Math.max(UPCOMING_MIN, fit));
}
