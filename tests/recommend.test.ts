import { describe, expect, it } from "vitest";
import { recommend, recommendMode, type AnswerRow } from "@/lib/recommend";

const TODAY = "2026-12-27";
const row = (hangul: string, day: string, correct: boolean, more: Partial<AnswerRow> = {}): AnswerRow => ({
  hangul,
  correct,
  given: null,
  mode: "type",
  taken_at: `2026-12-${day}T03:00:00Z`,
  ...more,
});

describe("사자성어 추천", () => {
  it("정답률 낮은 것 → 안 풀어 본 것 → 다 맞힌 것 순서", () => {
    const r = recommend(["잘앎", "새것", "틀림"], [row("잘앎", "26", true), row("잘앎", "27", true), row("틀림", "26", true), row("틀림", "27", false)], TODAY);
    expect(r.map((x) => x.hangul)).toEqual(["틀림", "새것", "잘앎"]);
    expect(r[1].reasons).toEqual(["아직 안 풀어 봄"]);
  });
  it("최근에 맞혔어도 정답률이 낮으면 먼저", () => {
    const rows = [row("낮음", "20", false), row("낮음", "20", false), row("낮음", "27", true), row("높음", "26", true), row("높음", "27", false)];
    const r = recommend(["높음", "낮음"], rows, TODAY);
    expect(r.map((x) => [x.hangul, x.rate])).toEqual([["낮음", 33], ["높음", 50]]);
  });
  it("같은 날 다시 풀어 맞혀도 첫 풀이가 틀렸으면 틀린 날로 본다(입력 순서와 무관)", () => {
    const again = row("가", "27", true, { taken_at: "2026-12-27T04:00:00Z" });
    const [r] = recommend(["가"], [again, row("가", "27", false)], TODAY);
    expect(r.reasons).toContain("가장 최근 날 첫 풀이에서 틀림");
    expect(r.latest.type).toBe(true);
  });
  it("날짜는 한국시간으로 나눈다", () => {
    // UTC로는 같은 26일이지만 한국시간으로는 26일과 27일
    const rows = [row("가", "26", false, { taken_at: "2026-12-26T14:00:00Z" }), row("가", "26", true, { taken_at: "2026-12-26T16:00:00Z" })];
    expect(recommend(["가"], rows, TODAY)[0].reasons).toEqual(["푼 날 2일 중 1일은 첫 풀이에서 틀림"]);
  });
  it("정답률이 같으면 최근 오답을 먼저, 오래 쉰 것을 먼저", () => {
    const wrongs = recommend(["옛", "새"], [row("옛", "01", false), row("옛", "26", true), row("새", "24", false), row("새", "26", true)], TODAY);
    expect(wrongs[0].hangul).toBe("새");
    const idle = recommend(["어제", "한참"], [row("어제", "26", true), row("한참", "20", true)], TODAY);
    expect(idle[0].hangul).toBe("한참");
    expect(idle[0].reasons).toEqual(["7일째 안 풂"]);
  });
  it("다른 사자성어로 잘못 쓴 것만 헷갈림으로 센다", () => {
    const rows = [row("가가", "27", false, { given: "나나" }), row("가가", "27", false, { given: "가가" }), row("가가", "27", false, { given: "ㅇ" })];
    const r = recommend(["가가", "나나"], rows, TODAY).find((x) => x.hangul === "가가")!;
    expect(r.reasons.filter((x) => x.includes("헷갈림"))).toEqual(['"나나"과(와) 헷갈림 1번']);
  });
});

describe("풀이 방식 추천", () => {
  it("뜻 고르기 → 타자 퀴즈 → 빈칸 쓰기 단계로 권한다", () => {
    const mode = (rows: AnswerRow[]) => recommendMode(recommend(["가"], rows, TODAY)).mode;
    expect(mode([])).toBe("meaning");
    expect(mode([row("가", "27", false)])).toBe("type");
    expect(mode([row("가", "27", true)])).toBe("cloze");
    expect(mode([row("가", "27", true), row("가", "27", true, { mode: "cloze" })])).toBe("type");
  });
});
