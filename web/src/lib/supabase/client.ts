import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { authLimitSignal, withAuthLimits } from "@/lib/supabase/auth-limit";
import { cookieSettings, LOGIN_ATTEMPT_MAX_AGE } from "@/lib/supabase/cookies";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { isBusyRefresh, serverFetch } from "@/lib/supabase/server-fetch";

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

  // 直前の返事が、混雑でログインの更新を断るものか
  let busy = false;

  return withAuthLimits(() =>
    createServerClient<Database>(url, anonKey, {
      global: {
        async fetch(input, init) {
          const response = await serverFetch(input, init);
          busy = isBusyRefresh(input, init, response);
          return response;
        },
      },
      cookieOptions: { name: sessionName, ...options },
      cookies: {
        encode: "tokens-only",
        getAll: () => store.getAll(),
        setAll(cookiesToSet) {
          // 打ち切った後に届いた返事では、書かない。ログアウトで消した後に、戻ることがある
          if (authLimitSignal()?.aborted) {
            return;
          }
          // 部品は、混雑でもログインが終わったとみて消す。残せば、後で更新できる（docs/auth.md の「ログインの確認」）
          if (busy && cookiesToSet.every(({ value }) => !value)) {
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
