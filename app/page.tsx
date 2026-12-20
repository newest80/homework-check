import NavBar from "@/components/NavBar";
import DayView from "@/components/DayView";
import { isValidDate, kstToday } from "@/lib/dates";
import { getDayData } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const s = await requireSession();
  const today = kstToday();
  const { date: q } = await searchParams;
  const date = s.role === "teacher" && q && isValidDate(q) ? q : today;
  const data = await getDayData(date, s.role === "teacher");
  return (
    <>
      <NavBar role={s.role} active="day" />
      <main className="wrap">
        <DayView data={data} role={s.role} today={today} />
      </main>
    </>
  );
}
