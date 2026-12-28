import { clearSessionCookie, getSession, getSessionVersion, setSessionCookie } from "@/lib/session";

/** 관리자가 쓰는 동안 로그인을 연장한다. 서버 액션으로 하면 화면이 다시 그려져서 따로 둔다. */
export async function POST() {
  if ((await getSession()).role !== "teacher") return new Response(null, { status: 401 });
  await setSessionCookie("teacher", await getSessionVersion());
  return new Response(null, { status: 204 });
}

export async function DELETE() {
  await clearSessionCookie();
  return new Response(null, { status: 204 });
}
