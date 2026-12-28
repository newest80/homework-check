"use client";

import { useEffect } from "react";
import { IDLE_MS, RENEW_MS } from "@/lib/idle";

const KEY = "hw-admin-active";
const EVENTS = ["pointerdown", "click", "keydown", "input", "wheel", "touchmove"] as const;
/** 스크롤이 느려지지 않게 passive로 듣는다(막을 필요도 없다) */
const options = (n: string) => ({ capture: true, passive: n === "wheel" || n === "touchmove" });

/** 10분 동안 쓰지 않으면 관리자에서 로그아웃한다. 여러 탭을 열었으면 한 탭만 써도 유지된다. */
export default function IdleLogout() {
  useEffect(() => {
    let last = Date.now();
    let renewed = 0;
    let ended = false;

    const share = () => {
      try {
        localStorage.setItem(KEY, String(last));
      } catch {
        // ignore
      }
    };
    const lastActive = () => {
      try {
        return Math.max(last, Number(localStorage.getItem(KEY)) || 0);
      } catch {
        return last;
      }
    };
    const renew = async () => {
      renewed = Date.now();
      try {
        const r = await fetch("/api/session", { method: "POST" });
        // 다른 탭에서 로그아웃했거나 이미 만료됨
        if (r.status === 401) location.reload();
      } catch {
        renewed = 0; // 연결이 끊긴 것이면 다음에 쓸 때 다시 시도한다
      }
    };
    const end = async () => {
      if (ended) return;
      ended = true;
      try {
        await fetch("/api/session", { method: "DELETE" });
      } catch {
        // 연결이 끊겨도 쿠키는 스스로 만료된다
      }
      location.reload();
    };
    const check = () => {
      if (Date.now() - lastActive() >= IDLE_MS) void end();
    };
    const onUse = (e: Event) => {
      check();
      if (ended) {
        // 기기가 잠들었다 깨어난 직후의 누름이 관리자로 처리되지 않게 막는다
        if (e.cancelable) e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      last = Date.now();
      share();
      if (last - renewed >= RENEW_MS) void renew();
    };

    share();
    void renew();
    const timer = setInterval(check, 5_000);
    EVENTS.forEach((n) => window.addEventListener(n, onUse, options(n)));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      clearInterval(timer);
      EVENTS.forEach((n) => window.removeEventListener(n, onUse, options(n)));
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  return null;
}
