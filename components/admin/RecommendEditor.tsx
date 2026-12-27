"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createAssignment, deleteAssignment } from "@/app/admin/actions";
import { addDays, formatDate } from "@/lib/dates";
import type { Assignment, RecommendSet } from "@/lib/queries";
import { ASSIGN_MODE_NAME, ASSIGN_MODES, MAX_ASSIGN, PASS_COUNT, recommendMode, type AssignMode, type Recommendation } from "@/lib/recommend";
import { safe } from "@/lib/safe";
import { useToast } from "../useToast";

const COUNTS = [5, 10, 15, 20];

export default function RecommendEditor({ sets, ranked, recent, today }: { sets: RecommendSet[]; ranked: Recommendation[]; recent: Assignment[]; today: string }) {
  const router = useRouter();
  const { toast, show } = useToast(4000);
  const [busy, setBusy] = useState(false);
  const [setIds, setSetIds] = useState(() => new Set(sets.filter((s) => s.visible).map((s) => s.id)));
  const [count, setCount] = useState(COUNTS[0]);
  // null이면 추천 그대로, 아니면 선생님이 직접 고른 것
  const [custom, setCustom] = useState<Set<string> | null>(null);
  const [customMode, setCustomMode] = useState<AssignMode | null>(null);
  const [date, setDate] = useState(today);

  const info = useMemo(() => new Map(sets.filter((s) => setIds.has(s.id)).flatMap((s) => s.items.map((i) => [i.hangul, i]))), [sets, setIds]);
  const list = useMemo(() => ranked.filter((r) => info.has(r.hangul)), [ranked, info]);
  const picked = custom ? list.filter((r) => custom.has(r.hangul)) : list.slice(0, count);
  const pickedSet = new Set(picked.map((r) => r.hangul));
  const suggestion = recommendMode(picked);
  const mode = customMode ?? suggestion.mode;
  const noCloze = mode === "cloze" ? picked.filter((r) => !info.get(r.hangul)!.cloze) : [];

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    if (busy) return;
    setBusy(true);
    const r = await safe(fn());
    show(r.ok ? done : (r.error ?? "처리하지 못했습니다."));
    if (r.ok) router.refresh();
    setBusy(false);
  }

  const reset = () => {
    setCustom(null);
    setCustomMode(null);
  };

  return (
    <>
      <p className="muted">
        정답률이 낮은 순서로 늘어놓았어요. 내면 그 날의 추가 과제에 들어가요. 전체를 100점으로 {PASS_COUNT}번 풀어야 통과하고, 그날 과제를 모두 통과하면 기본 과제의 사자성어가 자동으로 체크돼요.
      </p>
      <div className="row" role="group" aria-label="묶음">
        {sets.map((s) => (
          <label key={s.id} className="hit-label">
            <input
              type="checkbox"
              checked={setIds.has(s.id)}
              onChange={(e) => {
                const n = new Set(setIds);
                if (e.target.checked) n.add(s.id);
                else n.delete(s.id);
                setSetIds(n);
                reset();
              }}
            />
            {s.title}
            {!s.visible && <span className="muted">(비공개)</span>}
          </label>
        ))}
      </div>
      <div className="row" role="group" aria-label="문제 수" style={{ margin: "8px 0" }}>
        {COUNTS.map((n) => {
          const on = !custom && count === n;
          return (
            <button key={n} type="button" className={`btn sm${on ? "" : " ghost"}`} aria-pressed={on} onClick={() => { setCount(n); reset(); }}>
              추천 {n}개
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="row">
          <label htmlFor="rec-mode">방식</label>
          <select id="rec-mode" value={mode} onChange={(e) => setCustomMode(e.target.value as AssignMode)}>
            {ASSIGN_MODES.map((m) => (
              <option key={m} value={m}>
                {ASSIGN_MODE_NAME[m]}
                {m === suggestion.mode ? " (추천)" : ""}
              </option>
            ))}
          </select>
          <label htmlFor="rec-date">날짜</label>
          <select id="rec-date" value={date} onChange={(e) => setDate(e.target.value)}>
            {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d, i) => (
              <option key={d} value={d}>
                {formatDate(d)}
                {i === 0 ? " · 오늘" : i === 1 ? " · 내일" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn"
            disabled={busy || picked.length === 0 || picked.length > MAX_ASSIGN || noCloze.length > 0}
            onClick={() => run(() => createAssignment({ date, mode, hanguls: picked.map((r) => r.hangul) }), `${date === today ? "오늘" : formatDate(date)} 추가 과제로 냈어요.`)}
          >
            {picked.length}문제 {date === today ? "오늘 " : ""}추가 과제로 내기
          </button>
        </div>
        {picked.length > 0 && <p className="muted">{suggestion.reason}</p>}
        {noCloze.length > 0 && <p className="err">빈칸 문장이 없어요: {noCloze.map((r) => r.hangul).join(", ")}</p>}
        {picked.length > MAX_ASSIGN && <p className="err">한 번에 {MAX_ASSIGN}개까지 낼 수 있어요.</p>}
      </div>

      <div className="card">
        {list.length === 0 && <p className="muted">묶음을 하나 이상 고르세요.</p>}
        {list.map((r) => (
          <label className="pick" key={r.hangul}>
            <input
              type="checkbox"
              checked={pickedSet.has(r.hangul)}
              onChange={(e) => {
                const n = new Set(pickedSet);
                if (e.target.checked) n.add(r.hangul);
                else n.delete(r.hangul);
                setCustom(n);
              }}
            />
            <span className="why">
              <b>{r.hangul}</b>
              <span className="hanja">{info.get(r.hangul)!.hanja}</span>
              <span className="muted" style={{ display: "block" }}>
                {r.reasons.join(" · ")}
              </span>
            </span>
            <span className="muted rate">{r.rate !== null && (
                <>
                  정답률 <b>{r.rate}%</b> ({r.tries - r.wrong}/{r.tries})
                </>
              )}</span>
          </label>
        ))}
      </div>

      <h2>출제한 과제</h2>
      {recent.length === 0 && <p className="muted">아직 출제한 추천 과제가 없어요.</p>}
      {recent.map((a) => (
        <div className="card row between" key={a.id}>
          <span style={{ flex: 1, minWidth: 200 }}>
            <b>
              {formatDate(a.date)} · {ASSIGN_MODE_NAME[a.mode]} {a.hanguls.length}문제
            </b>{" "}
            {a.done_at ? <span className="good">통과</span> : <span className="muted">{a.correct === null ? "아직 안 풂" : "푸는 중"}</span>}
            {a.correct !== null && (
              <span className="muted">
                {" "}
                · 100점 {a.perfect_count}/{PASS_COUNT}회 · 첫 풀이 {a.correct}/{a.hanguls.length}
              </span>
            )}
            <span className="muted" style={{ display: "block" }}>
              {a.hanguls.join(", ")}
            </span>
          </span>
          <button
            type="button"
            className="btn danger sm"
            disabled={busy}
            onClick={() => {
              if (confirm("이 추천 과제를 지울까요?\n푼 퀴즈 기록은 남아요.")) void run(() => deleteAssignment(a.id), "지웠어요.");
            }}
          >
            삭제
          </button>
        </div>
      ))}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
