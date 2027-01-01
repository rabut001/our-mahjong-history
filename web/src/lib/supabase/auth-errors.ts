export type AuthQueryKey = "denied" | "expired" | "oauth";

type AuthError = { code?: string; status?: number };

// 連打の制限（docs/auth.md）で止められたときも、これを出す
export const CONNECTION_FAILED_MESSAGE =
  "通信できませんでした。電波の状態を確かめて、もう一度試してください。何度も続くときは、10分ほど待ってからにしてください。";
const OAUTH_FAILED_MESSAGE = "この方法ではログインできませんでした。";
const TOO_MANY_REQUESTS_MESSAGE =
  "混み合っています。5分ほど待ってから、もう一度試してください。";

export type SendCodeFailure = {
  message: string;
  /** メールアドレスの欄に出す文か */
  field?: "email";
  /** 送る間隔が短いか、全体の送信の枠を超えた。前に届いたコードは使えるので、コードを入れる画面へ進めてよい */
  tooSoon?: boolean;
  /** Google / LINE も案内する */
  otherWays?: boolean;
};

export function sendCodeFailure(error: AuthError): SendCodeFailure {
  switch (error.code) {
    case "over_email_send_rate_limit":
      return {
        tooSoon: true,
        otherWays: true,
        message:
          "続けて送ることはできません。1分ほど待ってから、もう一度送ってください。前に届いたコードがあれば、送ってから10分間は使えます。それでも送れないときは、時間をおいてください。",
      };
    case "over_request_rate_limit":
      return { message: TOO_MANY_REQUESTS_MESSAGE };
    case "captcha_failed":
      return {
        otherWays: true,
        message:
          "ロボットではないことを確かめられませんでした。もう一度試してください。続くときは、広告を止める機能を切るか、別のブラウザで試してください。",
      };
    case "validation_failed":
    case "email_address_invalid":
      return {
        field: "email",
        message: "メールアドレスの形を確かめてください。",
      };
  }
  return {
    message: "コードを送れませんでした。時間をおいて、もう一度試してください。",
  };
}

/** Auth が断った理由は分けない。登録の有無や、コードのどこが違うかが分からないようにする */
export function verifyCodeFailureMessage(error: AuthError) {
  if (error.code === "over_request_rate_limit") {
    return TOO_MANY_REQUESTS_MESSAGE;
  }
  // 応答が無い（0）か、Auth の側の失敗
  if (!error.status || error.status >= 500) {
    return "ログインできませんでした。時間をおいて、もう一度試してください。";
  }
  return "コードが違うか、期限が切れています。いちばん新しいメールのコードを入れるか、もう一度送ってください。";
}

export function authQueryKeyFromCallback(params: {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
  authError?: { message: string; code?: string } | null;
}): AuthQueryKey {
  const error = (params.error ?? "").toLowerCase();
  const code = (params.errorCode ?? params.authError?.code ?? "").toLowerCase();
  const detail = (
    params.errorDescription ??
    params.authError?.message ??
    ""
  ).toLowerCase();
  const text = `${error} ${code} ${detail}`;

  if (
    error === "access_denied" ||
    text.includes("access_denied") ||
    text.includes("cancelled") ||
    text.includes("canceled")
  ) {
    return "denied";
  }
  if (text.includes("expired")) {
    return "expired";
  }
  return "oauth";
}

export function parseAuthQueryKey(
  value: string | null | undefined,
): AuthQueryKey | null {
  if (value === "denied" || value === "expired" || value === "oauth") {
    return value;
  }
  return null;
}

export function authQueryMessage(
  value: string | null | undefined,
  kind: "login" | "signup" = "login",
) {
  const key = parseAuthQueryKey(value) ?? (value ? "oauth" : null);
  if (!key) {
    return "";
  }
  if (key === "denied") {
    return kind === "signup"
      ? "登録がキャンセルされました。"
      : "ログインがキャンセルされました。";
  }
  if (key === "expired") {
    return "手続きの有効期限が切れました。もう一度やり直してください。";
  }
  return kind === "signup"
    ? "この方法では登録できませんでした。"
    : OAUTH_FAILED_MESSAGE;
}
