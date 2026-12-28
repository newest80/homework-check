import { describe, expect, it } from "vitest";
import { safe, OFFLINE_MESSAGE } from "../lib/safe";
import { addDays, isValidDate, isWeekend, kstToday, weekDates, weekStart, weekday } from "@/lib/dates";
import { canEditDate, isScheduled, type TaskDay } from "@/lib/schedule";
import { hashPin, signSession, teacherPinOk, verifyPinHash, verifySession } from "@/lib/auth";
import { highlightParts, isCorrectAnswer, meaningOptions, score } from "@/lib/study";

describe("dates (KST)", () => {
  it("KST 날짜는 UTC보다 9시간 앞선다", () => {
    expect(kstToday(Date.parse("2026-12-19T15:30:00Z"))).toBe("2026-12-20");
    expect(kstToday(Date.parse("2026-12-19T14:59:00Z"))).toBe("2026-12-19");
  });
  it("요일: 1=월 … 7=일", () => {
    expect(weekday("2026-12-21")).toBe(1); // 월
    expect(weekday("2026-12-20")).toBe(7); // 일
    expect(weekday("2026-12-19")).toBe(6); // 토
  });
  it("주 시작은 월요일", () => {
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekDates("2026-12-17")[0]).toBe("2026-12-14");
    expect(weekDates("2026-12-17")[6]).toBe("2026-12-20");
  });
  it("월말·연말 경계", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-12-19")).toBe(true);
  });
  it("주말 판별", () => {
    expect(isWeekend("2026-12-19")).toBe(true);
    expect(isWeekend("2026-12-18")).toBe(false);
  });
});

describe("요일 설정 적용 기간", () => {
  const days: TaskDay[] = [
    { task_id: 1, weekday: 1, valid_from: "2026-12-01", valid_to: "2026-12-13" },
    { task_id: 1, weekday: 2, valid_from: "2026-12-14", valid_to: null },
  ];
  it("바꾼 날부터 적용되고 지난 날은 그때 설정대로", () => {
    expect(isScheduled(1, "2026-12-07", days)).toBe(true); // 예전 월요일
    expect(isScheduled(1, "2026-12-14", days)).toBe(false); // 바뀐 뒤 월요일
    expect(isScheduled(1, "2026-12-15", days)).toBe(true); // 바뀐 뒤 화요일
    expect(isScheduled(2, "2026-12-15", days)).toBe(false);
  });
});

describe("체크 가능 날짜", () => {
  it("아이: 평일에는 오늘만", () => {
    expect(canEditDate("child", "2026-12-17", "2026-12-17")).toBe(true);
    expect(canEditDate("child", "2026-12-17", "2026-12-16")).toBe(false);
    expect(canEditDate("child", "2026-12-17", "2026-12-18")).toBe(false);
  });
  it("아이: 토·일요일에는 같은 주 월~금 보충 가능, 지난주·다음주는 불가", () => {
    expect(canEditDate("child", "2026-12-19", "2026-12-14")).toBe(true);
    expect(canEditDate("child", "2026-12-20", "2026-12-18")).toBe(true);
    expect(canEditDate("child", "2026-12-19", "2026-12-11")).toBe(false);
    expect(canEditDate("child", "2026-12-20", "2026-12-21")).toBe(false);
  });
  it("선생님: 모든 날짜", () => {
    expect(canEditDate("teacher", "2026-12-17", "2026-01-01")).toBe(true);
  });
});

describe("세션 쿠키", () => {
  const key = "test-secret";
  const now = Date.parse("2026-12-19T00:00:00Z");
  it("서명이 맞으면 통과", () => {
    const t = signSession("child", 3, now, key);
    expect(verifySession(t, now + 1000, key)).toMatchObject({ role: "child", v: 3 });
  });
  it("변조·다른 키·만료는 거부", () => {
    const t = signSession("child", 3, now, key);
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ role: "teacher", v: 3, exp: now + 1e9 })).toString("base64url");
    expect(verifySession(`${forged}.${sig}`, now, key)).toBeNull();
    expect(verifySession(t, now, "other-key")).toBeNull();
    expect(verifySession(t, now + 10 * 60_000, key)).not.toBeNull();
    expect(verifySession(t, now + 12 * 60_000, key)).toBeNull();
    // 유지 시간이 길던 때 만든 쿠키
    expect(verifySession(signSession("teacher", 3, now + 30 * 86_400_000, key), now, key)).toBeNull();
    expect(verifySession(`${body}.`, now, key)).toBeNull();
    expect(verifySession(undefined, now, key)).toBeNull();
  });
});

describe("PIN", () => {
  it("해시는 소금이 달라 매번 다르지만 검증은 통과한다", () => {
    const a = hashPin("123456");
    const b = hashPin("123456");
    expect(a).not.toBe(b);
    expect(verifyPinHash("123456", a)).toBe(true);
    expect(verifyPinHash("123457", a)).toBe(false);
    expect(verifyPinHash("123456", null)).toBe(false);
  });
  it("선생님 PIN은 환경변수와 비교", () => {
    process.env.TEACHER_PIN = "987654";
    expect(teacherPinOk("987654")).toBe(true);
    expect(teacherPinOk("987655")).toBe(false);
    delete process.env.TEACHER_PIN;
    expect(teacherPinOk("987654")).toBe(false);
  });
});

describe("학습 로직", () => {
  it("핵심 구절은 처음 나오는 것만 표시", () => {
    const parts = highlightParts("바로 지금 처음으로 들었음을 나타내는 말.", ["바로 지금", "처음으로 들었음"]);
    expect(parts.filter((p) => p.mark).map((p) => p.text)).toEqual(["바로 지금", "처음으로 들었음"]);
    expect(parts.map((p) => p.text).join("")).toBe("바로 지금 처음으로 들었음을 나타내는 말.");
  });
  it("없는 구절은 무시", () => {
    expect(highlightParts("abc", ["zzz"])).toEqual([{ text: "abc", mark: false }]);
  });
  it("정답은 공백을 무시하고 한글이 정확히 같아야 한다", () => {
    expect(isCorrectAnswer("금시 초문", "금시초문")).toBe(true);
    expect(isCorrectAnswer("금시초분", "금시초문")).toBe(false);
    expect(isCorrectAnswer("", "금시초문")).toBe(false);
  });
  it("점수는 100점 만점", () => {
    expect(score(3, 5)).toBe(60);
    expect(score(0, 0)).toBe(0);
  });
  it("뜻 고르기 보기는 정답 1개 + 다른 뜻 최대 4개, 5개 미만이면 있는 만큼", () => {
    const all = Array.from({ length: 10 }, (_, i) => ({ id: i, meaning: `뜻${i}` }));
    const o = meaningOptions(all[0], all);
    expect(o).toHaveLength(5);
    expect(o.filter((x) => x.id === 0)).toHaveLength(1);
    expect(new Set(o.map((x) => x.meaning)).size).toBe(5);
    expect(meaningOptions(all[0], all.slice(0, 3))).toHaveLength(3);
  });
});

describe("safe (서버 호출이 끊겼을 때)", () => {
  it("성공·실패 결과는 그대로 돌려준다", async () => {
    expect(await safe(Promise.resolve({ ok: true }))).toEqual({ ok: true });
    expect(await safe(Promise.resolve({ ok: false, error: "x" }))).toEqual({ ok: false, error: "x" });
  });
  it("요청이 던지면 offline 실패로 바꾼다", async () => {
    const r = await safe(Promise.reject(new TypeError("Failed to fetch")));
    expect(r).toEqual({ ok: false, offline: true, error: OFFLINE_MESSAGE });
  });
});
