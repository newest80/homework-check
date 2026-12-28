import { kstToday } from "./dates";
import type { QuizAttempt } from "./queries";

export type DayRecord = { date: string; attempts: QuizAttempt[]; correct: number; total: number };

/** 퀴즈 기록을 한국시간 날짜별로 묶는다. 받은 순서(최근 순)를 그대로 유지한다. */
export function groupByDay(attempts: QuizAttempt[]): DayRecord[] {
  const days = new Map<string, DayRecord>();
  for (const a of attempts) {
    const date = kstToday(Date.parse(a.taken_at));
    const day = days.get(date) ?? { date, attempts: [], correct: 0, total: 0 };
    day.attempts.push(a);
    day.correct += a.correct;
    day.total += a.total;
    days.set(date, day);
  }
  return [...days.values()];
}
