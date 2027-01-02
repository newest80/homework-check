import NavBar from "@/components/NavBar";
import DayView from "@/components/DayView";
import { isValidDate, kstToday } from "@/lib/dates";
import WeekView from "@/components/WeekView";
import { getDayData, getWeekData } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const s = await requireSession();
  const today = kstToday();
  const { date: q } = await searchParams;
  const date = s.role === "teacher" && q && isValidDate(q) ? q : today;
  const [data, week] = await Promise.all([getDayData(date, s.role === "teacher"), getWeekData(date)]);
  return (
    <>
      <NavBar role={s.role} active="day" />
      <main className="wrap day">
        <DayView data={data} role={s.role} today={today} />
        {/* 아이패드 가로처럼 넓은 화면에서만 옆에 보인다(globals.css의 .day-week) */}
        <aside className="day-week" aria-labelledby="week-h">
          <h2 id="week-h">한 주 한눈에</h2>
          <WeekView data={week} role={s.role} today={today} />
        </aside>
      </main>
    </>
  );
}
