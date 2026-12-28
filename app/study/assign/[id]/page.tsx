import Link from "next/link";
import { notFound } from "next/navigation";
import NavBar from "@/components/NavBar";
import AssignmentQuiz from "@/components/study/AssignmentQuiz";
import { formatDate, kstToday } from "@/lib/dates";
import { getAssignment } from "@/lib/queries";
import { ASSIGN_MODE_NAME, PASS_COUNT } from "@/lib/recommend";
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
      <NavBar role={s.role} active="assign" />
      <main className="wrap">
        <Link className="back" href="/study/assign">
          ← 추천 과제
        </Link>
        <h1>사자성어 추천 과제</h1>
        <p className="muted">
          {formatDate(a.date)} · {ASSIGN_MODE_NAME[a.mode]} {a.hanguls.length}문제
        </p>
        {s.role === "teacher" && <p className="muted">선생님으로 로그인한 상태예요. 여기서 푼 것은 기록에 남지 않아요. 학생이 풀 때는 로그아웃해 주세요.</p>}
        <div className="card row between" aria-live="polite">
          {a.done_at ? (
            <span className="good">통과했어요 🎉</span>
          ) : (
            <span>
              전체를 100점으로 {PASS_COUNT}번 풀면 통과예요.
              <span className="muted" style={{ display: "block" }}>
                틀린 문제만 다시 푼 것은 세지 않아요.
              </span>
            </span>
          )}
          <b>
            100점 {a.perfect_count}/{PASS_COUNT}회
          </b>
        </div>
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
