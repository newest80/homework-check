import { formatDate, kstToday } from "@/lib/dates";
import type { QuizAttempt, IdiomStat, SetStat } from "@/lib/queries";
import type { DayRecord } from "@/lib/record";
import { formatDuration, STUDY_MODE_NAME } from "@/lib/studyTime";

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

function clock(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

const pct = (c: number, t: number) => (t ? Math.round((c / t) * 100) : 0);

const summary = (d: DayRecord) =>
  [
    d.seconds > 0 && `공부 시간 ${formatDuration(d.seconds)}`,
    d.attempts.length > 0 && `${d.attempts.length}번 풀었어요 · 정답 ${d.correct} / ${d.total} (${pct(d.correct, d.total)}%)`,
  ]
    .filter(Boolean)
    .join(" · ");

/** 어떤 방식으로 얼마나 공부했는지, 오래 한 것부터 */
function TimeByMode({ day }: { day: DayRecord }) {
  if (day.times.length === 0) return null;
  const list = [...day.times].sort((a, b) => b.seconds - a.seconds);
  return <p className="muted">{list.map((t) => `${STUDY_MODE_NAME[t.mode]} ${formatDuration(t.seconds)}`).join(" · ")}</p>;
}

function DayTable({ day }: { day: DayRecord }) {
  if (day.attempts.length === 0) return null;
  return (
    <div className="table-wrap">
      <table className="grid">
        <thead>
          <tr>
            <th scope="col">시각</th>
            <th scope="col">유형</th>
            <th scope="col">범위</th>
            <th scope="col">점수</th>
            <th scope="col">정답</th>
          </tr>
        </thead>
        <tbody>
          {day.attempts.map((a) => (
            <tr key={a.id}>
              <td>{clock(a.taken_at)}</td>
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
  );
}

type Props = { attempts: QuizAttempt[]; byIdiom: IdiomStat[]; bySet: SetStat[]; days: DayRecord[] };

export default function QuizLog({ attempts, byIdiom, bySet, days }: Props) {
  if (attempts.length === 0 && days.length === 0) {
    return <div className="card">아직 푼 기록이 없어요. 사자성어 퀴즈를 끝까지 풀거나 공부하면 여기에 쌓여요.</div>;
  }
  const modes = (Object.keys(MODE_NAME) as QuizAttempt["mode"][]).map((m) => {
    const list = attempts.filter((a) => a.mode === m);
    const total = list.reduce((s, a) => s + a.total, 0);
    const correct = list.reduce((s, a) => s + a.correct, 0);
    return { m, times: list.length, total, correct };
  });
  const today = kstToday();
  const todayRecord = days.find((d) => d.date === today);
  const past = days.filter((d) => d.date !== today);
  return (
    <div className="log-cols">
      <div>
      <h2>오늘 기록 · {formatDate(today)}</h2>
      {todayRecord ? (
        <>
          <p>{summary(todayRecord)}</p>
          <TimeByMode day={todayRecord} />
          <DayTable day={todayRecord} />
        </>
      ) : (
        <div className="card">오늘은 아직 공부한 기록이 없어요.</div>
      )}

      {past.length > 0 && <h2>지난 날짜별 기록</h2>}
      {past.map((d, i) => (
        <details key={d.date} className="card day-log" open={i === 0}>
          <summary>
            <b>{formatDate(d.date)}</b> <span>{summary(d)}</span>
          </summary>
          <TimeByMode day={d} />
          <DayTable day={d} />
        </details>
      ))}

      </div>
      <div>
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
      </div>
    </div>
  );
}