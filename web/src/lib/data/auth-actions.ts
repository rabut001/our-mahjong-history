"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  pathAfterLogin,
  requireActiveProfile,
  type AppClient,
} from "@/lib/data/auth";
import { replaceLogin, signOut, signOutAllDevices } from "@/lib/data/sign-out";
import { parseEmail, parseLoginCode } from "@/lib/domain";
import { cookieSettings, LOGIN_ATTEMPT_MAX_AGE } from "@/lib/supabase/cookies";
import { createClient } from "@/lib/supabase/server";
import {
  authQueryMessage,
  sendCodeFailure,
  verifyCodeFailureMessage,
  type SendCodeFailure,
} from "@/lib/supabase/auth-errors";
import {
  LOGIN_PATH,
  oauthCallbackUrl,
  safeReturnPath,
} from "@/lib/supabase/paths";

/** ほかのタブなどでログインした後なら、コードを使わずに先へ進む */
async function skipIfLoggedIn(supabase: AppClient, formData: FormData) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    redirect(
      await pathAfterLogin(supabase, safeReturnPath(formData.get("next"))),
    );
  }
}

/**
 * メールアドレスにコードを送る。captchaToken は、Auth がロボット対策の確認に使う。
 * 返す値を、登録のある人とない人で変えない（docs/auth.md）
 */
export async function sendLoginCodeAction(
  formData: FormData,
): Promise<SendCodeFailure | null> {
  const email = parseEmail(String(formData.get("email") ?? ""));
  if (!email.ok) {
    return { field: "email", message: email.error };
  }

  const supabase = await createClient();
  await skipIfLoggedIn(supabase, formData);
  const { error } = await supabase.auth.signInWithOtp({
    email: email.value,
    options: {
      captchaToken: String(formData.get("captchaToken") ?? "") || undefined,
    },
  });
  return error ? sendCodeFailure(error) : null;
}

/** コードを確かめてログインする。返すのは、できなかったときの文だけ */
export async function verifyLoginCodeAction(
  formData: FormData,
): Promise<string> {
  const email = parseEmail(String(formData.get("email") ?? ""));
  if (!email.ok) {
    return email.error;
  }
  const code = parseLoginCode(String(formData.get("code") ?? ""));
  if (!code.ok) {
    return code.error;
  }

  const supabase = await createClient();
  await skipIfLoggedIn(supabase, formData);
  const { error } = await replaceLogin(supabase, () =>
    supabase.auth.verifyOtp({
      email: email.value,
      token: code.value,
      type: "email",
    }),
  );
  if (error) {
    return verifyCodeFailureMessage(error);
  }
  redirect(
    await pathAfterLogin(supabase, safeReturnPath(formData.get("next"))),
  );
}

/** Google / LINE のログインを始める。返した URL を、ブラウザが開く */
export async function startOAuthAction(
  formData: FormData,
): Promise<{ url: string } | { message: string }> {
  const provider = formData.get("provider");
  const mode = formData.get("mode") === "signup" ? "signup" : "login";
  const failure = { message: authQueryMessage("oauth", mode) };
  // アプリのホスト名と同じことは、Next.js が確かめている。無いときと "null" は、ここで断る
  const origin = (await headers()).get("origin");
  if (
    (provider !== "google" && provider !== "custom:line") ||
    !origin ||
    !URL.canParse(origin)
  ) {
    return failure;
  }

  const supabase = await createClient({ startsOAuth: true });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: oauthCallbackUrl(
        origin,
        safeReturnPath(formData.get("next")),
      ),
      ...(provider === "custom:line"
        ? { queryParams: { disable_ios_auto_login: "true" } }
        : {}),
    },
  });
  if (error) {
    return failure;
  }
  const { oauthFromName, options } = cookieSettings();
  (await cookies()).set(oauthFromName, mode, {
    ...options,
    maxAge: LOGIN_ATTEMPT_MAX_AGE,
  });
  return { url: data.url };
}

/** この端末だけログアウトする */
export async function signOutToLoginAction() {
  await signOut(await createClient(), "local");
  redirect(LOGIN_PATH);
}

/** この端末も含めて、すべてログアウトする。返すのは、できなかったときの文だけ */
export async function signOutAllDevicesAction(): Promise<string> {
  const { supabase } = await requireActiveProfile();
  if (!(await signOutAllDevices(supabase))) {
    return "ログアウトできませんでした。時間をおいて、もう一度試してください。";
  }
  redirect(LOGIN_PATH);
}

/** 退会が終わっていない人を、すべての端末でログアウトする。できなくても、この端末は終える */
export async function signOutEverywhereAction() {
  await signOut(await createClient(), "global");
  redirect(LOGIN_PATH);
}
