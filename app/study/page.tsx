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
      <main className="wrap">
        <StudyApp sets={sets} idioms={idioms} exams={exams} />
      </main>
    </>
  );
}
