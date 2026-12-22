export const OFFLINE_MESSAGE = "연결이 끊겨 저장하지 못했어요. 인터넷을 확인하고 다시 해 보세요.";

type Result = { ok: boolean; error?: string; offline?: boolean };

/** 서버 액션 요청 자체가 실패(연결 끊김 등)해도 던지지 않고 실패 결과로 바꾼다 */
export async function safe(request: Promise<Result>): Promise<Result> {
  try {
    return await request;
  } catch {
    return { ok: false, offline: true, error: OFFLINE_MESSAGE };
  }
}
