import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { authLimitSignal, withAuthLimits } from "@/lib/supabase/auth-limit";
import { cookieSettings, LOGIN_ATTEMPT_MAX_AGE } from "@/lib/supabase/cookies";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { serverFetch } from "@/lib/supabase/server-fetch";

type CookieStore = {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options: CookieOptions): void;
};

/**
 * Supabase のクライアントを作るのは、ここだけ。サーバーで、要求ごとに作る。
 * startsOAuth は、Google / LINE のログインを始めるとき。戻ってきたときに使う値を Cookie に残す
 */
export function createSupabaseClient(
  store: CookieStore,
  { startsOAuth = false } = {},
) {
  const { url, anonKey } = getSupabaseEnv();
  const { sessionName, options } = cookieSettings();
  const verifierName = `${sessionName}-code-verifier`;

  return withAuthLimits(() =>
    createServerClient<Database>(url, anonKey, {
      global: { fetch: serverFetch },
      cookieOptions: { name: sessionName, ...options },
      cookies: {
        encode: "tokens-only",
        getAll: () => store.getAll(),
        setAll(cookiesToSet) {
          // 打ち切った後に届いた返事では、書かない。ログアウトで消した後に、戻ることがある
          if (authLimitSignal()?.aborted) {
            return;
          }
          for (const { name, value, options } of cookiesToSet) {
            if (!value || !name.endsWith("-code-verifier")) {
              store.set(name, value, options);
            } else if (startsOAuth && name === verifierName) {
              // 部品は、メールのコードを送るときも、使わない控えと一緒に書こうとする
              store.set(name, value, {
                ...options,
                maxAge: LOGIN_ATTEMPT_MAX_AGE,
              });
            }
          }
        },
      },
    }),
  );
}
