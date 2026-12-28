import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SESSION_MS } from "./idle";
import type { Role } from "./schedule";

export const COOKIE_NAME = "hw_session";

export const REQUIRED_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "TEACHER_PIN", "SESSION_SECRET"] as const;

export function missingEnv(): string[] {
  return REQUIRED_ENV.filter((k) => !process.env[k]);
}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET 환경변수가 없습니다.");
  return s;
}

export type SessionPayload = { role: Role; v: number; exp: number };

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString("base64url");
}

function signature(body: string, key: string): string {
  return createHmac("sha256", key).update(body).digest("base64url");
}

export function signSession(role: Role, version: number, now: number = Date.now(), key: string = secret()): string {
  const payload: SessionPayload = { role, v: version, exp: now + SESSION_MS };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${signature(body, key)}`;
}

export function verifySession(token: string | undefined, now: number = Date.now(), key: string = secret()): SessionPayload | null {
  if (!token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = signature(body, key);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if ((p.role !== "child" && p.role !== "teacher") || typeof p.v !== "number" || typeof p.exp !== "number") return null;
    if (p.exp < now) return null;
    // 유지 시간이 30일이던 때의 쿠키는 받지 않는다(서버끼리 시계가 조금 다른 것은 봐준다)
    if (p.exp > now + SESSION_MS + 60_000) return null;
    return p;
  } catch {
    return null;
  }
}

/** 소금을 넣은 scrypt 해시. 형식: scrypt$<salt hex>$<hash hex> */
export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPinHash(pin: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const [kind, saltHex, hashHex] = stored.split("$");
  if (kind !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(pin, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** 선생님 PIN은 환경변수와 상수 시간으로 비교 */
export function teacherPinOk(pin: string): boolean {
  const real = process.env.TEACHER_PIN;
  if (!real) return false;
  const a = createHash("sha256").update(pin).digest();
  const b = createHash("sha256").update(real).digest();
  return timingSafeEqual(a, b);
}

export function hashIp(ip: string): string {
  return createHmac("sha256", secret()).update(`ip:${ip}`).digest("hex").slice(0, 32);
}
