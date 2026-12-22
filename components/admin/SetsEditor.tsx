"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveStudySetVisibility } from "@/app/admin/actions";
import type { StudySetRow } from "@/lib/queries";
import { safe } from "@/lib/safe";
import { useToast } from "../useToast";

export default function SetsEditor({ sets }: { sets: StudySetRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // 저장 전에 바꾼 체크만 담는다. 저장 버튼을 눌러야 서버에 반영된다.
  const [edits, setEdits] = useState<Record<number, boolean>>({});
  const { toast, show } = useToast(4000);

  const changes = sets
    .filter((s) => s.id in edits && edits[s.id] !== s.visible)
    .map((s) => ({ id: s.id, visible: edits[s.id] }));
  const dirty = changes.length > 0;

  async function save() {
    if (busy || !dirty) return;
    setBusy(true);
    const r = await safe(saveStudySetVisibility(changes));
    if (r.ok) {
      // 새 값이 화면에 온 뒤에는 edits가 서버 값과 같아져 변경 없음이 된다
      router.refresh();
      show("저장했어요.");
    } else {
      show(r.error ?? "저장하지 못했습니다.");
    }
    setBusy(false);
  }

  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start", marginBottom: 14 }}>
        <p className="muted" style={{ flex: 1, margin: 0 }}>
          체크한 묶음만 사자성어 화면에 나타나요. 바꾼 뒤 <b>저장</b>을 눌러야 반영돼요.
        </p>
        <div style={{ textAlign: "right" }}>
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
            <button className="btn ghost sm" type="button" disabled={busy || !dirty} onClick={() => setEdits({})}>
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
      {sets.length === 0 && <p className="muted">아직 묶음이 없어요.</p>}
      {sets.map((s) => (
        <label className="card row" key={s.id}>
          <input
            type="checkbox"
            checked={edits[s.id] ?? s.visible}
            disabled={busy}
            onChange={(e) => setEdits({ ...edits, [s.id]: e.target.checked })}
          />
          <span style={{ flex: 1 }}>{s.title}</span>
          <span className="muted">{s.count}개</span>
        </label>
      ))}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
