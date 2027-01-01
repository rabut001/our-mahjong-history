import { AsyncLocalStorage } from "node:async_hooks";
import {
  AuthRetryableFetchError,
  type SupabaseClient,
} from "@supabase/supabase-js";

// Auth の返事を待つ長さ。決まりは docs/auth.md の「ログインの確認」

const CHECK_LIMIT_MS = 10_000;
const LOGOUT_LIMIT_MS = 5_000;

const signals = new AsyncLocalStorage<AbortSignal>();

/** 今の操作を打ち切る合図。要求に付け、打ち切った後は Cookie も書かない */
export function authLimitSignal() {
  return signals.getStore();
}

/**
 * クライアントを作り、アプリが使う操作のうち、ログインの確認、更新、引き換え、ログアウトに、待つ長さを付ける。
 * 部品は、トークンの更新を 30 秒までやり直し、要求ごとの時間切れもやり直しに数えるので、操作の全体で限る
 */
export function withAuthLimits<T extends Pick<SupabaseClient, "auth">>(
  create: () => T,
): T {
  // 期限の切れたトークンの更新は、作ったときに始まり、後の操作がその結果を待つ
  const started = new AbortController();
  const client = signals.run(started.signal, create);
  const { auth } = client;

  /** run を ms までで打ち切り、過ぎたら late の返す値にする */
  async function within<R>(
    ms: number,
    run: () => Promise<R>,
    late: (error: AuthRetryableFetchError) => R,
  ): Promise<R> {
    // 部品が中で呼ぶものは、外側の長さに含める
    if (signals.getStore()) {
      return run();
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<R>((resolve) => {
      timer = setTimeout(() => {
        // 応答が無かったときと同じエラー。部品もアプリも、ログインが終わったとは扱わない
        resolve(late(new AuthRetryableFetchError("timeout", 0)));
        const reason = new DOMException("timeout", "TimeoutError");
        controller.abort(reason);
        started.abort(reason);
      }, ms);
    });
    try {
      return await Promise.race([signals.run(controller.signal, run), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  const getUser = auth.getUser.bind(auth);
  auth.getUser = (jwt) =>
    within(
      CHECK_LIMIT_MS,
      () => getUser(jwt),
      (error) => ({ data: { user: null }, error }),
    );

  // データ API の要求の前にも、部品がこれを呼ぶ
  const getSession = auth.getSession.bind(auth);
  auth.getSession = () =>
    within(CHECK_LIMIT_MS, getSession, (error) => ({
      data: { session: null },
      error,
    }));

  const exchange = auth.exchangeCodeForSession.bind(auth);
  auth.exchangeCodeForSession = (code) =>
    within(
      CHECK_LIMIT_MS,
      () => exchange(code),
      (error) => ({ data: { user: null, session: null }, error }),
    );

  const signOut = auth.signOut.bind(auth);
  auth.signOut = (options) =>
    within(
      LOGOUT_LIMIT_MS,
      () => signOut(options),
      (error) => ({ error }),
    );

  const adminSignOut = auth.admin.signOut.bind(auth.admin);
  auth.admin.signOut = (jwt, scope) =>
    within(
      LOGOUT_LIMIT_MS,
      () => adminSignOut(jwt, scope),
      (error) => ({ data: null, error }),
    );

  return client;
}
