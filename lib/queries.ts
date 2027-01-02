import { db, must } from "./db";
import { addDays, isWeekend, kstToday, weekDates } from "./dates";
import type { AnswerRow, AssignMode } from "./recommend";
import { isScheduled, type DefaultTask, type TaskDay } from "./schedule";
import { groupByDay } from "./record";
import type { StudyTime } from "./studyTime";

export type CheckRow = { date: string; task_id: number; done: boolean; made_up_on: string | null };
export type ExtraRow = {
  id: number;
  date: string;
  list_id: number;
  title: string;
  position: number;
  done: boolean;
  made_up_on: string | null;
};
export type ListItem = { id: number; title: string; position: number; active: boolean };

export async function getTasks(): Promise<DefaultTask[]> {
  return must(await db().from("default_tasks").select("*").order("position").order("id")) as DefaultTask[];
}
export async function getTaskDays(): Promise<TaskDay[]> {
  return must(await db().from("default_task_days").select("task_id,weekday,valid_from,valid_to")) as TaskDay[];
}
export async function getList(): Promise<ListItem[]> {
  return must(await db().from("task_list").select("*").order("position").order("id")) as ListItem[];
}

async function checksBetween(from: string, to: string): Promise<CheckRow[]> {
  return must(
    await db().from("daily_checks").select("date,task_id,done,made_up_on").gte("date", from).lte("date", to),
  ) as CheckRow[];
}
async function extrasBetween(from: string, to: string): Promise<ExtraRow[]> {
  return must(
    await db().from("extra_tasks").select("*").gte("date", from).lte("date", to).order("position").order("id"),
  ) as ExtraRow[];
}

// ───────────── 하루 화면 ─────────────
export type DayItem = { id: number; title: string; done: boolean; madeUpOn: string | null; opensStudy?: boolean };
export type CarryItem = { kind: "default" | "extra"; id: number; title: string; date: string; done: boolean };
export type DayData = {
  date: string;
  defaults: DayItem[];
  extras: DayItem[];
  carry: CarryItem[];
  assignments: Assignment[]; // 사자성어 추천 과제 (주말에는 같은 주 월~금에 못 푼 것 포함)
  lists: { id: number; title: string }[]; // 선생님: 아직 추가하지 않은 추가 과제 목록
};

export async function getDayData(date: string, includeLists: boolean): Promise<DayData> {
  const monFri = weekDates(date).slice(0, 5);
  const wantCarry = isWeekend(date);
  const from = wantCarry ? monFri[0] : date;
  const [tasks, days, checks, extras, list, assigned] = await Promise.all([
    getTasks(),
    getTaskDays(),
    checksBetween(from, date),
    extrasBetween(from, date),
    includeLists ? getList() : Promise.resolve([] as ListItem[]),
    assignmentsBetween(from, date),
  ]);

  const checkOf = (d: string, id: number) => checks.find((c) => c.date === d && c.task_id === id);

  const defaults: DayItem[] = tasks
    .filter((t) => {
      const c = checkOf(date, t.id);
      return (t.active && isScheduled(t.id, date, days)) || !!c?.done;
    })
    .map((t) => {
      const c = checkOf(date, t.id);
      return { id: t.id, title: t.title, done: !!c?.done, madeUpOn: c?.made_up_on ?? null, opensStudy: t.opens_study };
    });

  const dayExtras = extras.filter((e) => e.date === date);
  const extraItems: DayItem[] = dayExtras.map((e) => ({
    id: e.list_id,
    title: e.title,
    done: e.done,
    madeUpOn: e.made_up_on,
  }));

  const carry: CarryItem[] = [];
  if (wantCarry) {
    for (const d of monFri) {
      if (d >= date) continue;
      for (const t of tasks) {
        if (!t.active || !isScheduled(t.id, d, days)) continue;
        const c = checkOf(d, t.id);
        if (!c?.done) carry.push({ kind: "default", id: t.id, title: t.title, date: d, done: false });
      }
      for (const e of extras.filter((x) => x.date === d && !x.done)) {
        carry.push({ kind: "extra", id: e.list_id, title: e.title, date: d, done: false });
      }
    }
  }

  const taken = new Set(dayExtras.map((e) => e.list_id));
  const lists = list.filter((l) => l.active && !taken.has(l.id)).map((l) => ({ id: l.id, title: l.title }));

  const assignments = assigned.filter((a) => a.date === date || (a.date <= monFri[4] && !a.done_at));

  return { date, defaults, extras: extraItems, carry, assignments, lists };
}

// ───────────── 주간 보기 ─────────────
export type Cell = { date: string; on: boolean; done: boolean; madeUp: boolean };
export type WeekRow = { kind: "default" | "extra"; id: number; title: string; cells: Cell[]; /** 풀어서 통과해야 체크되는 추천 과제 */ auto?: boolean };
export type WeekData = { start: string; dates: string[]; rows: WeekRow[] };

export async function getWeekData(anyDate: string): Promise<WeekData> {
  const dates = weekDates(anyDate);
  const [tasks, days, checks, extras, assigned] = await Promise.all([
    getTasks(),
    getTaskDays(),
    checksBetween(dates[0], dates[6]),
    extrasBetween(dates[0], dates[6]),
    assignmentsBetween(dates[0], dates[6]),
  ]);

  const rows: WeekRow[] = [];
  for (const t of tasks) {
    const cells: Cell[] = dates.map((d) => {
      const c = checks.find((x) => x.date === d && x.task_id === t.id);
      const on = (t.active && isScheduled(t.id, d, days)) || !!c?.done;
      return { date: d, on, done: !!c?.done, madeUp: !!c?.done && !!c.made_up_on && c.made_up_on !== d };
    });
    if (cells.some((c) => c.on)) rows.push({ kind: "default", id: t.id, title: t.title, cells });
  }

  const listIds = [...new Set(extras.map((e) => e.list_id))];
  for (const id of listIds) {
    const mine = extras.filter((e) => e.list_id === id);
    const cells: Cell[] = dates.map((d) => {
      const e = mine.find((x) => x.date === d);
      return { date: d, on: !!e, done: !!e?.done, madeUp: !!e?.done && !!e.made_up_on && e.made_up_on !== d };
    });
    rows.push({ kind: "extra", id, title: mine[mine.length - 1].title, cells });
  }

  // 추천 과제: 하루에 여러 개면 줄을 나눠 하루 화면의 추가 과제 개수와 맞춘다
  const perDay = dates.map((d) => assigned.filter((a) => a.date === d));
  for (let n = 0; n < Math.max(...perDay.map((l) => l.length)); n++) {
    const cells: Cell[] = dates.map((d, i) => {
      const a = perDay[i][n];
      return { date: d, on: !!a, done: !!a?.done_at, madeUp: !!a?.done_at && kstToday(Date.parse(a.done_at)) > d };
    });
    rows.push({ kind: "extra", id: -1 - n, title: n ? `사자성어 추천 ${n + 1}` : "사자성어 추천", cells, auto: true });
  }

  return { start: dates[0], dates, rows };
}

export function summarizeWeek(w: WeekData) {
  return w.dates.map((date, i) => {
    const sum = (kind: "default" | "extra") => {
      const cells = w.rows.filter((r) => r.kind === kind).map((r) => r.cells[i]).filter((c) => c.on);
      return { done: cells.filter((c) => c.done).length, total: cells.length };
    };
    return { date, default: sum("default"), extra: sum("extra") };
  });
}

export function prevWeek(start: string) {
  return addDays(start, -7);
}
export function nextWeek(start: string) {
  return addDays(start, 7);
}

// ───────────── 학습 ─────────────
export type Idiom = {
  id: number;
  set_id: number;
  seq: number;
  hangul: string;
  hanja: string;
  meaning: string;
  key_phrases: string[];
  cloze_sentence: string | null;
};
export type StudySet = { id: number; title: string; position: number };
export type MatchExam = {
  id: number;
  title: string;
  pairs: { hangul: string; hanja: string }[];
  right_order: number[] | null;
};

export async function getStudyData() {
  const [sets, idioms, exams] = await Promise.all([
    db().from("study_sets").select("*").eq("visible", true).order("position").order("id"),
    db().from("idioms").select("*").order("seq"),
    db().from("match_exams").select("*").order("position").order("id"),
  ]);
  const open = must(sets) as StudySet[];
  const openIds = new Set(open.map((s) => s.id));
  return {
    sets: open,
    // 비공개 묶음의 사자성어는 화면(뜻 고르기 보기 포함)으로 보내지 않는다
    idioms: (must(idioms) as Idiom[]).filter((i) => openIds.has(i.set_id)),
    exams: must(exams) as MatchExam[],
  };
}

export type StudySetRow = StudySet & { visible: boolean; count: number };

/** 관리자용: 비공개를 포함한 모든 묶음과 사자성어 개수 */
export async function getStudySetRows(): Promise<StudySetRow[]> {
  const rows = must(
    await db().from("study_sets").select("id,title,position,visible,idioms(count)").order("position").order("id"),
  ) as (StudySet & { visible: boolean; idioms: { count: number }[] })[];
  return rows.map(({ idioms, ...s }) => ({ ...s, count: idioms[0]?.count ?? 0 }));
}

// ── 사자성어 퀴즈 기록 ──
export type QuizAttempt = { id: number; taken_at: string; mode: "type" | "cloze" | "match" | "meaning"; label: string; total: number; correct: number };
export type IdiomStat = { hangul: string; tries: number; correct: number };
export type SetStat = { label: string; times: number; last: number; best: number; avg: number; lastAt: string };

/** 최근 날짜부터 날짜·방식별 공부 시간. supabase/migrate_study_time.sql을 아직 실행하지 않았으면 빈 목록 */
async function getStudyTimes(): Promise<StudyTime[]> {
  const res = await db().from("study_time_daily").select("date,mode,seconds").order("date", { ascending: false }).limit(1000);
  return noTable(res.error) ? [] : (must(res) as StudyTime[]);
}

export async function getQuizLog() {
  const [att, ans, times] = await Promise.all([
    db().from("quiz_attempts").select("*").order("taken_at", { ascending: false }).limit(500),
    db().from("quiz_answers").select("hangul,correct").limit(20000),
    getStudyTimes(),
  ]);
  const all = must(att) as QuizAttempt[];
  const attempts = all.slice(0, 60);
  // 세트별(범위 이름별) 요약: all은 최근 순이라 첫 번째가 가장 최근 풀이다
  const bySetMap = new Map<string, QuizAttempt[]>();
  for (const a of all) {
    const key = a.label || "(범위 없음)";
    bySetMap.set(key, [...(bySetMap.get(key) ?? []), a]);
  }
  const pctOf = (a: QuizAttempt) => (a.total ? Math.round((a.correct / a.total) * 100) : 0);
  const bySet: SetStat[] = [...bySetMap.entries()]
    .map(([label, list]) => ({
      label,
      times: list.length,
      last: pctOf(list[0]),
      best: Math.max(...list.map(pctOf)),
      avg: Math.round(list.reduce((s, a) => s + pctOf(a), 0) / list.length),
      lastAt: list[0].taken_at,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "ko", { numeric: true }));
  const stats = new Map<string, IdiomStat>();
  for (const a of must(ans) as { hangul: string; correct: boolean }[]) {
    const s = stats.get(a.hangul) ?? { hangul: a.hangul, tries: 0, correct: 0 };
    s.tries += 1;
    if (a.correct) s.correct += 1;
    stats.set(a.hangul, s);
  }
  // 틀린 횟수가 많은 사자성어를 위에 둔다
  const byIdiom = [...stats.values()].sort((x, y) => y.tries - y.correct - (x.tries - x.correct) || y.tries - x.tries);
  // 500번까지만 읽으므로, 다 찼으면 일부만 읽혔을 수 있는 가장 오래된 날부터는 뺀다
  const grouped = groupByDay(all, times);
  const oldest = all.length === 500 ? kstToday(Date.parse(all[all.length - 1].taken_at)) : "";
  const days = grouped.some((d) => d.date > oldest) ? grouped.filter((d) => d.date > oldest) : grouped;
  return { attempts, byIdiom, bySet, days };
}

// ── 사자성어 추천 과제 ──
export type Assignment = {
  id: number;
  date: string;
  mode: AssignMode;
  hanguls: string[];
  done_at: string | null;
  correct: number | null; // 첫 풀이에서 맞힌 개수. 아직 안 풀었으면 null
  perfect_count: number;
};
const ASSIGN_COLS = "id,date,mode,hanguls,done_at,correct,perfect_count";

/** DB 변경 SQL(supabase/migrate_*.sql)을 아직 실행하지 않아 테이블이 없을 때의 오류 */
const noTable = (e: { code?: string } | null) => e?.code === "PGRST205" || e?.code === "42P01";

/** 테이블이 아직 없어도 하루 화면은 열려야 하므로 빈 목록으로 본다 */
async function assignmentsBetween(from: string, to: string): Promise<Assignment[]> {
  const res = await db().from("study_assignments").select(ASSIGN_COLS).gte("date", from).lte("date", to).order("date").order("id");
  return noTable(res.error) ? [] : (must(res) as Assignment[]);
}

/** 최근 날짜부터 30개. 테이블이 아직 없으면 null */
export async function getRecentAssignments(): Promise<Assignment[] | null> {
  const res = await db().from("study_assignments").select(ASSIGN_COLS).order("date", { ascending: false }).order("id", { ascending: false }).limit(30);
  return noTable(res.error) ? null : (must(res) as Assignment[]);
}

/** Supabase는 한 번에 1000줄까지만 주므로 나눠 읽는다. 최근 것부터 최대 10000줄. */
async function getAnswerRows(): Promise<AnswerRow[]> {
  const PAGE = 1000;
  const out: AnswerRow[] = [];
  for (let from = 0; from < 10 * PAGE; from += PAGE) {
    const rows = must(
      await db()
        .from("quiz_answers")
        .select("hangul,correct,given,quiz_attempts!inner(mode,taken_at)")
        .order("id", { ascending: false })
        .range(from, from + PAGE - 1),
    ) as unknown as (Omit<AnswerRow, "mode" | "taken_at"> & { quiz_attempts: { mode: string; taken_at: string } })[];
    out.push(...rows.map(({ quiz_attempts, ...r }) => ({ ...r, ...quiz_attempts })));
    if (rows.length < PAGE) break;
  }
  return out;
}

export type RecommendSet = { id: number; title: string; visible: boolean; items: { hangul: string; hanja: string; cloze: boolean }[] };

export async function getRecommendData() {
  const [sets, idioms, answers, recent] = await Promise.all([
    db().from("study_sets").select("id,title,visible").order("position").order("id"),
    db().from("idioms").select("set_id,hangul,hanja,cloze_sentence").order("seq"),
    getAnswerRows(),
    getRecentAssignments(),
  ]);
  const all = must(idioms) as Pick<Idiom, "set_id" | "hangul" | "hanja" | "cloze_sentence">[];
  return {
    ready: recent !== null,
    sets: (must(sets) as { id: number; title: string; visible: boolean }[]).map(
      (s): RecommendSet => ({
        ...s,
        items: all
          .filter((i) => i.set_id === s.id)
          .map((i) => ({ hangul: i.hangul, hanja: i.hanja, cloze: !!i.cloze_sentence?.includes("____") })),
      }),
    ),
    answers,
    recent: recent ?? [],
  };
}

/** 추천 과제 한 개와 그 안의 사자성어. 비공개 묶음이라도 선생님이 출제한 것은 보인다. */
export async function getAssignment(id: number): Promise<{ assignment: Assignment; idioms: Idiom[]; choices: Idiom[] } | null> {
  const a = must(await db().from("study_assignments").select(ASSIGN_COLS).eq("id", id).maybeSingle()) as Assignment | null;
  if (!a) return null;
  const [mine, open] = await Promise.all([db().from("idioms").select("*").in("hangul", a.hanguls).order("seq"), getStudyData()]);
  const seen = new Set<string>();
  const idioms = (must(mine) as Idiom[]).filter((i) => !seen.has(i.hangul) && seen.add(i.hangul));
  return { assignment: a, idioms, choices: [...idioms, ...open.idioms.filter((i) => !seen.has(i.hangul))] };
}
