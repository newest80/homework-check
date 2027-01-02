"use client";

import { useEffect, useRef, useState } from "react";
import { setCheckAction, setWeekAllAction } from "@/app/actions";
import { shortDate, WD_LABEL } from "@/lib/dates";
import { canEditDate, type Role } from "@/lib/schedule";
import type { WeekData, WeekRow } from "@/lib/queries";
import { safe } from "@/lib/safe";
import { useToast } from "./useToast";

export default function WeekView({ data: initial, role, today }: { data: WeekData; role: Role; today: string }) {
  const [data, setData] = useState(initial);
  const { toast, show } = useToast();
  useEffect(() => setData(initial), [initial]);

  const teacher = role === "teacher";
  const wrap = useRef<HTMLDivElement>(null);

  // 좁은 화면에서는 오늘 열이 고정된 과제 열 바로 옆에 오도록 옮긴다(지난 요일은 밀어서 본다)
  useEffect(() => {
    const box = wrap.current;
    const th = box?.querySelector<HTMLElement>("th.today");
    const first = box?.querySelector<HTMLElement>("thead th");
    if (box && th && first) box.scrollLeft = th.offsetLeft - first.offsetWidth;
  }, [data.start]);

  function patchCell(kind: WeekRow["kind"], id: number, date: string, done: boolean, madeUp: boolean) {
    setData((d) => ({
      ...d,
      rows: d.rows.map((r) =>
        r.kind === kind && r.id === id ? { ...r, cells: r.cells.map((c) => (c.date === date ? { ...c, done, madeUp } : c)) } : r,
      ),
    }));
  }

  async function toggle(row: WeekRow, date: string, done: boolean) {
    const madeUp = done && date < today;
    patchCell(row.kind, row.id, date, done, madeUp);
    const r = await safe(setCheckAction({ kind: row.kind, date, id: row.id, done }));
    if (!r.ok) {
      patchCell(row.kind, row.id, date, !done, false);
      show(r.error ?? "저장하지 못했습니다.");
    }
  }

  async function all(row: WeekRow, done: boolean) {
    const what = done ? "모두 완료로 표시할까요?" : "체크를 모두 해제할까요?";
    if (!confirm(`"${row.title}"의 이번 화면 한 주를 ${what}\n아직 오지 않은 날도 포함되고, 보충한 기록은 지워져요.`)) return;
    const before = data;
    setData((d) => ({
      ...d,
      rows: d.rows.map((r) =>
        r.kind === row.kind && r.id === row.id ? { ...r, cells: r.cells.map((c) => (c.on ? { ...c, done, madeUp: false } : c)) } : r,
      ),
    }));
    const r = await safe(setWeekAllAction({ kind: row.kind, id: row.id, weekOf: data.start, done }));
    if (!r.ok) {
      setData(before);
      show(r.error ?? "저장하지 못했습니다.");
    }
  }

  const section = (title: string, kind: WeekRow["kind"]) => {
    const rows = data.rows.filter((r) => r.kind === kind);
    return (
      <>
        <tr className="sec">
          <th colSpan={teacher ? 9 : 8} scope="colgroup">
            {title}
          </th>
        </tr>
        {rows.length === 0 && (
          <tr>
            <td colSpan={teacher ? 9 : 8} className="muted" style={{ textAlign: "left" }}>
              없음
            </td>
          </tr>
        )}
        {rows.map((r) => {
          const allDone = r.cells.filter((c) => c.on).every((c) => c.done);
          return (
            <tr key={`${r.kind}-${r.id}`}>
              <td>{r.title}</td>
              {r.cells.map((c) => (
                <td key={c.date}>
                  {c.on ? (
                    <button
                      type="button"
                      className={`cell${c.done ? (c.madeUp ? " madeup" : " done") : ""}`}
                      role="checkbox"
                      aria-checked={c.done}
                      aria-label={`${r.title} ${shortDate(c.date)}${c.madeUp ? " 보충 완료" : ""}`}
                      disabled={r.auto || !canEditDate(role, today, c.date)}
                      onClick={() => toggle(r, c.date, !c.done)}
                    >
                      {c.done ? "✓" : ""}
                    </button>
                  ) : (
                    <span className="dash" aria-hidden="true">
                      –
                    </span>
                  )}
                </td>
              ))}
              {teacher && (
                <td>
                  {r.auto ? (
                    <span className="muted">자동</span>
                  ) : (
                    <button type="button" className="btn ghost sm" onClick={() => all(r, !allDone)}>
                      {allDone ? "전체 해제" : "전체"}
                    </button>
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </>
    );
  };

  return (
    <>
      <p className="muted">
        {shortDate(data.dates[0])} ~ {shortDate(data.dates[6])} · <span style={{ color: "var(--ok)" }}>초록</span> 완료 ·{" "}
        <span style={{ color: "var(--amber)" }}>주황</span> 나중에 보충해서 완료
      </p>
      <div className="table-wrap" ref={wrap}>
        <table className={`grid week${teacher ? " teacher" : ""}`}>
          <thead>
            <tr>
              <th scope="col">과제</th>
              {data.dates.map((d, i) => (
                <th key={d} scope="col" className={d === today ? "today" : ""}>
                  {WD_LABEL[i]}
                  <div className="muted">{shortDate(d)}</div>
                </th>
              ))}
              {teacher && <th scope="col">과목</th>}
            </tr>
          </thead>
          <tbody>
            {section("기본 과제", "default")}
            {section("추가 과제", "extra")}
          </tbody>
        </table>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
