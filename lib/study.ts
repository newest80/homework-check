export function shuffle<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type Part = { text: string; mark: boolean };

/** 뜻풀이 안의 핵심 구절 중 처음 나오는 같은 글자를 표시한다(글자 그대로 일치해야 함). */
export function highlightParts(text: string, keys: readonly string[]): Part[] {
  const ranges: [number, number][] = [];
  for (const k of keys) {
    if (!k) continue;
    const i = text.indexOf(k);
    if (i < 0) continue;
    const r: [number, number] = [i, i + k.length];
    if (ranges.some(([s, e]) => r[0] < e && s < r[1])) continue;
    ranges.push(r);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const parts: Part[] = [];
  let pos = 0;
  for (const [s, e] of ranges) {
    if (s > pos) parts.push({ text: text.slice(pos, s), mark: false });
    parts.push({ text: text.slice(s, e), mark: true });
    pos = e;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), mark: false });
  return parts;
}

/** 공백을 무시하고 한글이 정확히 같아야 정답 */
export function isCorrectAnswer(input: string, answer: string): boolean {
  const norm = (s: string) => s.replace(/\s/g, "");
  return norm(input) !== "" && norm(input) === norm(answer);
}

export function score(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct / total) * 100);
}

/** 뜻 고르기 보기: 정답 1개 + 다른 사자성어의 뜻 최대 4개 (5개 미만이면 있는 만큼) */
export function meaningOptions<T extends { id: number; meaning: string }>(answer: T, all: readonly T[], extra = 4): T[] {
  const seen = new Set([answer.meaning]);
  const others: T[] = [];
  for (const x of shuffle(all)) {
    if (x.id === answer.id || seen.has(x.meaning)) continue;
    seen.add(x.meaning);
    others.push(x);
    if (others.length === extra) break;
  }
  return shuffle([answer, ...others]);
}
