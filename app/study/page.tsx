import NavBar from "@/components/NavBar";
import StudyApp from "@/components/study/StudyApp";
import { getStudyData } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StudyPage() {
  const s = await requireSession();
  const { sets, idioms, exams } = await getStudyData();
  return (
    <>
      <NavBar role={s.role} active="study" />
      <main className="wrap study">
        {s.role === "teacher" && <p className="muted">선생님으로 로그인한 상태예요. 여기서 푼 것은 기록에 남지 않아요. 학생이 풀 때는 로그아웃해 주세요.</p>}
        <StudyApp sets={sets} idioms={idioms} exams={exams} />
      </main>
    </>
  );
}
