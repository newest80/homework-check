import Link from "next/link";
import { formatDate } from "@/lib/dates";
import type { Assignment } from "@/lib/queries";
import { ASSIGN_MODE_NAME, PASS_COUNT } from "@/lib/recommend";

/** 직접 체크하지 않고, 눌러서 풀어 통과하면 체크된다 */
export default function AssignmentRow({ a, showDate, inList = false }: { a: Assignment; showDate: boolean; /** 추천 과제 화면 안이라 "사자성어 추천"을 뺀다 */ inList?: boolean }) {
  return (
    <Link href={`/study/assign/${a.id}`} className={`task${a.done_at ? " done" : ""}`}>
      <span className="box" aria-hidden="true">
        {a.done_at ? "✓" : ""}
      </span>
      <span className="title">
        {!inList && "사자성어 추천 · "}
        {ASSIGN_MODE_NAME[a.mode]} {a.hanguls.length}문제
        {showDate && (
          <span className="muted" style={{ display: "block" }}>
            {formatDate(a.date)}
          </span>
        )}
      </span>
      <span className="tag" style={{ whiteSpace: "nowrap" }}>
        {a.done_at ? "통과" : `100점 ${a.perfect_count}/${PASS_COUNT}회 →`}
      </span>
    </Link>
  );
}
