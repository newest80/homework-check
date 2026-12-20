import type { QuizAttempt, IdiomStat, SetStat } from "@/lib/queries";

const MODE_NAME: Record<QuizAttempt["mode"], string> = {
  type: "타자 퀴즈",
  cloze: "빈칸 쓰기",
  match: "이어보기",
  meaning: "뜻 고르기",
};

function when(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

const pct = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);

export default function QuizLog({ attempts, byIdiom, bySet }: { attempts: QuizAttempt[]; byIdiom: IdiomStat[]; bySet: SetStat[] }) {
  if (attempts.length === 0) {
    return <div className="card">아직 푼 기록이 없어요. 사자성어 퀴즈를 끝까지 풀면 여기에 쌓여요.</div>;
  }
  const modes = (Object.keys(MODE_NAME) as QuizAttempt["mode"][]).map((m) => {
    const list = attempts.filter((a) => a.mode === m);
    const total = list.reduce((s, a) => s + a.total, 0);
    const correct = list.reduce((s, a) => s + a.correct, 0);
    return { m, times: list.length, total, correct };
  });
  return (
    <>
      <h2>세트별 학습 기록</h2>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">세트</th>
              <th scope="col">푼 횟수</th>
              <th scope="col">최근 점수</th>
              <th scope="col">최고 점수</th>
              <th scope="col">평균 점수</th>
              <th scope="col">마지막으로 푼 날</th>
            </tr>
          </thead>
          <tbody>
            {bySet.map((s) => (
              <tr key={s.label}>
                <td>{s.label}</td>
                <td>{s.times}번</td>
                <td>
                  <b>{s.last}점</b>
                </td>
                <td className={s.best === 100 ? "good" : ""}>{s.best}점</td>
                <td>{s.avg}점</td>
                <td>{when(s.lastAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>유형별 (최근 {attempts.length}번)</h2>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">유형</th>
              <th scope="col">푼 횟수</th>
              <th scope="col">정답</th>
              <th scope="col">정답률</th>
            </tr>
          </thead>
          <tbody>
            {modes.map((x) => (
              <tr key={x.m}>
                <td>{MODE_NAME[x.m]}</td>
                <td>{x.times}번</td>
                <td>
                  {x.correct} / {x.total}
                </td>
                <td>{x.total ? `${pct(x.correct, x.total)}%` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>사자성어별 (틀린 횟수 많은 순)</h2>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">사자성어</th>
              <th scope="col">푼 횟수</th>
              <th scope="col">정답</th>
              <th scope="col">오답</th>
              <th scope="col">정답률</th>
            </tr>
          </thead>
          <tbody>
            {byIdiom.map((s) => (
              <tr key={s.hangul}>
                <td>{s.hangul}</td>
                <td>{s.tries}번</td>
                <td className="good">{s.correct}</td>
                <td className={s.tries - s.correct > 0 ? "err" : ""}>{s.tries - s.correct}</td>
                <td>{pct(s.correct, s.tries)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>최근에 푼 기록</h2>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">날짜</th>
              <th scope="col">유형</th>
              <th scope="col">범위</th>
              <th scope="col">점수</th>
              <th scope="col">정답</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a) => (
              <tr key={a.id}>
                <td>{when(a.taken_at)}</td>
                <td>{MODE_NAME[a.mode]}</td>
                <td>{a.label || "–"}</td>
                <td>
                  <b>{pct(a.correct, a.total)}점</b>
                </td>
                <td>
                  {a.correct} / {a.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}