"use client";

import { useEffect } from "react";
import { kstToday } from "@/lib/dates";
import { activeMs, type StudyMode } from "@/lib/studyTime";

const EVENTS = ["pointerdown", "pointermove", "keydown", "input", "wheel", "touchmove", "scroll"] as const;
const OPTIONS = { capture: true, passive: true };
const SEND_MS = 30_000;
/** 탭을 훑고 지나간 것은 공부로 보지 않는다 */
const MIN_SECONDS = 5;

/** 화면이 보이고 쓰고 있는 동안의 시간을 재서 보낸다. 보이는 것은 없다. */
export default function StudyTimer({ mode }: { mode: StudyMode }) {
  useEffect(() => {
    const fresh = () => ({ key: crypto.randomUUID(), date: kstToday(), ms: 0, sent: 0 });
    let part = fresh();
    let prev = Date.now();
    let lastInput = prev;
    let lastSend = prev;
    let visible = !document.hidden;

    const send = () => {
      lastSend = Date.now();
      const cur = part;
      const seconds = Math.floor(cur.ms / 1000);
      if (seconds < MIN_SECONDS || seconds === cur.sent) return;
      const before = cur.sent;
      cur.sent = seconds;
      const undo = () => {
        // 누적 시간을 보내므로 실패해도 다음에 보낼 때 함께 저장된다
        if (cur.sent === seconds) cur.sent = before;
      };
      fetch("/api/study-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: cur.key, mode, seconds }),
        keepalive: true,
      }).then((r) => {
        if (!r.ok) undo();
      }, undo);
    };
    const measure = () => {
      const now = Date.now();
      if (visible) part.ms += activeMs(prev, now, lastInput);
      prev = now;
    };
    const tick = () => {
      measure();
      if (part.date !== kstToday()) {
        send();
        part = fresh();
      } else if (Date.now() - lastSend >= SEND_MS) send();
    };
    const onUse = () => {
      measure();
      lastInput = Date.now();
    };
    const onVisible = () => {
      measure();
      visible = !document.hidden;
      if (visible) lastInput = Date.now();
      else send();
    };

    const timer = setInterval(tick, 1_000);
    EVENTS.forEach((n) => window.addEventListener(n, onUse, OPTIONS));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", send);
    return () => {
      clearInterval(timer);
      EVENTS.forEach((n) => window.removeEventListener(n, onUse, OPTIONS));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", send);
      measure();
      send();
    };
  }, [mode]);
  return null;
}
