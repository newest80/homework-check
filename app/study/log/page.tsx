import Link from "next/link";
import NavBar from "@/components/NavBar";
import QuizLog from "@/components/study/QuizLog";
import { getQuizLog } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function QuizLogPage() {
  const s = await requireSession();
  const { attempts, byIdiom, bySet, days } = await getQuizLog();
  return (
    <>
      <NavBar role={s.role} active="log" />
      <main className="wrap log">
        <p>
          <Link className="back" href="/study">← 사자성어 공부</Link>
        </p>
        <h1>📊 퀴즈 기록</h1>
        <QuizLog attempts={attempts} byIdiom={byIdiom} bySet={bySet} days={days} />
      </main>
    </>
  );
}