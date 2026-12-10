const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** Local calendar day. Do not use `toISOString()` — that is UTC and shifts the date in UTC+7. */
export function localToday(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1);
}

export function daysBetween(from: string, to: string): number {
  const ms = parseLocalDate(to).getTime() - parseLocalDate(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function msUntilNextLocalMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

export function formatViDate(iso: string): string {
  const date = parseLocalDate(iso);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()}/${date.getMonth() + 1}`;
}

export function formatStamp(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()}/${date.getMonth() + 1} ${hours}:${minutes}`;
}

export function carryLabel(carriedFrom: string | null, today: string, done: boolean): string | null {
  if (done || !carriedFrom) return null;
  const days = daysBetween(carriedFrom, today);
  if (days <= 0) return null;
  if (days === 1) return "từ hôm qua";
  return `trễ ${days} ngày`;
}

/** The local calendar day `days` after `iso` (negative goes back). */
export function addDays(iso: string, days: number): string {
  const date = parseLocalDate(iso);
  date.setDate(date.getDate() + days);
  return localToday(date);
}

/** Short day name for the add box and the upcoming list. */
export function dayLabel(iso: string, today: string): string {
  const days = daysBetween(today, iso);
  if (days === 0) return "Hôm nay";
  if (days === 1) return "Ngày mai";
  const date = parseLocalDate(iso);
  const short = `${date.getDate()}/${date.getMonth() + 1}`;
  if (days > 1 && days < 7) return `${WEEKDAYS[date.getDay()]}, ${short}`;
  return date.getFullYear() === parseLocalDate(today).getFullYear() ? short : `${short}/${date.getFullYear()}`;
}

/** Days offered in the add box: today, tomorrow and the rest of the coming week. */
export function dayChoices(today: string, count = 7): string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, index));
}
