export const STUDY_MODES = ["list", "card", "type", "cloze", "match", "meaning"] as const;
export type StudyMode = (typeof STUDY_MODES)[number];
/** 날짜·방식별 공부 시간 합계 */
export type StudyTime = { date: string; mode: StudyMode; seconds: number };

export const STUDY_MODE_NAME: Record<StudyMode, string> = {
  list: "목록",
  card: "카드",
  type: "타자 퀴즈",
  cloze: "빈칸 쓰기",
  match: "이어보기",
  meaning: "뜻 고르기",
};

/** 이만큼 화면을 만지지 않으면 자리를 비운 것으로 보고 시간을 멈춘다 */
export const STUDY_IDLE_MS = 2 * 60_000;
/** 시간을 재는 간격이 이보다 벌어지면 기기가 잠들었던 것이므로 세지 않는다 */
const MAX_GAP_MS = 5_000;

/** 지난번에 잰 때(prev)부터 지금(now)까지 중 공부한 시간(ms) */
export function activeMs(prev: number, now: number, lastInput: number): number {
  if (now - prev > MAX_GAP_MS) return 0;
  return Math.max(0, Math.min(now, lastInput + STUDY_IDLE_MS) - prev);
}

export function formatDuration(seconds: number): string {
  const min = Math.floor(seconds / 60);
  if (min < 1) return "1분 미만";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h}시간`, m && `${m}분`].filter(Boolean).join(" ");
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 브라우저가 보낸 값을 확인한다. 맞지 않으면 null */
export function parseStudyTime(x: unknown): { key: string; mode: StudyMode; seconds: number } | null {
  if (!x || typeof x !== "object") return null;
  const { key, mode, seconds } = x as Record<string, unknown>;
  if (typeof key !== "string" || !UUID.test(key)) return null;
  if (!STUDY_MODES.includes(mode as StudyMode)) return null;
  if (!Number.isInteger(seconds) || (seconds as number) < 1 || (seconds as number) > 86_400) return null;
  return { key, mode: mode as StudyMode, seconds: seconds as number };
}
