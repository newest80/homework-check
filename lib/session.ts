import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, SESSION_DAYS, signSession, verifySession } from "./auth";
import { db, must } from "./db";
import type { Role } from "./schedule";

export type Session = { role: Role };

export async function getSessionVersion(): Promise<number> {
  const row = must(await db().from("settings").select("session_version").eq("id", 1).maybeSingle());
  return (row as { session_version: number } | null)?.session_version ?? 1;
}

/** 서명·만료·세션 버전을 확인한다. 아이 PIN을 바꾸면 버전이 올라가 이전 쿠키는 모두 무효가 된다. */
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const payload = verifySession(jar.get(COOKIE_NAME)?.value);
  if (!payload) return null;
  if (payload.v !== (await getSessionVersion())) return null;
  return { role: payload.role };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireTeacher(): Promise<Session> {
  const s = await requireSession();
  if (s.role !== "teacher") redirect("/");
  return s;
}

export async function setSessionCookie(role: Role, version: number): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, signSession(role, version), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}
