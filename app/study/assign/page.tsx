import Link from "next/link";
import NavBar from "@/components/NavBar";
import AssignmentRow from "@/components/study/AssignmentRow";
import { kstToday } from "@/lib/dates";
import { getRecentAssignments, type Assignment } from "@/lib/queries";
import { PASS_COUNT } from "@/lib/recommend";
import { canEditDate } from "@/lib/schedule";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AssignListPage() {
  const s = await requireSession();
  const today = kstToday();
  const all = (await getRecentAssignments()) ?? [];
  const left = all.filter((a) => !a.done_at);
  const now = left.filter((a) => a.date <= today && canEditDate(s.role, today, a.date));
  const later = left.filter((a) => a.date > today).reverse(); // 가까운 날부터
  const missed = left.filter((a) => a.date < today && !now.includes(a));
  const passed = all.filter((a) => a.done_at);
  const section = (title: string, list: Assignment[]) =>
    list.length > 0 && (
      <section>
        <h2>{title}</h2>
        {list.map((a) => (
          <AssignmentRow key={a.id} a={a} inList showDate={a.date !== today} />
        ))}
      </section>
    );
  return (
    <>
      <NavBar role={s.role} active="assign" />
      <main className="wrap">
        <div className="row between">
          <h1>사자성어 추천 과제</h1>
          {s.role === "teacher" && (
            <Link className="btn sm" href="/admin?tab=recommend">
              과제 내기
            </Link>
          )}
        </div>
        <p className="muted">전체를 100점으로 {PASS_COUNT}번 풀면 통과예요.</p>
        <section>
          <h2>지금 할 과제</h2>
          {now.length === 0 ? <div className="card">지금 할 추천 과제가 없어요.</div> : now.map((a) => <AssignmentRow key={a.id} a={a} inList showDate={a.date !== today} />)}
        </section>
        {section("예정된 과제", later)}
        {section("통과한 과제", passed)}
        {section("지난 과제 (못 함)", missed)}
      </main>
    </>
  );
}
