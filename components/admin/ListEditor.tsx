"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addListItem, deleteListItem, moveListItem, renameListItem } from "@/app/admin/actions";
import type { ListItem } from "@/lib/queries";
import { safe } from "@/lib/safe";
import { useToast } from "../useToast";

type R = { ok: boolean; error?: string };

export default function ListEditor({ items }: { items: ListItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const { toast, show } = useToast(4000);

  async function run(fn: () => Promise<R>) {
    if (busy) return;
    setBusy(true);
    const r = await safe(fn());
    if (!r.ok) show(r.error ?? "처리하지 못했습니다.");
    else router.refresh();
    setBusy(false);
    return r;
  }

  return (
    <>
      <p className="muted">
        여기에 만들어 둔 과제를 하루 화면(선생님 모드)에서 버튼으로 눌러 그날에 추가해요. 이미 추가한 날의 과제 이름은 추가한 때의 이름으로 남아요.
      </p>
      {items.length === 0 && <p className="muted">아직 목록이 없어요.</p>}
      {items.map((it, i) => (
        <div className="card row" key={it.id}>
          <input
            key={it.title}
            type="text"
            defaultValue={it.title}
            aria-label="추가 과제 이름"
            maxLength={60}
            style={{ flex: 1, minWidth: 160 }}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== it.title) run(() => renameListItem(it.id, v));
              else e.target.value = it.title;
            }}
          />
          <button type="button" className="btn ghost sm" disabled={busy || i === 0} aria-label="위로" onClick={() => run(() => moveListItem(it.id, -1))}>
            ↑
          </button>
          <button type="button" className="btn ghost sm" disabled={busy || i === items.length - 1} aria-label="아래로" onClick={() => run(() => moveListItem(it.id, 1))}>
            ↓
          </button>
          <button
            type="button"
            className="btn danger sm"
            disabled={busy}
            onClick={() => {
              if (confirm(`"${it.title}"을(를) 목록에서 지울까요?\n이미 추가한 날의 기록은 남아요.`)) run(() => deleteListItem(it.id));
            }}
          >
            삭제
          </button>
        </div>
      ))}
      <form
        className="row"
        style={{ marginTop: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run(() => addListItem(title));
          if (r?.ok) setTitle("");
        }}
      >
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="새 추가 과제 이름" aria-label="새 추가 과제 이름" maxLength={60} />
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
