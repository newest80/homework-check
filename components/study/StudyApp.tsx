"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Idiom, MatchExam, StudySet } from "@/lib/queries";
import StudyTimer from "./StudyTimer";
import { CardMode, ClozeQuiz, ListMode, MatchMode, MeaningQuiz, ProgressContext, QuizLabelContext, TypeQuiz } from "./modes";

const TABS = ["목록", "카드", "타자 퀴즈", "빈칸 쓰기", "이어보기", "뜻 고르기"] as const;
/** TABS와 같은 순서 */
const TAB_MODES = ["list", "card", "type", "cloze", "match", "meaning"] as const;
const FZ_KEY = "hw-fz";
/** 한 묶음(보통 20개)을 5개씩 나눈 것이 한 세트 */
const PART_SIZE = 5;

export default function StudyApp({ sets, idioms, exams }: { sets: StudySet[]; idioms: Idiom[]; exams: MatchExam[] }) {
  const [setId, setSetId] = useState<number | null>(sets[0]?.id ?? null);
  // null이면 묶음 전체, 숫자면 그 번째(0부터) 5개짜리 세트
  const [part, setPart] = useState<number | null>(0);
  const [tab, setTab] = useState(0);
  const [examId, setExamId] = useState<number | null>(exams[0]?.id ?? null);
  const [fz, setFz] = useState(100);
  const inProgress = useRef(false);
  /** 푸는 중에 탭·세트를 바꾸면 진행이 사라지므로 먼저 묻는다 */
  const leave = (go: () => void) => {
    if (inProgress.current && !confirm("푸는 중인 문제가 있어요. 그만두고 옮길까요?")) return;
    inProgress.current = false;
    go();
  };

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(FZ_KEY));
      if (v >= 80 && v <= 180) setFz(v);
    } catch {
      // ignore
    }
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--fz", String(fz / 100));
    return () => {
      document.documentElement.style.removeProperty("--fz");
    };
  }, [fz]);
  const changeFz = (d: number) => {
    const next = d === 0 ? 100 : Math.max(80, Math.min(180, fz + d * 10));
    setFz(next);
    try {
      localStorage.setItem(FZ_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const bundle = useMemo(() => idioms.filter((i) => i.set_id === setId).sort((a, b) => a.seq - b.seq), [idioms, setId]);
  const partCount = Math.ceil(bundle.length / PART_SIZE);
  const setIdioms = useMemo(
    () => (part === null ? bundle : bundle.slice(part * PART_SIZE, part * PART_SIZE + PART_SIZE)),
    [bundle, part],
  );
  const partRange = (p: number) => {
    const chunk = bundle.slice(p * PART_SIZE, p * PART_SIZE + PART_SIZE);
    return `${chunk[0].seq}~${chunk[chunk.length - 1].seq}`;
  };
  const partLabel = (p: number) => {
    const chunk = bundle.slice(p * PART_SIZE, p * PART_SIZE + PART_SIZE);
    return `${p + 1}세트 (${chunk[0].seq}~${chunk[chunk.length - 1].seq}번)`;
  };
  const hasCloze = setIdioms.some((i) => i.cloze_sentence?.includes("____"));
  const exam = exams.find((e) => e.id === examId) ?? null;
  const disabled = (t: number) => (t === 3 && !hasCloze) || (t === 4 && exams.length === 0);

  const idx = sets.findIndex((s) => s.id === setId);
  // "다음 세트": 같은 묶음의 다음 5개, 마지막이면 다음 묶음의 첫 세트
  const nextSet =
    part !== null && part < partCount - 1
      ? () => setPart(part + 1)
      : idx >= 0 && idx < sets.length - 1
        ? () => {
            setSetId(sets[idx + 1].id);
            setPart(0);
          }
        : undefined;
  const pk = `${setId}-${part ?? "all"}`;
  const bundleTitle = sets.find((s) => s.id === setId)?.title ?? "";
  const quizLabel = part === null ? `${bundleTitle} 전체` : `${bundleTitle} ${part + 1}세트`;

  if (sets.length === 0) {
    return (
      <>
        <p>
          <Link href="/">← 오늘 과제</Link>
        </p>
        <div className="card">아직 열린 사자성어 묶음이 없어요. 선생님이 열면 여기에 나타나요.</div>
      </>
    );
  }

  return (
    <>
      <div className="row between study-top">
        <Link className="back" href="/">← 오늘 과제</Link>
        <details className="fz">
          <summary className="btn ghost sm">글자 크기</summary>
        <div className="row" role="group" aria-label="글자 크기">
          <button type="button" className="btn ghost sm" onClick={() => changeFz(-1)} aria-label="글자 작게">
            가−
          </button>
          <span aria-live="polite">{fz}%</span>
          <button type="button" className="btn ghost sm" onClick={() => changeFz(1)} aria-label="글자 크게">
            가+
          </button>
          <button type="button" className="btn ghost sm" onClick={() => changeFz(0)} aria-label="글자 크기 기본">
            기본
          </button>
        </div>
        </details>
      </div>

      <h1>📖 사자성어 공부</h1>
      <div className={`row${tab === 4 ? " hidden" : ""}`}>
        <label htmlFor="set-select">묶음</label>
        <select
          id="set-select"
          value={setId ?? ""}
          onChange={(e) => {
            const id = Number(e.target.value);
            leave(() => {
              setSetId(id);
              setPart(0);
            });
          }}
        >
          {sets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </div>

      {partCount > 1 && tab !== 4 && (
        <div className="row" role="group" aria-label="세트 나누기" style={{ marginTop: 8 }}>
          {Array.from({ length: partCount }, (_, p) => (
            <button key={p} type="button" className={`btn sm${part === p ? "" : " ghost"}`} aria-pressed={part === p} aria-label={partLabel(p)} onClick={() => part !== p && leave(() => setPart(p))}>
              {partRange(p)}
            </button>
          ))}
          <button type="button" className={`btn sm${part === null ? "" : " ghost"}`} aria-pressed={part === null} aria-label={`전체 ${bundle.length}개`} onClick={() => part !== null && leave(() => setPart(null))}>
            전체
          </button>
        </div>
      )}

      <div className="tabs" role="group" aria-label="공부 방식">
        {TABS.map((t, i) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === i}
            className={tab === i ? "on" : ""}
            disabled={disabled(i)}
            title={disabled(i) ? (i === 3 ? "이 세트에는 빈칸 문제가 없습니다" : "시험지가 없습니다") : undefined}
            onClick={() => tab !== i && leave(() => setTab(i))}
          >
            {t}
          </button>
        ))}
      </div>

      <StudyTimer mode={TAB_MODES[tab]} />
      <ProgressContext.Provider value={inProgress}>
      <QuizLabelContext.Provider value={quizLabel}>
      {tab === 0 && <ListMode key={`l${pk}`} idioms={setIdioms} />}
      {tab === 1 && <CardMode key={`c${pk}`} idioms={setIdioms} />}
      {tab === 2 && <TypeQuiz key={`t${pk}`} idioms={setIdioms} onNextSet={nextSet} />}
      {tab === 3 && (hasCloze ? <ClozeQuiz key={`f${pk}`} idioms={setIdioms} onNextSet={nextSet} /> : <p className="muted">이 세트에는 빈칸 문제가 없습니다.</p>)}
      {tab === 4 &&
        (exam ? (
          <>
            {exams.length > 1 && (
              <div className="row" style={{ marginBottom: 8 }}>
                <label htmlFor="exam-select">시험지</label>
                <select id="exam-select" value={examId ?? ""} onChange={(e) => { const id = Number(e.target.value); leave(() => setExamId(id)); }}>
                  {exams.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <MatchMode key={`m${exam.id}`} exam={exam} />
          </>
        ) : (
          <p className="muted">시험지가 없습니다.</p>
        ))}
      {tab === 5 && <MeaningQuiz key={`q${pk}`} idioms={setIdioms} all={idioms} onNextSet={nextSet} />}
      </QuizLabelContext.Provider>
      </ProgressContext.Provider>
    </>
  );
}
