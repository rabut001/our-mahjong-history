import { cookies } from "next/headers";
import type { AppClient } from "@/lib/data/auth";
import { cookieSettings, isSessionCookie } from "@/lib/supabase/cookies";

// 操作ごとの範囲は docs/auth.md の「ログアウト」。Auth の失敗は、server-fetch.ts がログに残す

/** ログアウトし、この端末の Cookie を消す。Auth への要求が失敗しても消す */
export async function signOut(supabase: AppClient, scope: "local" | "global") {
  try {
    await supabase.auth.signOut({ scope });
  } finally {
    await clearSessionCookies();
  }
}

async function clearSessionCookies() {
  const cookieStore = await cookies();
  const { options } = cookieSettings();
  for (const { name } of cookieStore.getAll()) {
    if (isSessionCookie(name)) {
      cookieStore.delete({ name, ...options });
    }
  }
}

/**
 * この端末も含めて、すべてログアウトする。できたかを返す。
 * できなければ、やり直せるように、この端末の Cookie は残す
 */
export async function signOutAllDevices(supabase: AppClient) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    return false;
  }
  // auth.signOut は、Auth が 401、403、404 で断っても、できたものとして返す
  const { error } = await supabase.auth.admin.signOut(
    data.session.access_token,
    "global",
  );
  if (error) {
    return false;
  }
  await clearSessionCookies();
  return true;
}

/**
 * ログインし、できたら、このブラウザの前のログインだけを終わらせる。
 * 終わらせられなくても、新しいログインは続ける
 */
export async function replaceLogin<T extends { error: unknown }>(
  supabase: AppClient,
  logIn: () => Promise<T>,
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const result = await logIn();
  if (!result.error && data.session) {
    await supabase.auth.admin.signOut(data.session.access_token, "local");
  }
  return result;
}
