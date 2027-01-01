import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { pathAfterLogin } from "@/lib/data/auth";
import { replaceLogin } from "@/lib/data/sign-out";
import { createClient } from "@/lib/supabase/server";
import {
  authQueryKeyFromCallback,
  type AuthQueryKey,
} from "@/lib/supabase/auth-errors";
import { logFailure } from "@/lib/supabase/server-fetch";
import { cookieSettings } from "@/lib/supabase/cookies";
import { authErrorUrl, safeReturnPath } from "@/lib/supabase/paths";

/** 始めた画面を返し、Cookie を消す。消すときも、作ったときと同じ属性が要る */
async function takeOAuthFrom() {
  const cookieStore = await cookies();
  const { oauthFromName, options } = cookieSettings();
  const from = cookieStore.get(oauthFromName)?.value;
  cookieStore.delete({ name: oauthFromName, ...options });
  return from;
}

function redirectAuthError(
  requestUrl: URL,
  key: AuthQueryKey,
  from: string | undefined,
  next: string,
  code?: string,
) {
  // クエリの error は誰でも好きな文字にできるので、見分けた結果だけを残す
  logFailure("GET auth/callback", 0, code ?? key, key !== "oauth");
  return NextResponse.redirect(
    authErrorUrl(requestUrl.origin, key, from, next),
  );
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = safeReturnPath(requestUrl.searchParams.get("next"));
  const from = await takeOAuthFrom();
  const oauthError = requestUrl.searchParams.get("error");
  const oauthErrorCode = requestUrl.searchParams.get("error_code");

  if (oauthError || oauthErrorCode) {
    const key = authQueryKeyFromCallback({
      error: oauthError,
      errorCode: oauthErrorCode,
      errorDescription: requestUrl.searchParams.get("error_description"),
    });
    return redirectAuthError(requestUrl, key, from, next);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await replaceLogin(supabase, () =>
      supabase.auth.exchangeCodeForSession(code),
    );
    if (!error) {
      const path = await pathAfterLogin(supabase, next);
      return NextResponse.redirect(new URL(path, requestUrl.origin));
    }
    return redirectAuthError(
      requestUrl,
      authQueryKeyFromCallback({ authError: error }),
      from,
      next,
      error.code,
    );
  }

  // ログインに使うのは code だけ
  return redirectAuthError(requestUrl, "oauth", from, next, "no_code");
}
