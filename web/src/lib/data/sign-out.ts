import { cookies } from "next/headers";
import type { AppClient } from "@/lib/data/auth";
import { cookieSettings, isSessionCookie } from "@/lib/supabase/cookies";

// 操作ごとの範囲は docs/auth.md の「ログアウト」。Auth の失敗は、server-fetch.ts がログに残す

/** ログアウトし、この端末の Cookie を消す。Auth への要求が失敗しても消す */
export async function signOut(supabase: AppClient, scope: "local" | "global") {
  try {
    await supabase.auth.signOut({ scope });
  } finally {
    const cookieStore = await cookies();
    const { options } = cookieSettings();
    for (const { name } of cookieStore.getAll()) {
      if (isSessionCookie(name)) {
        cookieStore.delete({ name, ...options });
      }
    }
  }
}
