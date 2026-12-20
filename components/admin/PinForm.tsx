"use client";

import { useState } from "react";
import { setChildPin } from "@/app/admin/actions";

export default function PinForm({ hasPin }: { hasPin: boolean }) {
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (hasPin && !confirm("PIN을 바꾸면 아이가 이미 로그인한 기기도 모두 로그아웃돼요. 바꿀까요?")) return;
    setBusy(true);
    const r = await setChildPin(pin);
    setMsg(r.ok ? { ok: true, text: "아이 PIN을 저장했어요. 이전에 로그인한 기기는 로그아웃돼요." } : { ok: false, text: r.error ?? "저장하지 못했습니다." });
    if (r.ok) setPin("");
    setBusy(false);
  }

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 420 }}>
      <p>{hasPin ? "아이 PIN이 설정되어 있어요. 새 PIN으로 바꿀 수 있어요." : "아이 PIN이 아직 없어요. 정하면 아이가 이 PIN으로 들어올 수 있어요."}</p>
      <label htmlFor="child-pin" className="muted">
        새 아이 PIN (6자리 이상 권장)
      </label>
      <div className="row">
        <input id="child-pin" type="text" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} maxLength={32} />
        <button className="btn" type="submit" disabled={busy || pin.trim().length < 4}>
          저장
        </button>
      </div>
      {msg && (
        <p className={msg.ok ? "good" : "err"} role="status">
          {msg.text}
        </p>
      )}
      <p className="muted">선생님 PIN은 보안을 위해 사이트에서 바꿀 수 없어요. Vercel 환경변수 TEACHER_PIN에서 바꿔요.</p>
    </form>
  );
}
