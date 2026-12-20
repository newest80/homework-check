/** 사용자에게 그대로 보여 줘도 되는 오류. 그 외 오류는 서버 로그에만 남기고 일반 문구를 돌려준다. */
export class UserError extends Error {}

export function failMessage(e: unknown): string {
  if (e instanceof UserError) return e.message;
  console.error("[server action]", e);
  return "처리하지 못했습니다. 잠시 후 다시 해 보세요.";
}
