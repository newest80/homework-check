"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { recordQuizAction, type QuizMode } from "@/app/actions";
import type { Idiom, MatchExam } from "@/lib/queries";
import { highlightParts, isCorrectAnswer, meaningOptions, score, shuffle } from "@/lib/study";
import { buzz, ding, speakKorean, stopSpeaking } from "@/lib/sound";
import { safe } from "@/lib/safe";
import HangulBox from "./HangulBox";

export function Meaning({ text, keys }: { text: string; keys: string[] }) {
  return (
    <>
      {highlightParts(text, keys).map((p, i) =>
        p.mark ? (
          <mark key={i} className="key">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** 지금 푸는 중인지 StudyApp에 알린다(옮기기 전 확인용) */
export const ProgressContext = createContext<MutableRefObject<boolean>>({ current: false });

function useProgress(active: boolean) {
  const flag = useContext(ProgressContext);
  useEffect(() => {
    flag.current = active;
    return () => {
      flag.current = false;
    };
  }, [flag, active]);
}

// ───────────── 결과 화면 (공통) ─────────────
type Wrong = { key: string | number; title: ReactNode; mine?: string };
type LogItem = { hangul: string; correct: boolean; given?: string };

/** 퀴즈 기록에 남길 범위 이름(예: "41~60번 1세트"). StudyApp이 정해 준다. */
export const QuizLabelContext = createContext("");
/** 추천 과제로 푸는 중이면 그 번호 */
export const AssignmentContext = createContext<number | undefined>(undefined);

function ResultView({
  correct,
  total,
  wrongs,
  onRetry,
  onRetryWrong,
  onNextSet,
  mode,
  items,
  label,
}: {
  correct: number;
  total: number;
  wrongs: Wrong[];
  onRetry: () => void;
  onRetryWrong?: () => void;
  onNextSet?: () => void;
  mode: QuizMode;
  items: LogItem[];
  label?: string;
}) {
  const pt = score(correct, total);
  const ctxLabel = useContext(QuizLabelContext);
  const assignmentId = useContext(AssignmentContext);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(false);
  const sent = useRef(false);
  const record = async () => {
    setSaveError(null);
    const r = await safe(recordQuizAction({ mode, label: label ?? ctxLabel, items, assignmentId }));
    setSkipped(r.ok && "skipped" in r && r.skipped === true);
    // 추천 과제는 저장돼야 완료가 되므로 실패를 알린다
    if (!r.ok && assignmentId !== undefined) setSaveError(r.error ?? "저장하지 못했어요.");
  };
  // 결과 화면이 처음 나올 때 한 번만 기록한다. 기록이 실패해도 화면에는 영향이 없다.
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void record();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="card">
      <div className="score">
        <div>최종 점수</div>
        <div className="pt">{pt}점</div>
        <div>
          {correct} / {total} 정답
        </div>
      </div>
      {skipped && <p className="muted">선생님으로 로그인한 상태라 이 결과는 기록에 남지 않았어요.</p>}
      {saveError && (
        <div className="row" role="alert">
          <span className="err">{saveError}</span>
          <button type="button" className="btn sm" onClick={() => void record()}>
            다시 저장
          </button>
        </div>
      )}
      {wrongs.length > 0 ? (
        <>
          <h2>틀린 문제</h2>
          {wrongs.map((w) => (
            <div className="mean" key={w.key}>
              • {w.title}
              {w.mine !== undefined && (
                <div className="err" style={{ fontWeight: 400 }}>
                  내가 쓴 답: <b>{w.mine || "(입력 없음)"}</b>
                </div>
              )}
            </div>
          ))}
        </>
      ) : (
        <p className="score">🎉 모두 정답!</p>
      )}
      <div className="row" style={{ marginTop: 14 }}>
        <button type="button" className="btn" onClick={onRetry}>
          이 세트 다시 풀기
        </button>
        {onRetryWrong && wrongs.length > 0 && (
          <button type="button" className="btn danger" onClick={onRetryWrong}>
            틀린 문제만 다시 풀기
          </button>
        )}
        {onNextSet && (
          <button type="button" className="btn gray" onClick={onNextSet}>
            다음 세트 ▶
          </button>
        )}
      </div>
    </div>
  );
}

function idiomTitle(i: Idiom) {
  return (
    <>
      <b>{i.hangul}</b> ({i.hanja}) — <Meaning text={i.meaning} keys={i.key_phrases} />
    </>
  );
}

// ───────────── 목록 ─────────────
export function ListMode({ idioms }: { idioms: Idiom[] }) {
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const reset = () => {
    setHidden(true);
    setShown(new Set());
    window.scrollTo(0, 0);
  };
  const toggle = (id: number) => {
    if (!hidden) return;
    setShown((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setHidden((h) => !h);
            setShown(new Set());
          }}
        >
          {hidden ? "사자성어 보이기" : "사자성어 가리기"}
        </button>
        <button type="button" className="btn warn" onClick={reset}>
          ↻ 다시하기
        </button>
        <span className="muted">가린 상태에서 항목을 누르면 정답이 보여요.</span>
      </div>
      <div className="idiom-list">
      {idioms.map((d) => {
        const visible = !hidden || shown.has(d.id);
        return (
          <div className="card" key={d.id}>
            <div
              style={{ display: "flex", gap: 10, cursor: hidden ? "pointer" : "default" }}
              role={hidden ? "button" : undefined}
              tabIndex={hidden ? 0 : undefined}
              aria-pressed={hidden ? visible : undefined}
              onClick={() => toggle(d.id)}
              onKeyDown={(e) => {
                if (!hidden || (e.key !== "Enter" && e.key !== " ")) return;
                e.preventDefault();
                toggle(d.id);
              }}
            >
              <div className="no">{d.seq}</div>
              <div>
                <div style={{ visibility: visible ? "visible" : "hidden" }}>
                  <span className="idiom">{d.hangul}</span>
                  <span className="hanja">{d.hanja}</span>
                </div>
                <div className="mean">
                  <Meaning text={d.meaning} keys={d.key_phrases} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      </div>
    </>
  );
}

// ───────────── 카드 ─────────────
const MEMO_KEY = "hw-memo";

function loadMemo(): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(MEMO_KEY) ?? "[]") as number[]);
  } catch {
    return new Set();
  }
}

export function CardMode({ idioms }: { idioms: Idiom[] }) {
  const [memo, setMemo] = useState<Set<number>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [shuf, setShuf] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [ci, setCi] = useState(0);
  const [face, setFace] = useState(false);

  useEffect(() => {
    setMemo(loadMemo());
    setLoaded(true);
    return stopSpeaking;
  }, []);

  const byId = useMemo(() => new Map(idioms.map((i) => [i.id, i])), [idioms]);

  const rebuild = (m: Set<number>) => {
    const ids = idioms.filter((i) => !m.has(i.id)).map((i) => i.id);
    setOrder(shuf ? shuffle(ids) : ids);
    setCi(0);
    setFace(false);
  };
  useEffect(() => {
    if (loaded) rebuild(memo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idioms, shuf, loaded]);

  const save = (m: Set<number>) => {
    setMemo(m);
    try {
      localStorage.setItem(MEMO_KEY, JSON.stringify([...m]));
    } catch {
      // 저장소를 못 쓰면 이번 화면에서만 유지
    }
  };

  const known = () => {
    if (!order.length) return;
    ding();
    const id = order[ci];
    save(new Set(memo).add(id));
    const next = order.filter((x) => x !== id);
    setOrder(next);
    setCi(ci >= next.length ? 0 : ci);
    setFace(false);
  };
  const restart = () => {
    if (idioms.some((i) => memo.has(i.id)) && !confirm("이 세트에서 외운 카드 표시를 지우고 처음부터 할까요?")) return;
    const m = new Set(memo);
    idioms.forEach((i) => m.delete(i.id));
    save(m);
    rebuild(m);
  };
  const move = (n: number) => {
    if (!order.length) return;
    setCi((ci + n + order.length) % order.length);
    setFace(false);
    stopSpeaking();
  };
  const flip = () => {
    if (!order.length) return;
    const next = !face;
    setFace(next);
    if (next) speakKorean(byId.get(order[ci])!.hangul);
    else stopSpeaking();
  };

  const total = idioms.length;
  const mc = idioms.filter((i) => memo.has(i.id)).length;
  const cur = order.length ? byId.get(order[ci]) : undefined;

  return (
    <>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span>{cur ? `${ci + 1} / ${order.length} · ` : ""}외운 카드 {mc} / {total}</span>
        <label className="hit-label">
          <input type="checkbox" checked={shuf} onChange={(e) => setShuf(e.target.checked)} /> 섞기
        </label>
      </div>
      {cur && (
        <p className="muted" style={{ textAlign: "center", visibility: face ? "hidden" : "visible" }}>
          눌러서 정답 보기
        </p>
      )}
      <div
        className="card flash"
        role="button"
        tabIndex={0}
        aria-label={cur ? (face ? "카드 뒷면. 누르면 앞면으로" : "카드 앞면. 누르면 정답 보기") : "카드 없음"}
        onClick={flip}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), flip())}
      >
        {!cur ? (
          <>
            <div className="big">🎉</div>
            <div>이 세트의 카드를 모두 외웠어요!</div>
            <div className="muted">아래 &quot;다시하기&quot;를 누르면 처음부터 다시 외울 수 있어요.</div>
          </>
        ) : face ? (
          <>
            <div className="han">{cur.hanja}</div>
            <div className="big">{cur.hangul}</div>
            <div className="mean">
              <Meaning text={cur.meaning} keys={cur.key_phrases} />
            </div>
          </>
        ) : (
          <>
            <div>
              <Meaning text={cur.meaning} keys={cur.key_phrases} />
            </div>
          </>
        )}
      </div>
      <div className="row" style={{ justifyContent: "center", marginTop: 12 }}>
        <button type="button" className="btn gray" onClick={() => move(-1)} disabled={!cur}>
          ◀ 이전
        </button>
        <button type="button" className="btn gray" onClick={() => move(1)} disabled={!cur}>
          다음 ▶
        </button>
        <button type="button" className="btn ok" onClick={known} disabled={!cur}>
          ✅ 외웠어요
        </button>
        <button type="button" className="btn warn" onClick={restart}>
          ↻ 다시하기
        </button>
      </div>
    </>
  );
}

// ───────────── 타자 퀴즈 / 빈칸 쓰기 ─────────────
type WItem = { id: number; prompt: ReactNode; answer: string; idiom: Idiom };

function WriteQuiz({ items, onNextSet, mode }: { items: WItem[]; onNextSet?: () => void; mode: "type" | "cloze" }) {
  const [run, setRun] = useState<WItem[]>(() => shuffle(items));
  const [idx, setIdx] = useState(0);
  const [checked, setChecked] = useState(false);
  const [lastOk, setLastOk] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState<{ item: WItem; mine: string }[]>([]);
  const [resetKey, setResetKey] = useState(0);
  const value = useRef("");

  const start = (list: WItem[]) => {
    setRun(shuffle(list));
    setIdx(0);
    setChecked(false);
    setCorrect(0);
    setWrong([]);
    setResetKey((k) => k + 1);
  };

  const handle = () => {
    const item = run[idx];
    if (!item) return;
    if (checked) {
      setIdx((i) => i + 1);
      setChecked(false);
      setResetKey((k) => k + 1);
      return;
    }
    const v = value.current.trim();
    if (!v) return;
    if (isCorrectAnswer(v, item.answer)) {
      ding();
      setCorrect((c) => c + 1);
      setLastOk(true);
    } else {
      buzz();
      setWrong((w) => [...w, { item, mine: v }]);
      setLastOk(false);
    }
    setChecked(true);
  };
  // 풀지 않고 넘어가기: 오답으로 기록하고 바로 다음 문제로 간다
  const skip = () => {
    const item = run[idx];
    if (!item || checked) return;
    setWrong((w) => [...w, { item, mine: value.current.trim() }]);
    setIdx((i) => i + 1);
    setResetKey((k) => k + 1);
  };
  const solving = idx < run.length && (idx > 0 || checked);
  useProgress(solving);
  const handleRef = useRef(handle);
  handleRef.current = handle;

  // 채점 뒤에는 입력창이 비활성화되므로 Enter로 다음 문제로 넘어간다
  useEffect(() => {
    if (!checked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [checked, idx]);

  if (idx >= run.length) {
    return (
      <ResultView
        correct={correct}
        total={run.length}
        wrongs={wrong.map((w) => ({ key: w.item.id, title: idiomTitle(w.item.idiom), mine: w.mine }))}
        onRetry={() => start(items)}
        onRetryWrong={() => start(wrong.map((w) => w.item))}
        onNextSet={onNextSet}
        mode={mode}
        items={run.map((it) => {
          const w = wrong.find((x) => x.item.id === it.id);
          return { hangul: it.idiom.hangul, correct: !w, given: w?.mine };
        })}
      />
    );
  }

  const item = run[idx];
  const len = Array.from(item.answer.replace(/\s/g, "")).length;
  return (
    <>
      {mode === "cloze" && <p className="muted">아래 문장의 빈칸에 들어갈 사자성어를 한글로 쓰세요.</p>}
      <div className="card">
        <div className="row between">
          <span>
            {idx + 1} / {run.length}
          </span>
          <span>
            점수 {score(correct, run.length)}점 ({correct}개 정답)
          </span>
        </div>
        <div className="mean" style={{ fontSize: "1.05em", margin: "10px 0" }}>
          {item.prompt}
        </div>
        <HangulBox key={`${idx}-${len}`} length={len} disabled={checked} resetKey={resetKey} label="사자성어 한글 입력" onChange={(v) => (value.current = v)} onEnter={() => handleRef.current()} />
        <div style={{ minHeight: 28 }} aria-live="polite">
          {checked &&
            (lastOk ? (
              <span className="good">
                정답! {item.idiom.hangul} ({item.idiom.hanja})
              </span>
            ) : (
              <span>
                <span className="err">오답</span> 정답: <b>{item.idiom.hangul}</b> ({item.idiom.hanja})
              </span>
            ))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={handle}>
            {checked ? (idx < run.length - 1 ? "다음 ▶" : "결과 보기") : "확인"}
          </button>
          {/* 채점 뒤에는 자리만 남긴다. 버튼이 밀려 "다시하기"를 잘못 누르지 않게 */}
          <button type="button" className="btn gray" style={{ visibility: checked ? "hidden" : "visible" }} onClick={skip}>
            모르겠어요
          </button>
          <button type="button" className="btn warn" onClick={() => (!solving || confirm("지금까지 푼 것을 지우고 처음부터 할까요?")) && start(items)}>
            ↻ 다시하기
          </button>
          <button type="button" className="btn gray" style={{ marginLeft: "auto" }} disabled={checked} onClick={() => setResetKey((k) => k + 1)}>
            ⌫ 다시쓰기
          </button>
        </div>
      </div>
    </>
  );
}

export function TypeQuiz({ idioms, onNextSet }: { idioms: Idiom[]; onNextSet?: () => void }) {
  const items = useMemo<WItem[]>(
    () =>
      idioms.map((i) => ({
        id: i.id,
        idiom: i,
        answer: i.hangul,
        prompt: <Meaning text={i.meaning} keys={i.key_phrases} />,
      })),
    [idioms],
  );
  return <WriteQuiz key={idioms.map((i) => i.id).join(",")} items={items} onNextSet={onNextSet} mode="type" />;
}

export function ClozeQuiz({ idioms, onNextSet }: { idioms: Idiom[]; onNextSet?: () => void }) {
  const items = useMemo<WItem[]>(
    () =>
      idioms
        .filter((i) => i.cloze_sentence && i.cloze_sentence.includes("____"))
        .map((i) => {
          const [before, ...rest] = i.cloze_sentence!.split("____");
          return {
            id: i.id,
            idiom: i,
            answer: i.hangul,
            prompt: (
              <>
                <div style={{ lineHeight: 2 }}>
                  {before}
                  <u style={{ textDecorationThickness: 2 }}>&emsp;&emsp;&emsp;&emsp;</u>
                  {rest.join("____")}
                </div>
              </>
            ),
          };
        }),
    [idioms],
  );
  if (items.length === 0) return <p className="muted">이 세트에는 빈칸 문제가 없습니다.</p>;
  return <WriteQuiz key={items.map((i) => i.id).join(",")} items={items} onNextSet={onNextSet} mode="cloze" />;
}

// ───────────── 뜻 고르기 ─────────────
export function MeaningQuiz({ idioms, all, onNextSet }: { idioms: Idiom[]; all: Idiom[]; onNextSet?: () => void }) {
  const build = (list: Idiom[]) => shuffle(list).map((q) => ({ q, opts: meaningOptions(q, all) }));
  const [run, setRun] = useState(() => build(idioms));
  const [idx, setIdx] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState<Idiom[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const start = (list: Idiom[]) => {
    if (timer.current) clearTimeout(timer.current);
    setRun(build(list));
    setIdx(0);
    setPick(null);
    setCorrect(0);
    setWrong([]);
  };

  useProgress(idx < run.length && (idx > 0 || pick !== null));

  if (idx >= run.length) {
    return (
      <ResultView
        correct={correct}
        total={run.length}
        wrongs={wrong.map((i) => ({ key: i.id, title: idiomTitle(i) }))}
        onRetry={() => start(idioms)}
        onRetryWrong={() => start(wrong)}
        onNextSet={onNextSet}
        mode="meaning"
        items={run.map(({ q }) => ({ hangul: q.hangul, correct: !wrong.some((w) => w.id === q.id) }))}
      />
    );
  }

  const { q, opts } = run[idx];
  const advance = () => {
    setIdx((i) => i + 1);
    setPick(null);
  };
  const choose = (id: number) => {
    if (pick !== null) return;
    setPick(id);
    if (id === q.id) {
      ding();
      setCorrect((c) => c + 1);
      timer.current = setTimeout(advance, 1200);
    } else {
      // 오답은 정답을 읽을 시간이 필요하므로 버튼을 눌러야 넘어간다
      buzz();
      setWrong((w) => [...w, q]);
    }
  };

  return (
    <>
      <p className="muted">다음 사자성어의 뜻은?</p>
      <div className="card">
        <div className="row between">
          <span>
            {idx + 1} / {run.length}
          </span>
          <span>점수 {score(correct, run.length)}점</span>
        </div>
        <div className="score" style={{ margin: "8px 0 14px" }}>
          <div className="pt">{q.hangul}</div>
          <div style={{ fontSize: "1.3em", letterSpacing: 3, color: "#555" }}>{q.hanja}</div>
        </div>
        {opts.map((o, k) => (
          <button
            key={o.id}
            type="button"
            className={`opt${pick !== null ? (o.id === q.id ? " right" : o.id === pick ? " wrong" : "") : ""}`}
            disabled={pick !== null}
            onClick={() => choose(o.id)}
          >
            {"①②③④⑤"[k]} {o.meaning}
          </button>
        ))}
        <div style={{ minHeight: 24 }} aria-live="polite">
          {pick !== null && (pick === q.id ? <span className="good">정답!</span> : <span className="err">오답 · 초록색이 정답이에요</span>)}
        </div>
        {pick !== null && pick !== q.id && (
          <button type="button" className="btn" autoFocus onClick={advance}>
            {idx < run.length - 1 ? "다음 ▶" : "결과 보기"}
          </button>
        )}
      </div>
    </>
  );
}

// ───────────── 이어보기 (시험지 고정) ─────────────
export function MatchMode({ exam }: { exam: MatchExam }) {
  const n = exam.pairs.length;
  const rightOrder = useMemo(() => {
    const o = exam.right_order;
    return o && o.length === n ? o : exam.pairs.map((_, i) => i);
  }, [exam, n]);

  const [sel, setSel] = useState<number | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [bad, setBad] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<{ l: number; r: number } | null>(null);
  const [finished, setFinished] = useState(false);
  const [msg, setMsg] = useState<"ok" | "no" | null>(null);

  const restart = () => {
    setSel(null);
    setDone(new Set());
    setBad(new Set());
    setFlash(null);
    setFinished(false);
    setMsg(null);
  };

  useEffect(() => {
    if (done.size === n && n > 0) {
      const t = setTimeout(() => setFinished(true), 700);
      return () => clearTimeout(t);
    }
  }, [done, n]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 500);
    return () => clearTimeout(t);
  }, [flash]);

  useProgress(!finished && (done.size > 0 || bad.size > 0));

  if (finished) {
    const correct = n - bad.size;
    return (
      <ResultView
        correct={correct}
        total={n}
        wrongs={[...bad].map((i) => ({
          key: i,
          title: (
            <>
              <b>{exam.pairs[i].hangul}</b> ({exam.pairs[i].hanja})
            </>
          ),
        }))}
        onRetry={restart}
        mode="match"
        label={exam.title}
        items={exam.pairs.map((p, i) => ({ hangul: p.hangul, correct: !bad.has(i) }))}
      />
    );
  }

  const pickRight = (r: number) => {
    if (sel === null || done.has(r)) return;
    if (r === sel) {
      ding();
      setDone((d) => new Set(d).add(r));
      setMsg("ok");
    } else {
      buzz();
      setBad((b) => new Set(b).add(sel));
      setFlash({ l: sel, r });
      setMsg("no");
    }
    setSel(null);
  };

  return (
    <>
      <p className="muted">왼쪽 한자를 누른 뒤, 오른쪽에서 알맞은 한글을 누르세요.</p>
      <div className="card">
        <div className="row between">
          <span>{exam.title} · 이어보기</span>
          <span>
            맞춘 짝 {done.size} / {n}
          </span>
        </div>
        <div className="match">
          <div>
            {exam.pairs.map((p, i) => (
              <button
                key={i}
                type="button"
                className={`opt${done.has(i) ? " right" : flash?.l === i ? " wrong" : sel === i ? " sel" : ""}`}
                disabled={done.has(i)}
                onClick={() => {
                  setSel(i);
                  setMsg(null);
                }}
              >
                {p.hanja}
              </button>
            ))}
          </div>
          <div>
            {rightOrder.map((i) => (
              <button
                key={i}
                type="button"
                className={`opt${done.has(i) ? " right" : flash?.r === i ? " wrong" : ""}`}
                disabled={done.has(i)}
                onClick={() => pickRight(i)}
              >
                {exam.pairs[i].hangul}
              </button>
            ))}
          </div>
        </div>
        <div style={{ minHeight: 28, marginTop: 8 }} aria-live="polite">
          {msg === "ok" && <span className="good">정답!</span>}
          {msg === "no" && <span className="err">틀렸어요. 다시 골라 보세요.</span>}
        </div>
      </div>
    </>
  );
}
