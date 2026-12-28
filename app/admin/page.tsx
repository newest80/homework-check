import Link from "next/link";
import NavBar from "@/components/NavBar";
import TasksEditor from "@/components/admin/TasksEditor";
import ListEditor from "@/components/admin/ListEditor";
import SetsEditor from "@/components/admin/SetsEditor";
import RecommendEditor from "@/components/admin/RecommendEditor";
import QuizLog from "@/components/study/QuizLog";
import { isValidDate, kstToday, shortDate, WD_LABEL } from "@/lib/dates";
import { getList, getQuizLog, getRecommendData, getStudySetRows, getTaskDays, getTasks, getWeekData, nextWeek, prevWeek, summarizeWeek } from "@/lib/queries";
import { recommend } from "@/lib/recommend";
import { requireTeacher } from "@/lib/session";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "status", label: "현황" },
  { key: "tasks", label: "기본 과제" },
  { key: "extras", label: "추가 과제 목록" },
  { key: "sets", label: "사자성어 공개" },
  { key: "quiz", label: "사자성어 기록" },
  { key: "recommend", label: "추천 과제" },
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; start?: string }> }) {
  const s = await requireTeacher();
  const { tab: t, start: q } = await searchParams;
  const tab = TABS.some((x) => x.key === t) ? (t as (typeof TABS)[number]["key"]) : "status";
  const today = kstToday();

  return (
    <>
      <NavBar role={s.role} active="admin" />
      <main className="wrap wide">
        <h1>관리자</h1>
        <nav className="admin-tabs" aria-label="관리 항목">
          {TABS.map((x) => (
            <Link key={x.key} href={`/admin?tab=${x.key}`} className={tab === x.key ? "on" : ""} aria-current={tab === x.key ? "page" : undefined}>
              {x.label}
            </Link>
          ))}
        </nav>

        {tab === "status" && <Status start={q && isValidDate(q) ? q : today} today={today} />}
        {tab === "tasks" && <TasksEditor tasks={(await getTasks()).filter((x) => x.active)} days={await getTaskDays()} today={today} />}
        {tab === "sets" && <SetsEditor sets={await getStudySetRows()} />}
        {tab === "quiz" && <QuizSection />}
        {tab === "recommend" && <RecommendSection today={today} />}
        {tab === "extras" && <ListEditor items={(await getList()).filter((x) => x.active)} />}
      </main>
    </>
  );
}


async function QuizSection() {
  const { attempts, byIdiom, bySet, days } = await getQuizLog();
  return <QuizLog attempts={attempts} byIdiom={byIdiom} bySet={bySet} days={days} />;
}

async function RecommendSection({ today }: { today: string }) {
  const { ready, sets, answers, recent } = await getRecommendData();
  if (!ready) return <div className="card">추천 과제를 쓰려면 먼저 Supabase에서 <b>supabase/migrate_recommend.sql</b>을 실행하세요.</div>;
  const ranked = recommend(sets.flatMap((s) => s.items.map((i) => i.hangul)), answers, today);
  return <RecommendEditor sets={sets} ranked={ranked} recent={recent} today={today} />;
}

async function Status({ start, today }: { start: string; today: string }) {
  const week = await getWeekData(start);
  const sum = summarizeWeek(week);
  const tot = sum.reduce(
    (a, d) => ({
      done: a.done + d.default.done + d.extra.done,
      total: a.total + d.default.total + d.extra.total,
    }),
    { done: 0, total: 0 },
  );
  return (
    <>
      <div className="row between">
        <h2 style={{ margin: 0 }}>
          {shortDate(week.dates[0])} ~ {shortDate(week.dates[6])} 주간 현황
        </h2>
        <div className="row">
          <Link className="btn ghost sm" href={`/admin?tab=status&start=${prevWeek(week.start)}`}>
            ← 지난주
          </Link>
          <Link className="btn ghost sm" href="/admin?tab=status">
            이번 주
          </Link>
          <Link className="btn ghost sm" href={`/admin?tab=status&start=${nextWeek(week.start)}`}>
            다음주 →
          </Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="summary">
          <span>주간 완료</span>
          <span className="big">
            {tot.done}/{tot.total}
          </span>
          <span className="muted">{tot.total ? Math.round((tot.done / tot.total) * 100) : 0}%</span>
        </div>
      </div>

      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">날짜</th>
              <th scope="col">기본 과제</th>
              <th scope="col">추가 과제</th>
              <th scope="col">합계</th>
            </tr>
          </thead>
          <tbody>
            {sum.map((d, i) => {
              const done = d.default.done + d.extra.done;
              const total = d.default.total + d.extra.total;
              const future = d.date > today;
              return (
                <tr key={d.date}>
                  <td>
                    {shortDate(d.date)} ({WD_LABEL[i]}){d.date === today && " · 오늘"}
                  </td>
                  <td>
                    {d.default.done}/{d.default.total}
                  </td>
                  <td>
                    {d.extra.done}/{d.extra.total}
                  </td>
                  <td className={!future && total > 0 && done === total ? "good" : ""}>
                    {done}/{total}
                    {future ? " (예정)" : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>과제별</h2>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">과제</th>
              {week.dates.map((d, i) => (
                <th key={d} scope="col">
                  {WD_LABEL[i]}
                </th>
              ))}
              <th scope="col">완료</th>
            </tr>
          </thead>
          <tbody>
            {week.rows.length === 0 && (
              <tr>
                <td colSpan={9} className="muted" style={{ textAlign: "left" }}>
                  이 주에는 과제가 없습니다.
                </td>
              </tr>
            )}
            {week.rows.map((r) => {
              const on = r.cells.filter((c) => c.on);
              return (
                <tr key={`${r.kind}-${r.id}`}>
                  <td>
                    {r.title}
                    {r.kind === "extra" && <span className="muted"> (추가)</span>}
                  </td>
                  {r.cells.map((c) => (
                    <td key={c.date} aria-label={c.on ? (c.done ? "완료" : "미완료") : "해당 없음"}>
                      {c.on ? (
                        <span style={{ color: c.done ? (c.madeUp ? "var(--amber)" : "var(--ok)") : "var(--bad)", fontWeight: 800 }}>
                          {c.done ? "✓" : c.date > today ? "·" : "✗"}
                        </span>
                      ) : (
                        <span className="dash">–</span>
                      )}
                    </td>
                  ))}
                  <td>
                    {on.filter((c) => c.done).length}/{on.length}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted">✓ 완료(주황은 나중에 보충) · ✗ 못 함 · · 아직 오지 않은 날</p>
    </>
  );
}
