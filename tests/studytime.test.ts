import { describe, expect, it } from "vitest";
import type { QuizAttempt } from "@/lib/queries";
import { groupByDay } from "@/lib/record";
import { activeMs, formatDuration, parseStudyTime, STUDY_IDLE_MS } from "@/lib/studyTime";

describe("공부 시간 재기", () => {
  it("쓰고 있는 동안만 센다", () => {
    expect(activeMs(10_000, 11_000, 9_000)).toBe(1_000);
  });
  it("오래 만지지 않으면 멈춘다", () => {
    expect(activeMs(STUDY_IDLE_MS - 400, STUDY_IDLE_MS + 600, 0)).toBe(400);
    expect(activeMs(STUDY_IDLE_MS + 1_000, STUDY_IDLE_MS + 2_000, 0)).toBe(0);
  });
  it("기기가 잠들었던 시간은 세지 않는다", () => {
    expect(activeMs(0, 60_000, 0)).toBe(0);
  });
});

describe("공부 시간 표시", () => {
  it("시간과 분으로 쓴다", () => {
    expect([30, 60, 725, 3600, 3900].map(formatDuration)).toEqual(["1분 미만", "1분", "12분", "1시간", "1시간 5분"]);
  });
  it("퀴즈를 풀지 않은 날도 날짜 순서에 맞게 들어간다", () => {
    const quiz: QuizAttempt = { id: 1, taken_at: "2026-12-28T03:00:00+00:00", mode: "type", label: "", total: 5, correct: 5 };
    const days = groupByDay([quiz], [
      { date: "2026-12-29", mode: "card", seconds: 100 },
      { date: "2026-12-28", mode: "list", seconds: 60 },
      { date: "2026-12-28", mode: "type", seconds: 30 },
    ]);
    expect(days.map((d) => [d.date, d.attempts.length, d.seconds])).toEqual([
      ["2026-12-29", 0, 100],
      ["2026-12-28", 1, 90],
    ]);
  });
});

describe("보낸 값 확인", () => {
  const ok = { key: "3f2c1b1a-0000-4000-8000-1234567890ab", mode: "card", seconds: 30 };
  it("맞는 값만 받는다", () => {
    expect(parseStudyTime(ok)).toEqual(ok);
    for (const bad of [null, { ...ok, key: "x" }, { ...ok, mode: "etc" }, { ...ok, seconds: 0 }, { ...ok, seconds: 1.5 }, { ...ok, seconds: 90_000 }]) {
      expect(parseStudyTime(bad)).toBeNull();
    }
  });
});
