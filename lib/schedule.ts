import { isWeekend, sameWeek, weekday } from "./dates";

export type Role = "child" | "teacher";

export type DefaultTask = {
  id: number;
  title: string;
  position: number;
  active: boolean;
  opens_study: boolean;
};

export type TaskDay = {
  task_id: number;
  weekday: number; // 1=월 … 7=일
  valid_from: string;
  valid_to: string | null;
};

/** 그 날짜에 그 기본 과제가 예정되어 있는가 (요일 설정 + 적용 기간) */
export function isScheduled(taskId: number, date: string, days: TaskDay[]): boolean {
  const wd = weekday(date);
  return days.some(
    (d) =>
      d.task_id === taskId &&
      d.weekday === wd &&
      d.valid_from <= date &&
      (d.valid_to === null || date <= d.valid_to),
  );
}

/** 추천 과제를 통과하면 자동으로 체크할 기본 과제인가 (학습 연결 표시가 있거나 이름에 "사자성어"가 있는 과제) */
export function isIdiomTask(t: Pick<DefaultTask, "title" | "opens_study">): boolean {
  return t.opens_study || t.title.includes("사자성어");
}

/**
 * 체크할 수 있는 날짜인가.
 * - 선생님: 모든 날짜
 * - 아이: 오늘, 그리고 오늘이 토·일요일이면 같은 주 월~금(밀린 과제 보충)
 */
export function canEditDate(role: Role, today: string, date: string): boolean {
  if (role === "teacher") return true;
  if (date === today) return true;
  return isWeekend(today) && sameWeek(date, today) && weekday(date) <= 5;
}
