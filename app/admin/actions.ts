"use server";

import { revalidatePath } from "next/cache";
import { hashPin } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { addDays, kstToday } from "@/lib/dates";
import { getSession, getSessionVersion, setSessionCookie } from "@/lib/session";
import type { Result } from "@/app/actions";
import { failMessage, UserError } from "@/lib/errors";

async function teacherOnly() {
  const s = await getSession();
  if (!s || s.role !== "teacher") throw new UserError("선생님만 쓸 수 있습니다.");
}

async function run(fn: () => Promise<void>): Promise<Result> {
  try {
    await teacherOnly();
    await fn();
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failMessage(e) };
  }
}

function cleanTitle(t: string): string {
  const v = String(t ?? "").trim();
  if (!v) throw new UserError("이름을 입력하세요.");
  if (v.length > 60) throw new UserError("이름이 너무 깁니다. (60자 이하)");
  return v;
}

type Table = "default_tasks" | "task_list";

async function nextPosition(table: Table): Promise<number> {
  const r = must(await db().from(table).select("position").order("position", { ascending: false }).limit(1)) as {
    position: number;
  }[];
  return (r[0]?.position ?? 0) + 1;
}

async function swap(table: Table, id: number, dir: -1 | 1) {
  const rows = must(
    await db().from(table).select("id,position").eq("active", true).order("position").order("id"),
  ) as { id: number; position: number }[];
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  // 위치 값이 같아도 확실히 바뀌도록 순번으로 다시 매긴다
  const order = rows.map((r) => r.id);
  [order[i], order[j]] = [order[j], order[i]];
  for (let k = 0; k < order.length; k++) {
    must(await db().from(table).update({ position: k + 1 }).eq("id", order[k]).select("id"));
  }
}

// ── 기본 과제 ──
export const addDefaultTask = async (title: string) =>
  run(async () => {
    must(await db().from("default_tasks").insert({ title: cleanTitle(title), position: await nextPosition("default_tasks") }).select("id"));
  });

export const renameDefaultTask = async (id: number, title: string) =>
  run(async () => {
    must(await db().from("default_tasks").update({ title: cleanTitle(title) }).eq("id", id).select("id"));
  });

export const moveDefaultTask = async (id: number, dir: -1 | 1) => run(() => swap("default_tasks", id, dir));

/** 지워도 행은 남기고 active만 끈다(지난 기록 보존). 요일 설정은 어제로 닫는다. */
export const deleteDefaultTask = async (id: number) =>
  run(async () => {
    const today = kstToday();
    must(await db().from("default_tasks").update({ active: false, opens_study: false }).eq("id", id).select("id"));
    await closeOpenDays(id, null, today);
  });

export const setOpensStudy = async (id: number, on: boolean) =>
  run(async () => {
    must(await db().from("default_tasks").update({ opens_study: false }).eq("opens_study", true).select("id"));
    if (on) must(await db().from("default_tasks").update({ opens_study: true }).eq("id", id).select("id"));
  });

async function closeOpenDays(taskId: number, weekday: number | null, today: string) {
  let q = db().from("default_task_days").select("id,valid_from").eq("task_id", taskId).is("valid_to", null);
  if (weekday !== null) q = q.eq("weekday", weekday);
  const open = must(await q) as { id: number; valid_from: string }[];
  for (const r of open) {
    if (r.valid_from >= today) {
      must(await db().from("default_task_days").delete().eq("id", r.id).select("id"));
    } else {
      must(await db().from("default_task_days").update({ valid_to: addDays(today, -1) }).eq("id", r.id).select("id"));
    }
  }
}

/** 요일 설정 표의 칸을 켜고 끈다. 바꾼 날부터 적용되고 지난 날은 그때 설정대로 남는다. */
export const toggleTaskDay = async (taskId: number, weekday: number, on: boolean) =>
  run(async () => {
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw new UserError("잘못된 요일입니다.");
    const today = kstToday();
    if (on) {
      const open = must(
        await db().from("default_task_days").select("id").eq("task_id", taskId).eq("weekday", weekday).is("valid_to", null),
      ) as { id: number }[];
      if (!open.length) {
        must(await db().from("default_task_days").insert({ task_id: taskId, weekday, valid_from: today }).select("id"));
      }
    } else {
      await closeOpenDays(taskId, weekday, today);
    }
  });

// ── 추가 과제 목록 ──
export const addListItem = async (title: string) =>
  run(async () => {
    must(await db().from("task_list").insert({ title: cleanTitle(title), position: await nextPosition("task_list") }).select("id"));
  });

export const renameListItem = async (id: number, title: string) =>
  run(async () => {
    must(await db().from("task_list").update({ title: cleanTitle(title) }).eq("id", id).select("id"));
  });

export const moveListItem = async (id: number, dir: -1 | 1) => run(() => swap("task_list", id, dir));

export const deleteListItem = async (id: number) =>
  run(async () => {
    must(await db().from("task_list").update({ active: false }).eq("id", id).select("id"));
  });

// ── 아이 PIN ──
export async function setChildPin(pin: string): Promise<Result> {
  return run(async () => {
    const v = String(pin ?? "").trim();
    if (v.length < 4 || v.length > 32) throw new UserError("PIN은 4자 이상 32자 이하로 정하세요. (6자리 이상 권장)");
    const next = (await getSessionVersion()) + 1;
    must(await db().from("settings").update({ child_pin_hash: hashPin(v), session_version: next }).eq("id", 1).select("id"));
    // 이전 쿠키는 모두 무효가 되므로 선생님 쿠키만 새 버전으로 다시 발급
    await setSessionCookie("teacher", next);
  });
}
