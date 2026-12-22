"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "@/app/actions";
import { safe } from "@/lib/safe";

export default function LoginForm() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await safe(loginAction(pin));
    if (r.ok) {
      router.replace("/admin");
      router.refresh();
    } else {
      setError(r.error ?? "로그인하지 못했습니다.");
      setPin("");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="pin" className="muted">
        선생님 PIN을 입력하세요
      </label>
      <input
        id="pin"
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        autoFocus
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        maxLength={64}
      />
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <button className="btn" type="submit" disabled={busy || !pin} style={{ width: "100%" }}>
        {busy ? "확인 중…" : "들어가기"}
      </button>
    </form>
  );
}
