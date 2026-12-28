import { describe, expect, it } from "vitest";
import type { QuizAttempt } from "@/lib/queries";
import { groupByDay } from "@/lib/record";

const at = (id: number, taken_at: string, correct: number): QuizAttempt => ({ id, taken_at, mode: "type", label: "1세트", total: 5, correct });

describe("날짜별 기록", () => {
  it("한국시간 자정을 기준으로 나누고 최근 날짜가 먼저 온다", () => {
    const days = groupByDay([
      at(3, "2026-12-28T15:10:00+00:00", 5), // 29일 0시 10분
      at(2, "2026-12-28T14:50:00+00:00", 3), // 28일 23시 50분
      at(1, "2026-12-27T15:00:00+00:00", 4), // 28일 0시
    ]);
    expect(days.map((d) => [d.date, d.attempts.map((a) => a.id), d.correct, d.total])).toEqual([
      ["2026-12-29", [3], 5, 5],
      ["2026-12-28", [2, 1], 7, 10],
    ]);
  });
  it("기록이 없으면 빈 목록", () => {
    expect(groupByDay([])).toEqual([]);
  });
});
