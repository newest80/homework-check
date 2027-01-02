import { kstToday } from "./dates";
import type { QuizAttempt } from "./queries";
import type { StudyTime } from "./studyTime";

export type DayRecord = { date: string; attempts: QuizAttempt[]; correct: number; total: number; times: StudyTime[]; /** 공부한 시간(초) */ seconds: number };

/** 퀴즈 기록과 공부 시간을 한국시간 날짜별로 묶는다. 최근 날짜가 먼저 오고, 그 날의 기록은 받은 순서(최근 순)를 유지한다. */
export function groupByDay(attempts: QuizAttempt[], times: StudyTime[] = []): DayRecord[] {
  const days = new Map<string, DayRecord>();
  const dayOf = (date: string) => {
    const day = days.get(date) ?? { date, attempts: [], correct: 0, total: 0, times: [], seconds: 0 };
    days.set(date, day);
    return day;
  };
  for (const a of attempts) {
    const day = dayOf(kstToday(Date.parse(a.taken_at)));
    day.attempts.push(a);
    day.correct += a.correct;
    day.total += a.total;
  }
  for (const t of times) {
    const day = dayOf(t.date);
    day.times.push(t);
    day.seconds += t.seconds;
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}
