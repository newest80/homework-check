"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteDefaultTask, moveDefaultTask, saveTaskChanges } from "@/app/admin/actions";
import { WD_LABEL } from "@/lib/dates";
import type { DefaultTask, TaskDay } from "@/lib/schedule";
import { useToast } from "../useToast";

type R = { ok: boolean; error?: string };

export default function TasksEditor({ tasks, days, today }: { tasks: DefaultTask[]; days: TaskDay[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const { toast, show } = useToast(4000);

  // 저장 전에 바꾼 내용만 담는다. 저장 버튼을 눌러야 서버에 반영된다.
  const [names, setNames] = useState<Record<number, string>>({});
  const [dayEdits, setDayEdits] = useState<Record<string, boolean>>({});
  const [study, setStudy] = useState<number | null | undefined>(undefined);
  // 새로 추가한 과제도 저장 전에는 서버에 만들지 않는다.
  const [newRows, setNewRows] = useState<{ key: number; title: string; days: boolean[] }[]>([]);
  const [nextKey, setNextKey] = useState(1);

  const baseOn = (taskId: number, w: number) =>
    days.some((d) => d.task_id === taskId && d.weekday === w && d.valid_from <= today && (d.valid_to === null || d.valid_to >= today));
  const dayOn = (taskId: number, w: number) => dayEdits[`${taskId}-${w}`] ?? baseOn(taskId, w);
  const baseStudy = tasks.find((t) => t.opens_study)?.id ?? null;
  const studyId = study === undefined ? baseStudy : study;
  const dirty = Object.keys(names).length > 0 || Object.keys(dayEdits).length > 0 || study !== undefined || newRows.length > 0;

  function setDay(taskId: number, w: number, on: boolean) {
    setDayEdits((prev) => {
      const next = { ...prev };
      if (on === baseOn(taskId, w)) delete next[`${taskId}-${w}`];
      else next[`${taskId}-${w}`] = on;
      return next;
    });
  }

  function setAll(taskId: number, on: boolean) {
    for (let w = 1; w <= 7; w++) setDay(taskId, w, on);
  }

  function setName(t: DefaultTask, v: string) {
    setNames((prev) => {
      const next = { ...prev };
      if (v.trim() === t.title) delete next[t.id];
      else next[t.id] = v;
      return next;
    });
  }

  function setStudyLink(id: number, on: boolean) {
    const value = on ? id : null;
    setStudy(value === baseStudy ? undefined : value);
  }

  function discard() {
    setNames({});
    setDayEdits({});
    setStudy(undefined);
    setNewRows([]);
  }

  function addRow() {
    const v = title.trim();
    if (!v) return;
    setNewRows((prev) => [...prev, { key: nextKey, title: v, days: Array(7).fill(false) }]);
    setNextKey(nextKey + 1);
    setTitle("");
  }

  function patchRow(key: number, patch: Partial<{ title: string; days: boolean[] }>) {
    setNewRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function save() {
    if (busy || !dirty) return;
    const nameList = Object.entries(names).map(([id, v]) => ({ id: Number(id), title: v }));
    if (nameList.some((n) => !n.title.trim()) || newRows.some((r) => !r.title.trim())) {
      show("과제 이름을 비울 수 없어요.");
      return;
    }
    setBusy(true);
    const r = await saveTaskChanges({
      added: newRows.map((n) => ({ title: n.title, weekdays: n.days.map((on, k) => (on ? k + 1 : 0)).filter(Boolean) })),
      names: nameList,
      days: Object.entries(dayEdits).map(([k, on]) => {
        const [taskId, weekday] = k.split("-").map(Number);
        return { taskId, weekday, on };
      }),
      ...(study !== undefined ? { opensStudy: study } : {}),
    });
    if (r.ok) {
      discard();
      router.refresh();
      show("저장했어요.");
    } else {
      show(r.error ?? "저장하지 못했습니다.");
    }
    setBusy(false);
  }

  /** 추가·순서·삭제는 바로 반영되므로, 저장하지 않은 변경이 있으면 먼저 저장하게 한다. */
  async function runNow(fn: () => Promise<R>) {
    if (busy) return;
    if (dirty) {
      show("바꾼 내용을 먼저 저장하세요.");
      return;
    }
    setBusy(true);
    const r = await fn();
    if (!r.ok) show(r.error ?? "처리하지 못했습니다.");
    else router.refresh();
    setBusy(false);
    return r;
  }

  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start", marginBottom: 14 }}>
        <p className="muted" style={{ flex: 1, margin: 0 }}>
          과제 추가, 요일, 이름, 사자성어 연결은 바꾼 뒤 <b>저장</b>을 눌러야 반영돼요. 저장하면 <b>저장한 날부터</b> 적용되고, 지난 날은 그때 설정대로 남아요.
        </p>
        <div style={{ textAlign: "right" }}>
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
            <button className="btn ghost sm" type="button" disabled={busy || !dirty} onClick={discard}>
              되돌리기
            </button>
            <button className="btn ok sm" type="button" disabled={busy || !dirty} onClick={save}>
              {busy ? "저장 중…" : "저장"}
            </button>
          </div>
          {dirty && (
            <div className="muted" style={{ fontSize: "0.85em", marginTop: 4 }}>
              저장하지 않은 변경이 있어요.
            </div>
          )}
        </div>
      </div>
      <div className="table-wrap">
        <table className="grid tasks">
          <thead>
            <tr>
              <th scope="col">과제</th>
              {WD_LABEL.map((w) => (
                <th key={w} scope="col">
                  {w}
                </th>
              ))}
              <th scope="col">전체</th>
              <th scope="col">사자성어 연결</th>
              <th scope="col">순서·삭제</th>
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 && newRows.length === 0 && (
              <tr>
                <td colSpan={11} className="muted" style={{ textAlign: "left" }}>
                  아직 기본 과제가 없어요. 아래에서 추가하세요.
                </td>
              </tr>
            )}
            {tasks.map((t, i) => {
              const all = WD_LABEL.every((_, k) => dayOn(t.id, k + 1));
              return (
                <tr key={t.id}>
                  <td>
                    <input
                      className="inline"
                      type="text"
                      value={names[t.id] ?? t.title}
                      aria-label="과제 이름"
                      maxLength={60}
                      style={{ width: 130 }}
                      onChange={(e) => setName(t, e.target.value)}
                    />
                  </td>
                  {WD_LABEL.map((w, k) => (
                    <td key={w}>
                      <input
                        type="checkbox"
                        checked={dayOn(t.id, k + 1)}
                        disabled={busy}
                        aria-label={`${t.title} ${w}요일`}
                        style={{ width: 22, height: 22 }}
                        onChange={(e) => setDay(t.id, k + 1, e.target.checked)}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="btn ghost xs"
                      disabled={busy}
                      aria-label={`${t.title} 전체 요일 ${all ? "해제" : "선택"}`}
                      onClick={() => setAll(t.id, !all)}
                    >
                      {all ? "해제" : "전체"}
                    </button>
                  </td>
                  <td>
                    <label>
                      <input type="checkbox" checked={studyId === t.id} disabled={busy} onChange={(e) => setStudyLink(t.id, e.target.checked)} /> 연결
                    </label>
                  </td>
                  <td>
                    <div className="row" style={{ flexWrap: "nowrap", justifyContent: "center" }}>
                      <button type="button" className="btn ghost xs" disabled={busy || i === 0} aria-label="위로" onClick={() => runNow(() => moveDefaultTask(t.id, -1))}>
                        ↑
                      </button>
                      <button type="button" className="btn ghost xs" disabled={busy || i === tasks.length - 1} aria-label="아래로" onClick={() => runNow(() => moveDefaultTask(t.id, 1))}>
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn danger xs"
                        disabled={busy}
                        onClick={() => {
                          if (dirty) return show("바꾼 내용을 먼저 저장하세요.");
                          if (confirm(`"${t.title}" 과제를 삭제할까요?\n지난 기록은 남아요.`)) runNow(() => deleteDefaultTask(t.id));
                        }}
                      >
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {newRows.map((r) => {
              const all = r.days.every(Boolean);
              return (
                <tr key={`new-${r.key}`} style={{ background: "var(--amber-bg, #fff9db)" }}>
                  <td>
                    <input
                      className="inline"
                      type="text"
                      value={r.title}
                      aria-label="새 과제 이름"
                      maxLength={60}
                      style={{ width: 130 }}
                      onChange={(e) => patchRow(r.key, { title: e.target.value })}
                    />
                    <div className="muted" style={{ fontSize: "0.8em" }}>
                      새 과제 · 저장 전
                    </div>
                  </td>
                  {WD_LABEL.map((w, k) => (
                    <td key={w}>
                      <input
                        type="checkbox"
                        checked={r.days[k]}
                        disabled={busy}
                        aria-label={`${r.title} ${w}요일`}
                        style={{ width: 22, height: 22 }}
                        onChange={(e) => patchRow(r.key, { days: r.days.map((d, j) => (j === k ? e.target.checked : d)) })}
                      />
                    </td>
                  ))}
                  <td>
                    <button type="button" className="btn ghost xs" disabled={busy} onClick={() => patchRow(r.key, { days: Array(7).fill(!all) })}>
                      {all ? "해제" : "전체"}
                    </button>
                  </td>
                  <td className="muted">저장 후 연결</td>
                  <td>
                    <button type="button" className="btn ghost xs" disabled={busy} onClick={() => setNewRows((prev) => prev.filter((x) => x.key !== r.key))}>
                      취소
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>


      <form
        className="row"
        style={{ marginTop: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          addRow();
        }}
      >
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="새 기본 과제 이름" aria-label="새 기본 과제 이름" maxLength={60} />
        <button className="btn" type="submit" disabled={busy || !title.trim()}>
          + 추가 (저장 전)
        </button>
      </form>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}