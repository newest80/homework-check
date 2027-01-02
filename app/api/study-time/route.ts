import { kstToday } from "@/lib/dates";
import { db, must } from "@/lib/db";
import { getSession } from "@/lib/session";
import { parseStudyTime } from "@/lib/studyTime";

/** 학생의 공부 시간을 남긴다. 화면을 떠나는 순간에도 보내야 해서 서버 액션으로 하지 않는다. */
export async function POST(req: Request) {
  const input = parseStudyTime(await req.json().catch(() => null));
  if (!input) return new Response(null, { status: 400 });
  try {
    // 선생님이 시험 삼아 연 것은 남기지 않는다
    if ((await getSession()).role === "teacher") return new Response(null, { status: 204 });
    const { key, seconds } = input;
    must(await db().from("study_time").upsert({ ...input, date: kstToday() }, { onConflict: "key", ignoreDuplicates: true }));
    // seconds는 그 구간의 누적 시간이라 늘어날 때만 바꾼다(늦게 도착한 요청이 줄이지 않게)
    must(await db().from("study_time").update({ seconds, updated_at: new Date().toISOString() }).eq("key", key).lt("seconds", seconds));
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("[study-time] record failed:", e instanceof Error ? e.message : e);
    return new Response(null, { status: 500 });
  }
}
