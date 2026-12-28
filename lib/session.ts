import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, signSession, verifySession } from "./auth";
import { db, must } from "./db";
import { SESSION_MS } from "./idle";
import type { Role } from "./schedule";

export type Session = { role: Role };

export async function getSessionVersion(): Promise<number> {
  const row = must(await db().from("settings").select("session_version").eq("id", 1).maybeSingle());
  return (row as { session_version: number } | null)?.session_version ?? 1;
}

/**
 * 학생은 PIN 없이 쓰므로 기본 역할은 child다.
 * 서명·만료·세션 버전이 맞는 선생님 쿠키가 있을 때만 teacher가 된다.
 */
export async function getSession(): Promise<Session> {
  const jar = await cookies();
  const payload = verifySession(jar.get(COOKIE_NAME)?.value);
  if (!payload || payload.role !== "teacher") return { role: "child" };
  if (payload.v !== (await getSessionVersion())) return { role: "child" };
  return { role: "teacher" };
}

export async function requireSession(): Promise<Session> {
  return getSession();
}

/** 선생님이 아니면 PIN 입력 화면으로 보낸다. */
export async function requireTeacher(): Promise<Session> {
  const s = await getSession();
  if (s.role !== "teacher") redirect("/login");
  return s;
}

export async function setSessionCookie(role: Role, version: number): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, signSession(role, version), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}
