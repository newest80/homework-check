import Link from "next/link";
import NavBar from "@/components/NavBar";
import WeekView from "@/components/WeekView";
import { isValidDate, kstToday } from "@/lib/dates";
import { getWeekData, nextWeek, prevWeek } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const s = await requireSession();
  const today = kstToday();
  const { start: q } = await searchParams;
  const data = await getWeekData(q && isValidDate(q) ? q : today);
  return (
    <>
      <NavBar role={s.role} active="week" />
      <main className="wrap wide">
        <div className="row between">
          <h1>주간 보기</h1>
          <div className="row">
            <Link className="btn ghost sm" href={`/week?start=${prevWeek(data.start)}`}>
              ← 지난주
            </Link>
            <Link className="btn ghost sm" href="/week">
              이번 주
            </Link>
            <Link className="btn ghost sm" href={`/week?start=${nextWeek(data.start)}`}>
              다음주 →
            </Link>
          </div>
        </div>
        <WeekView data={data} role={s.role} today={today} />
      </main>
    </>
  );
}
