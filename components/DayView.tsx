"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addExtraAction, removeExtraAction, setCheckAction } from "@/app/actions";
import { addDays, formatDate, shortDate } from "@/lib/dates";
import { canEditDate, type Role } from "@/lib/schedule";
import type { CarryItem, DayData, DayItem } from "@/lib/queries";
import { ASSIGN_MODE_NAME, PASS_COUNT } from "@/lib/recommend";
import { safe } from "@/lib/safe";
import { useToast } from "./useToast";

function Count({ done, total }: { done: number; total: number }) {
  return (
    <span>
      {done}/{total}
    </span>
  );
}

export default function DayView({ data: initial, role, today }: { data: DayData; role: Role; today: string }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();
  useEffect(() => setData(initial), [initial]);

  const editable = canEditDate(role, today, data.date);
  const teacher = role === "teacher";

  async function toggle(kind: "default" | "extra", id: number, date: string, done: boolean) {
    const patch = (d: DayData, value: boolean): DayData => ({
      ...d,
      defaults: kind === "default" && date === d.date ? d.defaults.map((x) => (x.id === id ? { ...x, done: value } : x)) : d.defaults,
      extras: kind === "extra" && date === d.date ? d.extras.map((x) => (x.id === id ? { ...x, done: value } : x)) : d.extras,
      carry: d.carry.map((c) => (c.kind === kind && c.id === id && c.date === date ? { ...c, done: value } : c)),
    });
    setData((d) => patch(d, done));
    const r = await safe(setCheckAction({ kind, date, id, done }));
    if (!r.ok) {
      setData((d) => patch(d, !done));
      show(r.error ?? "저장하지 못했습니다.");
    }
  }

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    if (busy) return;
    setBusy(true);
    const r = await safe(fn());
    if (!r.ok) show(r.error ?? "처리하지 못했습니다.");
    // 연결이 끊긴 상태에서 새로 고치면 화면이 오류 페이지로 바뀐다
    if (!r.offline) router.refresh();
    setBusy(false);
  }

  const dDone = data.defaults.filter((x) => x.done).length;
  const eDone = data.extras.filter((x) => x.done).length;
  // 주말에 함께 보이는 지난 평일 추천 과제는 밀린 과제처럼 이 날의 합계에서 뺀다
  const dayAssigned = data.assignments.filter((x) => x.date === data.date);
  const aDone = dayAssigned.filter((x) => x.done_at).length;
  const total = data.defaults.length + data.extras.length + dayAssigned.length;
  const done = dDone + eDone + aDone;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const carryLeft = data.carry.filter((c) => !c.done).length;

  const row = (x: DayItem, kind: "default" | "extra") => (
    <div className="item-line" key={`${kind}-${x.id}`}>
      <button
        type="button"
        className={`task${x.done ? " done" : ""}`}
        role="checkbox"
        aria-checked={x.done}
        disabled={!editable}
        onClick={() => toggle(kind, x.id, data.date, !x.done)}
      >
        <span className="box" aria-hidden="true">
          {x.done ? "✓" : ""}
        </span>
      <span className="title">{x.title}</span>
        {x.madeUpOn && x.madeUpOn !== data.date && <span className="tag">{shortDate(x.madeUpOn)} 보충</span>}
      </button>

      {kind === "extra" && teacher && (
        <div className="side">
          <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(() => removeExtraAction({ date: data.date, listId: x.id }))}>
            오늘에서 빼기
          </button>
        </div>
      )}
    </div>
  );

  const carryRow = (c: CarryItem) => (
    <button
      key={`${c.kind}-${c.id}-${c.date}`}
      type="button"
      className={`task${c.done ? " done" : ""}`}
      role="checkbox"
      aria-checked={c.done}
      onClick={() => toggle(c.kind, c.id, c.date, !c.done)}
    >
      <span className="box" aria-hidden="true">
        {c.done ? "✓" : ""}
      </span>
      <span className="title">{c.title}</span>
      <span className="tag">{formatDate(c.date)}</span>
    </button>
  );

  return (
    <>
      <div className="row between">
        <h1>
          {formatDate(data.date)} {data.date === today && <span className="muted">· 오늘</span>}
        </h1>
        {teacher && (
          <div className="row">
            <Link className="btn ghost sm" href={`/?date=${addDays(data.date, -1)}`}>
              ← 전날
            </Link>
            <Link className="btn ghost sm" href="/">
              오늘
            </Link>
            <Link className="btn ghost sm" href={`/?date=${addDays(data.date, 1)}`}>
              다음날 →
            </Link>
          </div>
        )}
      </div>

      <div className="card" aria-live="polite">
        <div className="summary">
          <span>전체 완료</span>
          <span className="big">
            <Count done={done} total={total} />
          </span>
          <span className="muted">
            기본 <Count done={dDone} total={data.defaults.length} /> · 추가 <Count done={eDone} total={data.extras.length} />
            {dayAssigned.length > 0 && (
              <>
                {" "}
                · 추천 <Count done={aDone} total={dayAssigned.length} />
              </>
            )}
          </span>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="전체 완료율">
          <i style={{ width: `${pct}%` }} />
        </div>
        {total > 0 && done === total && (
          <p className="all-done">{data.date === today ? "오늘" : "이 날의"} 과제를 모두 끝냈어요 🎉</p>
        )}
      </div>

      {data.carry.length > 0 && (
        <section aria-labelledby="carry-h">
          <h2 id="carry-h">밀린 과제 {carryLeft > 0 ? `· ${carryLeft}개 남음` : "· 모두 보충했어요 🎉"}</h2>
          <p className="muted">이번 주 월~금에 못 한 과제예요. 체크하면 원래 날짜의 칸이 완료로 바뀌고, 보충한 날이 기록돼요.</p>
          {data.carry.map(carryRow)}
        </section>
      )}

      {data.assignments.length > 0 && (
        <section aria-labelledby="rec-h">
          <h2 id="rec-h">사자성어 추천 과제</h2>
          {data.assignments.map((a) => (
            <Link key={a.id} href={`/study/assign/${a.id}`} className={`task${a.done_at ? " done" : ""}`}>
              <span className="box" aria-hidden="true">
                {a.done_at ? "✓" : ""}
              </span>
              <span className="title">
                {ASSIGN_MODE_NAME[a.mode]} {a.hanguls.length}문제
              </span>
              <span className="tag">
                {a.date !== data.date && `${formatDate(a.date)} · `}
                {a.done_at ? "통과" : `100점 ${a.perfect_count}/${PASS_COUNT}회 →`}
              </span>
            </Link>
          ))}
        </section>
      )}

      <section aria-labelledby="def-h">
        <h2 id="def-h">기본 과제</h2>
        {data.defaults.length === 0 ? (
          <p className="muted">이 날의 기본 과제가 없어요.</p>
        ) : (
          <div className="grid2">{data.defaults.map((x) => row(x, "default"))}</div>
        )}
      </section>

      <section aria-labelledby="ext-h">
        <h2 id="ext-h">추가 과제</h2>
        {data.extras.length === 0 ? <p className="muted">추가 과제가 없어요.</p> : data.extras.map((x) => row(x, "extra"))}
        {teacher && data.lists.length > 0 && (
          <>
            <p className="muted" style={{ margin: "12px 0 6px" }}>
              추가 과제 목록 — 누르면 이 날에 추가돼요
            </p>
            <div className="card">
              <div className="row">
                {data.lists.map((l) => (
                  <button key={l.id} type="button" className="btn ghost sm" disabled={busy} onClick={() => run(() => addExtraAction({ date: data.date, listId: l.id }))}>
                    + {l.title}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      {!editable && <p className="muted">이 날짜는 보기만 할 수 있어요.</p>}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
