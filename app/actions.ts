"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { hashIp, missingEnv, teacherPinOk } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { isValidDate, kstToday, weekDates } from "@/lib/dates";
import { canEditDate, isScheduled } from "@/lib/schedule";
import { clearSessionCookie, getSession, getSessionVersion, setSessionCookie } from "@/lib/session";
import { getTaskDays } from "@/lib/queries";
import { failMessage, UserError } from "@/lib/errors";

export type Result = { ok: boolean; error?: string };

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60_000;

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

export async function loginAction(pin: string): Promise<Result> {
  try {
    return await doLogin(pin);
  } catch (e) {
    // 화면에는 일반 문구만 보여 주고, 원인은 서버 로그(Vercel Logs)에만 남긴다
    console.error("[login] failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "로그인하지 못했습니다. 잠시 후 다시 해 보세요." };
  }
}

async function doLogin(pin: string): Promise<Result> {
  if (missingEnv().length) return { ok: false, error: "서버 설정이 아직 끝나지 않았습니다." };
  const value = String(pin ?? "").trim();
  if (!value || value.length > 64) return { ok: false, error: "PIN을 입력하세요." };

  const ipHash = hashIp(await clientIp());
  const now = Date.now();
  const attempt = (
    must(await db().from("login_attempts").select("*").eq("ip_hash", ipHash).maybeSingle()) as {
      window_start: string;
      count: number;
    } | null
  );
  const inWindow = attempt && now - new Date(attempt.window_start).getTime() < WINDOW_MS;
  if (inWindow && attempt.count >= MAX_FAILS) {
    return { ok: false, error: "시도 횟수를 넘었습니다. 잠시 후 다시 해 보세요." };
  }

  // 학생은 PIN 없이 쓰고, 이 PIN은 선생님(관리자) 전용이다.
  if (!teacherPinOk(value)) {
    must(
      await db()
        .from("login_attempts")
        .upsert({
          ip_hash: ipHash,
          window_start: inWindow ? attempt.window_start : new Date(now).toISOString(),
          count: inWindow ? attempt.count + 1 : 1,
        }),
    );
    return { ok: false, error: "PIN이 맞지 않습니다." };
  }

  await db().from("login_attempts").delete().eq("ip_hash", ipHash);
  await setSessionCookie("teacher", await getSessionVersion());
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
}

async function needSession() {
  const s = await getSession();
  if (!s) throw new UserError("로그인이 필요합니다.");
  return s;
}

function refresh() {
  revalidatePath("/", "layout");
}

type CheckInput = { kind: "default" | "extra"; date: string; id: number; done: boolean };

export async function setCheckAction(input: CheckInput): Promise<Result> {
  try {
    const s = await needSession();
    const { kind, date, id, done } = input;
    if (!isValidDate(date) || !Number.isInteger(id) || typeof done !== "boolean") return { ok: false, error: "잘못된 요청입니다." };
    const today = kstToday();
    if (!canEditDate(s.role, today, date)) return { ok: false, error: "이 날짜는 체크할 수 없습니다." };
    const madeUp = done && date < today ? today : null;
    const now = new Date().toISOString();

    if (kind === "default") {
      const existing = must(
        await db().from("daily_checks").select("done").eq("date", date).eq("task_id", id).maybeSingle(),
      ) as { done: boolean } | null;
      if (s.role === "child" && !existing) {
        const days = await getTaskDays();
        if (!isScheduled(id, date, days)) return { ok: false, error: "그 날의 과제가 아닙니다." };
      }
      must(
        await db()
          .from("daily_checks")
          .upsert({ date, task_id: id, done, updated_at: now, made_up_on: madeUp }, { onConflict: "date,task_id" }),
      );
    } else {
      const row = must(
        await db()
          .from("extra_tasks")
          .update({ done, updated_at: now, made_up_on: madeUp })
          .eq("date", date)
          .eq("list_id", id)
          .select("id"),
      ) as { id: number }[];
      if (!row.length) return { ok: false, error: "그 날의 추가 과제가 아닙니다." };
    }
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failMessage(e) };
  }
}

/** 주간 보기의 과목별 "전체" 버튼 (선생님 전용, 아직 오지 않은 날 포함) */
export async function setWeekAllAction(input: { kind: "default" | "extra"; id: number; weekOf: string; done: boolean }): Promise<Result> {
  try {
    const s = await needSession();
    if (s.role !== "teacher") return { ok: false, error: "선생님만 쓸 수 있습니다." };
    const { kind, id, weekOf, done } = input;
    if (!isValidDate(weekOf) || !Number.isInteger(id)) return { ok: false, error: "잘못된 요청입니다." };
    const dates = weekDates(weekOf);
    const now = new Date().toISOString();

    if (kind === "default") {
      const days = await getTaskDays();
      const existing = must(
        await db().from("daily_checks").select("date").eq("task_id", id).gte("date", dates[0]).lte("date", dates[6]),
      ) as { date: string }[];
      const targets = dates.filter((d) => isScheduled(id, d, days) || existing.some((e) => e.date === d));
      if (targets.length) {
        must(
          await db()
            .from("daily_checks")
            .upsert(
              targets.map((d) => ({ date: d, task_id: id, done, updated_at: now, made_up_on: null })),
              { onConflict: "date,task_id" },
            ),
        );
      }
    } else {
      must(
        await db()
          .from("extra_tasks")
          .update({ done, updated_at: now, made_up_on: null })
          .eq("list_id", id)
          .gte("date", dates[0])
          .lte("date", dates[6])
          .select("id"),
      );
    }
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failMessage(e) };
  }
}

export async function addExtraAction(input: { date: string; listId: number }): Promise<Result> {
  try {
    const s = await needSession();
    if (s.role !== "teacher") return { ok: false, error: "선생님만 쓸 수 있습니다." };
    if (!isValidDate(input.date) || !Number.isInteger(input.listId)) return { ok: false, error: "잘못된 요청입니다." };
    const item = must(
      await db().from("task_list").select("title,active").eq("id", input.listId).maybeSingle(),
    ) as { title: string; active: boolean } | null;
    if (!item?.active) return { ok: false, error: "없는 과제입니다." };
    const last = must(
      await db().from("extra_tasks").select("position").eq("date", input.date).order("position", { ascending: false }).limit(1),
    ) as { position: number }[];
    must(
      await db()
        .from("extra_tasks")
        .upsert(
          { date: input.date, list_id: input.listId, title: item.title, position: (last[0]?.position ?? 0) + 1 },
          { onConflict: "date,list_id", ignoreDuplicates: true },
        ),
    );
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failMessage(e) };
  }
}

export async function removeExtraAction(input: { date: string; listId: number }): Promise<Result> {
  try {
    const s = await needSession();
    if (s.role !== "teacher") return { ok: false, error: "선생님만 쓸 수 있습니다." };
    if (!isValidDate(input.date) || !Number.isInteger(input.listId)) return { ok: false, error: "잘못된 요청입니다." };
    must(await db().from("extra_tasks").delete().eq("date", input.date).eq("list_id", input.listId).select("id"));
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failMessage(e) };
  }
}

// ── 사자성어 퀴즈 기록 ──
export type QuizMode = "type" | "cloze" | "match" | "meaning";
const QUIZ_MODES: QuizMode[] = ["type", "cloze", "match", "meaning"];

/** 풀이가 끝났을 때 한 번 부른다. 실패해도 학생 화면에는 영향이 없다. */
export async function recordQuizAction(input: {
  mode: QuizMode;
  label: string;
  items: { hangul: string; correct: boolean; given?: string }[];
  /** 추천 과제로 푼 것이면 그 번호. 전체를 다 풀었을 때 처음 한 번만 완료로 남긴다. */
  assignmentId?: number;
}): Promise<Result> {
  try {
    const { mode, items } = input;
    const label = String(input.label ?? "").slice(0, 40);
    if (!QUIZ_MODES.includes(mode) || !Array.isArray(items) || items.length === 0 || items.length > 40) {
      return { ok: false, error: "잘못된 요청입니다." };
    }
    const rows = items.map((x) => ({
      hangul: String(x.hangul ?? "").trim().slice(0, 12),
      correct: x.correct === true,
      given: x.given ? String(x.given).slice(0, 12) : null,
    }));
    if (rows.some((r) => !r.hangul)) return { ok: false, error: "잘못된 요청입니다." };
    const correct = rows.filter((r) => r.correct).length;
    const att = must(
      await db().from("quiz_attempts").insert({ mode, label, total: rows.length, correct }).select("id"),
    ) as { id: number }[];
    must(await db().from("quiz_answers").insert(rows.map((r) => ({ ...r, attempt_id: att[0].id }))).select("id"));
    if (input.assignmentId !== undefined) await finishAssignment(input.assignmentId, mode, rows, correct);
    revalidatePath("/study/log");
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    console.error("[quiz] record failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: failMessage(e) };
  }
}

async function finishAssignment(id: number, mode: QuizMode, rows: { hangul: string }[], correct: number) {
  if (!Number.isInteger(id)) throw new UserError("잘못된 요청입니다.");
  const a = must(await db().from("study_assignments").select("date,mode,hanguls,done_at").eq("id", id).maybeSingle()) as {
    date: string;
    mode: string;
    hanguls: string[];
    done_at: string | null;
  } | null;
  if (!a) throw new UserError("없어진 추천 과제입니다.");
  const solved = new Set(rows.map((r) => r.hangul));
  // "틀린 문제만 다시 풀기"처럼 일부만 푼 것은 완료로 보지 않는다
  if (a.done_at || a.mode !== mode || a.hanguls.some((h) => !solved.has(h))) return;
  if (!canEditDate((await getSession()).role, kstToday(), a.date)) throw new UserError("이 날짜의 과제는 지금 풀 수 없습니다.");
  must(
    await db().from("study_assignments").update({ done_at: new Date().toISOString(), correct }).eq("id", id).is("done_at", null).select("id"),
  );
  refresh();
}
