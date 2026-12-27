// 퀴즈 기록을 분석해 복습이 필요한 사자성어와 풀이 방식을 고른다. (DB를 모르는 순수 계산)
import { kstToday } from "./dates";

export type AssignMode = "type" | "cloze" | "meaning";
export const ASSIGN_MODES: AssignMode[] = ["type", "cloze", "meaning"];
export const ASSIGN_MODE_NAME: Record<AssignMode, string> = { type: "타자 퀴즈", cloze: "빈칸 쓰기", meaning: "뜻 고르기" };
export const MAX_ASSIGN = 40;
/** 추천 과제는 전체를 100점으로 이만큼 풀어야 통과 */
export const PASS_COUNT = 3;

export type AnswerRow = { hangul: string; correct: boolean; given: string | null; mode: string; taken_at: string };

export type Recommendation = {
  hangul: string;
  /** 지금까지의 정답률(%). 안 풀어 봤으면 null */
  rate: number | null;
  score: number; // 정답률이 같을 때 클수록 먼저 복습
  tries: number;
  wrong: number;
  reasons: string[];
  /** 방식별 가장 최근 정답 여부. 안 풀어 봤으면 없음 */
  latest: Partial<Record<AssignMode, boolean>>;
};

/** 며칠 연속 첫 풀이에 맞혔는지에 따른 다음 복습 간격(일) */
const REVIEW_DAYS = [1, 2, 4, 7, 14];
/** 이만큼 지난 기록은 절반만 반영한다(일) */
const HALF_LIFE = 7;

const dayGap = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));

/**
 * 같은 날 되풀이해 푼 것은 방금 본 정답을 옮겨 쓴 것일 수 있어,
 * 날마다 "첫 풀이"의 결과로 기억하고 있는지를 판단한다.
 */
function analyzeOne(hangul: string, rows: AnswerRow[], known: Set<string>, today: string): Recommendation {
  if (rows.length === 0) return { hangul, rate: null, score: 0, tries: 0, wrong: 0, reasons: ["아직 안 풀어 봄"], latest: {} };

  const first = new Map<string, boolean>(); // 날짜 → 첫 풀이 정답 여부
  const latest: Recommendation["latest"] = {};
  const mixed = new Map<string, number>();
  for (const r of rows) {
    const day = kstToday(Date.parse(r.taken_at));
    if (!first.has(day)) first.set(day, r.correct);
    if ((ASSIGN_MODES as string[]).includes(r.mode)) latest[r.mode as AssignMode] = r.correct;
    if (!r.correct && r.given && r.given !== hangul && known.has(r.given)) mixed.set(r.given, (mixed.get(r.given) ?? 0) + 1);
  }

  const days = [...first.entries()];
  let weight = 0;
  let missed = 0;
  for (const [day, ok] of days) {
    const w = 0.5 ** (dayGap(day, today) / HALF_LIFE);
    weight += w;
    if (!ok) missed += w;
  }
  let streak = 0;
  while (streak < days.length && days[days.length - 1 - streak][1]) streak++;
  const idle = dayGap(days[days.length - 1][0], today);
  const interval = REVIEW_DAYS[Math.min(streak, REVIEW_DAYS.length - 1)];
  const missedDays = days.filter(([, ok]) => !ok).length;

  const reasons: string[] = [];
  if (streak === 0) reasons.push("가장 최근 날 첫 풀이에서 틀림");
  if (missedDays > 0) reasons.push(`푼 날 ${days.length}일 중 ${missedDays}일은 첫 풀이에서 틀림`);
  if (idle >= interval) reasons.push(`${idle}일째 안 풂`);
  for (const [other, n] of [...mixed].sort((a, b) => b[1] - a[1]).slice(0, 2)) reasons.push(`"${other}"과(와) 헷갈림 ${n}번`);
  if (reasons.length === 0) reasons.push("잘 외우고 있음");

  const wrong = rows.filter((r) => !r.correct).length;
  return {
    hangul,
    rate: Math.round(((rows.length - wrong) / rows.length) * 100),
    score: Math.round((missed / weight) * 60 + (streak === 0 ? 25 : 0) + Math.min(idle / interval, 2) * 10),
    tries: rows.length,
    wrong,
    reasons,
    latest,
  };
}

/** 안 풀어 본 것은 틀린 적 있는 것 뒤, 다 맞힌 것(100%) 앞에 둔다 */
const rateKey = (r: Recommendation) => r.rate ?? 99.5;

/** 정답률이 낮은 것부터 늘어놓는다. 같으면 최근 기억 상태(score)가 나쁜 것, 그다음 받은 순서(교재 번호순). */
export function recommend(hanguls: readonly string[], answers: readonly AnswerRow[], today: string): Recommendation[] {
  const known = new Set([...hanguls, ...answers.map((a) => a.hangul)]);
  const by = new Map<string, AnswerRow[]>();
  for (const a of [...answers].sort((x, y) => Date.parse(x.taken_at) - Date.parse(y.taken_at))) {
    const list = by.get(a.hangul);
    if (list) list.push(a);
    else by.set(a.hangul, [a]);
  }
  return [...new Set(hanguls)].map((h) => analyzeOne(h, by.get(h) ?? [], known, today)).sort((a, b) => rateKey(a) - rateKey(b) || b.score - a.score);
}

/** 뜻 고르기 → 타자 퀴즈 → 빈칸 쓰기 순으로 어려워진다고 보고, 고른 사자성어에 맞는 단계를 권한다. */
export function recommendMode(picked: readonly Recommendation[]): { mode: AssignMode; reason: string } {
  const n = picked.length;
  const untried = picked.filter((p) => p.tries === 0).length;
  if (n > 0 && untried * 2 > n) return { mode: "meaning", reason: `처음 보는 것이 ${untried}개라 뜻부터 익히는 것이 좋아요.` };
  const known = (m: AssignMode) => picked.filter((p) => p.latest[m]).length;
  if (known("type") < n * 0.8) return { mode: "type", reason: `타자 퀴즈로 최근에 맞힌 것이 ${n}개 중 ${known("type")}개예요.` };
  if (known("cloze") < n * 0.8) return { mode: "cloze", reason: `타자 퀴즈는 잘해요. 빈칸 쓰기로 최근에 맞힌 것은 ${n}개 중 ${known("cloze")}개예요.` };
  return { mode: "type", reason: "두 쓰기 방식을 모두 잘해서 타자 퀴즈로 복습하면 돼요." };
}
