/** 관리자가 이만큼 아무것도 하지 않으면 로그아웃한다 */
export const IDLE_MS = 10 * 60_000;
/** 쓰는 동안 로그인을 연장하는 간격 */
export const RENEW_MS = 60_000;
/** 쿠키 유지 시간. 마지막 연장 뒤에 쓴 시간만큼 여유를 둬서 10분이 되기 전에 끊기지 않게 한다 */
export const SESSION_MS = IDLE_MS + RENEW_MS;
