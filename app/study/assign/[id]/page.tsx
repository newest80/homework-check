import Link from "next/link";
import { notFound } from "next/navigation";
import NavBar from "@/components/NavBar";
import AssignmentQuiz from "@/components/study/AssignmentQuiz";
import { formatDate, kstToday } from "@/lib/dates";
import { getAssignment } from "@/lib/queries";
import { ASSIGN_MODE_NAME } from "@/lib/recommend";
import { canEditDate } from "@/lib/schedule";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AssignPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const found = /^\d{1,15}$/.test(id) ? await getAssignment(Number(id)) : null;
  if (!found) notFound();
  const { assignment: a, idioms, choices } = found;
  const open = canEditDate(s.role, kstToday(), a.date);
  return (
    <>
      <NavBar role={s.role} active="day" />
      <main className="wrap">
        <Link className="back" href="/">
          ← 오늘 과제
        </Link>
        <h1>사자성어 추천 과제</h1>
        <p className="muted">
          {formatDate(a.date)} · {ASSIGN_MODE_NAME[a.mode]} {a.hanguls.length}문제
          {a.done_at && ` · 완료 (첫 풀이 ${a.correct}/${a.hanguls.length} 정답)`}
        </p>
        {!open ? (
          <div className="card">이 과제는 {formatDate(a.date)}에 풀 수 있어요.</div>
        ) : idioms.length === 0 ? (
          <div className="card">과제에 있던 사자성어가 지워졌어요. 선생님께 알려 주세요.</div>
        ) : (
          <AssignmentQuiz id={a.id} mode={a.mode} idioms={idioms} choices={choices} />
        )}
      </main>
    </>
  );
}
