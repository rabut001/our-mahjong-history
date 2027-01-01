import { getSupabaseEnv } from "@/lib/supabase/env";

// Cookie の決まりは docs/auth.md の「Cookie」

/** Google / LINE のログインの途中だけ使う Cookie の秒数 */
export const LOGIN_ATTEMPT_MAX_AGE = 10 * 60;

/** `Secure` と `__Host-` は https でしか使えない。Supabase が http の環境（手元と CI）でだけ外す */
export function cookieSettings() {
  const secure = new URL(getSupabaseEnv().url).protocol !== "http:";
  const prefix = secure ? "__Host-" : "";
  return {
    sessionName: `${prefix}omh-auth`,
    oauthFromName: `${prefix}omh-oauth-from`,
    options: { path: "/", httpOnly: true, sameSite: "lax", secure },
  } as const;
}

/** ログインの Cookie。長いと、番号の付いたいくつかに分かれる */
export function isSessionCookie(name: string) {
  const { sessionName } = cookieSettings();
  return name === sessionName || name.startsWith(`${sessionName}.`);
}

/** 前に使っていた名前。読まずに消す */
export function isOldCookie(name: string) {
  return (
    /^sb-[a-z0-9]+-auth-token(?:[.-]|$)/.test(name) || name === "omh_oauth_from"
  );
}
