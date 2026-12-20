"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Idiom, MatchExam, StudySet } from "@/lib/queries";
import { CardMode, ClozeQuiz, ListMode, MatchMode, MeaningQuiz, TypeQuiz } from "./modes";

const TABS = ["목록", "카드", "타자 퀴즈", "빈칸 쓰기", "이어보기", "뜻 고르기"] as const;
const FZ_KEY = "hw-fz";

export default function StudyApp({ sets, idioms, exams }: { sets: StudySet[]; idioms: Idiom[]; exams: MatchExam[] }) {
  const [setId, setSetId] = useState<number | null>(sets[0]?.id ?? null);
  const [tab, setTab] = useState(0);
  const [examId, setExamId] = useState<number | null>(exams[0]?.id ?? null);
  const [fz, setFz] = useState(100);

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

  const setIdioms = useMemo(() => idioms.filter((i) => i.set_id === setId).sort((a, b) => a.seq - b.seq), [idioms, setId]);
  const hasCloze = setIdioms.some((i) => i.cloze_sentence?.includes("____"));
  const exam = exams.find((e) => e.id === examId) ?? null;
  const disabled = (t: number) => (t === 3 && !hasCloze) || (t === 4 && exams.length === 0);

  const idx = sets.findIndex((s) => s.id === setId);
  const nextSet = idx >= 0 && idx < sets.length - 1 ? () => setSetId(sets[idx + 1].id) : undefined;

  if (sets.length === 0) {
    return (
      <>
        <p>
          <Link href="/">← 오늘 과제</Link>
        </p>
        <div className="card">아직 사자성어 세트가 없어요. 선생님이 Supabase에 올리면 여기에 나타나요.</div>
      </>
    );
  }

  return (
    <>
      <div className="row between">
        <Link href="/">← 오늘 과제</Link>
        <div className="row" role="group" aria-label="글자 크기">
          <button type="button" className="btn gray sm" onClick={() => changeFz(-1)} aria-label="글자 작게">
            가−
          </button>
          <span aria-live="polite">{fz}%</span>
          <button type="button" className="btn gray sm" onClick={() => changeFz(1)} aria-label="글자 크게">
            가+
          </button>
          <button type="button" className="btn gray sm" onClick={() => changeFz(0)} aria-label="글자 크기 기본">
            기본
          </button>
        </div>
      </div>

      <h1>📖 사자성어 공부</h1>
      <div className="row">
        <label htmlFor="set-select">세트</label>
        <select id="set-select" value={setId ?? ""} onChange={(e) => setSetId(Number(e.target.value))}>
          {sets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t, i) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === i}
            className={tab === i ? "on" : ""}
            disabled={disabled(i)}
            title={disabled(i) ? (i === 3 ? "이 세트에는 빈칸 문제가 없습니다" : "시험지가 없습니다") : undefined}
            onClick={() => setTab(i)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 0 && <ListMode key={`l${setId}`} idioms={setIdioms} />}
      {tab === 1 && <CardMode key={`c${setId}`} idioms={setIdioms} />}
      {tab === 2 && <TypeQuiz key={`t${setId}`} idioms={setIdioms} onNextSet={nextSet} />}
      {tab === 3 && (hasCloze ? <ClozeQuiz key={`f${setId}`} idioms={setIdioms} onNextSet={nextSet} /> : <p className="muted">이 세트에는 빈칸 문제가 없습니다.</p>)}
      {tab === 4 &&
        (exam ? (
          <>
            {exams.length > 1 && (
              <div className="row" style={{ marginBottom: 8 }}>
                <label htmlFor="exam-select">시험지</label>
                <select id="exam-select" value={examId ?? ""} onChange={(e) => setExamId(Number(e.target.value))}>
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
      {tab === 5 && <MeaningQuiz key={`q${setId}`} idioms={setIdioms} all={idioms} onNextSet={nextSet} />}
    </>
  );
}
