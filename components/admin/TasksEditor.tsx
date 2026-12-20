"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  addDefaultTask,
  deleteDefaultTask,
  moveDefaultTask,
  renameDefaultTask,
  setOpensStudy,
  setTaskAllDays,
  toggleTaskDay,
} from "@/app/admin/actions";
import { WD_LABEL } from "@/lib/dates";
import type { DefaultTask, TaskDay } from "@/lib/schedule";
import { useToast } from "../useToast";

type R = { ok: boolean; error?: string };

export default function TasksEditor({ tasks, days, today }: { tasks: DefaultTask[]; days: TaskDay[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const { toast, show } = useToast(4000);

  async function run(fn: () => Promise<R>) {
    if (busy) return;
    setBusy(true);
    const r = await fn();
    if (!r.ok) show(r.error ?? "처리하지 못했습니다.");
    else router.refresh();
    setBusy(false);
    return r;
  }

  const on = (taskId: number, w: number) =>
    days.some((d) => d.task_id === taskId && d.weekday === w && d.valid_from <= today && (d.valid_to === null || d.valid_to >= today));

  return (
    <>
      <p className="muted">
        요일 칸을 누르면 <b>바꾼 날부터</b> 적용되고, 지난 날은 그때 설정대로 남아요. 이름을 바꾸면 지난 기록에도 새 이름으로 보여요.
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
            {tasks.map((t, i) => (
              <tr key={t.id}>
                <td>
                  <input
                    key={t.title}
                    className="inline"
                    type="text"
                    defaultValue={t.title}
                    aria-label="과제 이름"
                    maxLength={60}
                    style={{ width: 130 }}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== t.title) run(() => renameDefaultTask(t.id, v));
                      else e.target.value = t.title;
                    }}
                  />
                </td>
                {WD_LABEL.map((w, k) => (
                  <td key={w}>
                    <input
                      type="checkbox"
                      checked={on(t.id, k + 1)}
                      disabled={busy}
                      aria-label={`${t.title} ${w}요일`}
                      style={{ width: 22, height: 22 }}
                      onChange={(e) => run(() => toggleTaskDay(t.id, k + 1, e.target.checked))}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={busy}
                    aria-label={`${t.title} 전체 요일 ${WD_LABEL.every((_, k) => on(t.id, k + 1)) ? "해제" : "선택"}`}
                    onClick={() => run(() => setTaskAllDays(t.id, !WD_LABEL.every((_, k) => on(t.id, k + 1))))}
                  >
                    {WD_LABEL.every((_, k) => on(t.id, k + 1)) ? "해제" : "전체"}
                  </button>
                </td>
                <td>
                  <label>
                    <input
                      type="checkbox"
                      checked={t.opens_study}
                      disabled={busy}
                      onChange={(e) => run(() => setOpensStudy(t.id, e.target.checked))}
                    />{" "}
                    연결
                  </label>
                </td>
                <td>
                  <div className="row" style={{ flexWrap: "nowrap", justifyContent: "center" }}>
                    <button type="button" className="btn ghost sm" disabled={busy || i === 0} aria-label="위로" onClick={() => run(() => moveDefaultTask(t.id, -1))}>
                      ↑
                    </button>
                    <button type="button" className="btn ghost sm" disabled={busy || i === tasks.length - 1} aria-label="아래로" onClick={() => run(() => moveDefaultTask(t.id, 1))}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn danger sm"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`"${t.title}" 과제를 삭제할까요?\n지난 기록은 남아요.`)) run(() => deleteDefaultTask(t.id));
                      }}
                    >
                      삭제
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="row"
        style={{ marginTop: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run(() => addDefaultTask(title));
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
