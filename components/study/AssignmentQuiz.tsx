"use client";

import { useEffect, useState } from "react";
import type { Idiom } from "@/lib/queries";
import type { AssignMode } from "@/lib/recommend";
import StudyTimer from "./StudyTimer";
import { AssignmentContext, ClozeQuiz, MeaningQuiz, QuizLabelContext, TypeQuiz } from "./modes";

export default function AssignmentQuiz({ id, mode, idioms, choices }: { id: number; mode: AssignMode; idioms: Idiom[]; choices: Idiom[] }) {
  // 문제 순서를 무작위로 섞으므로 서버에서 미리 그리면 브라우저와 순서가 어긋난다
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <AssignmentContext.Provider value={id}>
      <QuizLabelContext.Provider value="추천 과제">
        <StudyTimer mode={mode} />
        {mode === "type" && <TypeQuiz idioms={idioms} />}
        {mode === "cloze" && <ClozeQuiz idioms={idioms} />}
        {mode === "meaning" && <MeaningQuiz idioms={idioms} all={choices} />}
      </QuizLabelContext.Provider>
    </AssignmentContext.Provider>
  );
}
