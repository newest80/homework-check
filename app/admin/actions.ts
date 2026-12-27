"use server";

import { revalidatePath } from "next/cache";
import { db, must } from "@/lib/db";
import { addDays, isValidDate, kstToday } from "@/lib/dates";
import { ASSIGN_MODES, MAX_ASSIGN, type AssignMode } from "@/lib/recommend";
import { getSession } from "@/lib/session";
import type { Result } from "@/app/actions";
import { failMessage, UserError } from "@/lib/errors";

async function teacherOnly() {
  const s = await getSession();
  if (s.role !== "teacher") throw new UserError("선생님만 쓸 수 있습니다.");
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

async function setDay(taskId: number, weekday: number, on: boolean, today: string) {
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
}

/** 요일 설정 표의 칸을 켜고 끈다. 바꾼 날부터 적용되고 지난 날은 그때 설정대로 남는다. */
export const toggleTaskDay = async (taskId: number, weekday: number, on: boolean) =>
  run(async () => {
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw new UserError("잘못된 요일입니다.");
    await setDay(taskId, weekday, on, kstToday());
  });

/** 한 과제의 월~일 7일을 한꺼번에 켜거나 끈다. */
export const setTaskAllDays = async (taskId: number, on: boolean) =>
  run(async () => {
    const today = kstToday();
    for (let w = 1; w <= 7; w++) await setDay(taskId, w, on, today);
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

// ── 사자성어 묶음 공개 ──
/** 바꾼 체크를 저장 버튼 한 번으로 반영한다. */
export const saveStudySetVisibility = async (changes: { id: number; visible: boolean }[]) =>
  run(async () => {
    if (!Array.isArray(changes) || changes.some((c) => !Number.isInteger(c?.id) || typeof c.visible !== "boolean")) {
      throw new UserError("잘못된 요청입니다.");
    }
    for (const c of changes) {
      must(await db().from("study_sets").update({ visible: c.visible }).eq("id", c.id).select("id"));
    }
  });

export type TaskChanges = {
  added?: { title: string; weekdays: number[] }[];
  names: { id: number; title: string }[];
  days: { taskId: number; weekday: number; on: boolean }[];
};

/** 기본 과제 표의 바뀐 내용을 저장 버튼 한 번으로 반영한다. */
export const saveTaskChanges = async (c: TaskChanges) =>
  run(async () => {
    const today = kstToday();
    for (const a of c.added ?? []) {
      const title = cleanTitle(a.title);
      const weekdays = [...new Set(a.weekdays ?? [])];
      if (weekdays.some((w) => !Number.isInteger(w) || w < 1 || w > 7)) throw new UserError("잘못된 요일입니다.");
      const row = must(
        await db().from("default_tasks").insert({ title, position: await nextPosition("default_tasks") }).select("id"),
      ) as { id: number }[];
      for (const w of weekdays) await setDay(row[0].id, w, true, today);
    }
    for (const n of c.names ?? []) {
      if (!Number.isInteger(n.id)) throw new UserError("잘못된 요청입니다.");
      must(await db().from("default_tasks").update({ title: cleanTitle(n.title) }).eq("id", n.id).select("id"));
    }
    for (const d of c.days ?? []) {
      if (!Number.isInteger(d.taskId) || !Number.isInteger(d.weekday) || d.weekday < 1 || d.weekday > 7 || typeof d.on !== "boolean") {
        throw new UserError("잘못된 요청입니다.");
      }
      await setDay(d.taskId, d.weekday, d.on, today);
    }
  });

// ── 사자성어 추천 과제 ──
export const createAssignment = async (input: { date: string; mode: AssignMode; hanguls: string[] }) =>
  run(async () => {
    const { date, mode } = input;
    const hanguls = Array.isArray(input.hanguls) ? [...new Set(input.hanguls.map(String))] : [];
    if (!isValidDate(String(date)) || !ASSIGN_MODES.includes(mode)) throw new UserError("잘못된 요청입니다.");
    if (date < kstToday()) throw new UserError("지난 날짜에는 출제할 수 없습니다.");
    if (hanguls.length === 0) throw new UserError("사자성어를 하나 이상 고르세요.");
    if (hanguls.length > MAX_ASSIGN) throw new UserError(`한 번에 ${MAX_ASSIGN}개까지 출제할 수 있습니다.`);
    const found = must(await db().from("idioms").select("hangul,cloze_sentence").in("hangul", hanguls)) as {
      hangul: string;
      cloze_sentence: string | null;
    }[];
    const usable = new Set(found.filter((i) => mode !== "cloze" || i.cloze_sentence?.includes("____")).map((i) => i.hangul));
    const bad = hanguls.filter((h) => !usable.has(h));
    if (bad.length) throw new UserError(`${mode === "cloze" ? "빈칸 문장이 없는" : "없는"} 사자성어입니다: ${bad.join(", ")}`);
    must(await db().from("study_assignments").insert({ date, mode, hanguls }).select("id"));
  });

export const deleteAssignment = async (id: number) =>
  run(async () => {
    if (!Number.isInteger(id)) throw new UserError("잘못된 요청입니다.");
    must(await db().from("study_assignments").delete().eq("id", id).select("id"));
  });
