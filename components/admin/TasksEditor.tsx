"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDefaultTask, deleteDefaultTask, moveDefaultTask, saveTaskChanges } from "@/app/admin/actions";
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

  const baseOn = (taskId: number, w: number) =>
    days.some((d) => d.task_id === taskId && d.weekday === w && d.valid_from <= today && (d.valid_to === null || d.valid_to >= today));
  const dayOn = (taskId: number, w: number) => dayEdits[`${taskId}-${w}`] ?? baseOn(taskId, w);
  const baseStudy = tasks.find((t) => t.opens_study)?.id ?? null;
  const studyId = study === undefined ? baseStudy : study;
  const dirty = Object.keys(names).length > 0 || Object.keys(dayEdits).length > 0 || study !== undefined;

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
  }

  async function save() {
    if (busy || !dirty) return;
    const nameList = Object.entries(names).map(([id, v]) => ({ id: Number(id), title: v }));
    if (nameList.some((n) => !n.title.trim())) {
      show("과제 이름을 비울 수 없어요.");
      return;
    }
    setBusy(true);
    const r = await saveTaskChanges({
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
      <p className="muted">
        요일·이름·사자성어 연결은 바꾼 뒤 <b>저장</b>을 눌러야 반영돼요. 저장하면 <b>저장한 날부터</b> 적용되고, 지난 날은 그때 설정대로 남아요.
      </p>
      <div className="table-wrap">
        <table className="grid">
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
            {tasks.length === 0 && (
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
                      className="btn ghost sm"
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
                      <button type="button" className="btn ghost sm" disabled={busy || i === 0} aria-label="위로" onClick={() => runNow(() => moveDefaultTask(t.id, -1))}>
                        ↑
                      </button>
                      <button type="button" className="btn ghost sm" disabled={busy || i === tasks.length - 1} aria-label="아래로" onClick={() => runNow(() => moveDefaultTask(t.id, 1))}>
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn danger sm"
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
          </tbody>
        </table>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ok" type="button" disabled={busy || !dirty} onClick={save}>
          {busy ? "저장 중…" : "저장"}
        </button>
        <button className="btn ghost" type="button" disabled={busy || !dirty} onClick={discard}>
          되돌리기
        </button>
        {dirty && <span className="muted">저장하지 않은 변경이 있어요.</span>}
      </div>

      <form
        className="row"
        style={{ marginTop: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await runNow(() => addDefaultTask(title));
          if (r?.ok) setTitle("");
        }}
      >
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="새 기본 과제 이름" aria-label="새 기본 과제 이름" maxLength={60} />
        <button className="btn" type="submit" disabled={busy || !title.trim()}>
          + 추가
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