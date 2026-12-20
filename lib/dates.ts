// 모든 날짜는 한국시간(KST) 기준의 'YYYY-MM-DD' 문자열로 다룬다.
const DAY_MS = 86_400_000;

export const WD_LABEL = ["월", "화", "수", "목", "금", "토", "일"] as const;

function parse(d: string): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function kstToday(now: number = Date.now()): string {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
}

export function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(parse(s)).toISOString().slice(0, 10) === s;
}

export function addDays(d: string, n: number): string {
  return new Date(parse(d) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 1=월 … 7=일 */
export function weekday(d: string): number {
  const w = new Date(parse(d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function weekStart(d: string): string {
  return addDays(d, 1 - weekday(d));
}

/** 그 날이 속한 주의 월~일 */
export function weekDates(d: string): string[] {
  const s = weekStart(d);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

export function isWeekend(d: string): boolean {
  return weekday(d) >= 6;
}

export function sameWeek(a: string, b: string): boolean {
  return weekStart(a) === weekStart(b);
}

export function formatDate(d: string): string {
  const [, m, day] = d.split("-").map(Number);
  return `${m}월 ${day}일 (${WD_LABEL[weekday(d) - 1]})`;
}

export function shortDate(d: string): string {
  const [, m, day] = d.split("-").map(Number);
  return `${m}/${day}`;
}
