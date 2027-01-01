/** 画面の説明に使う。期限を決めるのは DB の issue_invite_code で、そこと同じ値にする */
export const INVITE_DEFAULT_DAYS = 7;

const STORED_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{10}$/;

export function tokyoYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
  }).format(now);
}

/** 期限当日まで有効。DB の join_community と同じく、日本時間の日付で判定する */
export function isInviteActive(
  expiresAt: string,
  tokyoToday: string = tokyoYmd(),
): boolean {
  return tokyoToday <= tokyoYmd(new Date(expiresAt));
}

export function normalizeInviteCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replaceAll("I", "1")
    .replaceAll("L", "1")
    .replaceAll("O", "0");
}

export function isInviteCodeFormat(code: string): boolean {
  return STORED_CODE_PATTERN.test(normalizeInviteCode(code));
}
