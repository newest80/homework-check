"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setStudySetVisible } from "@/app/admin/actions";
import type { StudySetRow } from "@/lib/queries";
import { useToast } from "../useToast";

export default function SetsEditor({ sets }: { sets: StudySetRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast(4000);

  async function toggle(id: number, visible: boolean) {
    if (busy) return;
    setBusy(true);
    const r = await setStudySetVisible(id, visible);
    if (!r.ok) show(r.error ?? "처리하지 못했습니다.");
    else router.refresh();
    setBusy(false);
  }

  return (
    <>
      <p className="muted">체크한 묶음만 사자성어 화면에 나타나요. 누르면 바로 저장됩니다.</p>
      {sets.length === 0 && <p className="muted">아직 묶음이 없어요.</p>}
      {sets.map((s) => (
        <label className="card row" key={s.id}>
          <input type="checkbox" checked={s.visible} disabled={busy} onChange={(e) => toggle(s.id, e.target.checked)} />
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
