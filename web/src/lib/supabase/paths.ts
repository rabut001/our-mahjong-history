export const LOGIN_PATH = "/login";
export const SIGNUP_PATH = "/signup";
export const DISPLAY_NAME_PATH = "/display-name";
export const HOME_PATH = "/communities";
export const CALLBACK_PATH = "/auth/callback";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const FORGOT_PASSWORD_SENT_PATH = "/forgot-password/sent";
export const RESET_PASSWORD_PATH = "/reset-password";
export const AUTH_ERROR_PARAM = "auth";
export const OAUTH_FROM_COOKIE = "omh_oauth_from";

export function isPublicPath(pathname: string) {
  return (
    pathname === LOGIN_PATH ||
    pathname === SIGNUP_PATH ||
    pathname === FORGOT_PASSWORD_PATH ||
    pathname === FORGOT_PASSWORD_SENT_PATH ||
    pathname === RESET_PASSWORD_PATH ||
    pathname.startsWith("/auth/")
  );
}

export function oauthReturnPath(from: string | null | undefined) {
  return from === "signup" ? SIGNUP_PATH : LOGIN_PATH;
}

export function authErrorUrl(
  origin: string,
  key: string,
  from: string | null | undefined,
  next: string,
) {
  const path = oauthReturnPath(from);
  const url = new URL(path, origin);
  url.searchParams.set(AUTH_ERROR_PARAM, key);
  if (path === LOGIN_PATH && next !== HOME_PATH) {
    url.searchParams.set("next", next);
  }
  return url;
}

export function oauthCallbackUrl(origin: string, next: string) {
  const url = new URL(CALLBACK_PATH, origin);
  if (next !== HOME_PATH) {
    url.searchParams.set("next", next);
  }
  return url.toString();
}

/** 画面のパスに戻り先を付ける。トップなら付けない */
export function withNext(path: string, next: string) {
  return next === HOME_PATH ? path : `${path}?${new URLSearchParams({ next })}`;
}

export function recoveryCallbackUrl(origin: string) {
  const url = new URL(CALLBACK_PATH, origin);
  url.searchParams.set("next", RESET_PASSWORD_PATH);
  return url.toString();
}

// 解釈のためだけの置き場所。結果には出ない
const PARSE_ORIGIN = "https://app.invalid";
// Vercel が受け付ける URL の長さ
const MAX_RETURN_PATH_LENGTH = 14 * 1024;

function isLoginFlowPath(path: string) {
  const trimmed = path.replace(/\/+$/, "");
  return (
    trimmed === LOGIN_PATH ||
    trimmed === SIGNUP_PATH ||
    `${trimmed}/`.startsWith("/auth/")
  );
}

// 戻り先の決まりは docs/auth.md の「戻り先」。受け取った文字ではなく、解釈した後の値を返す
export function safeReturnPath(value: unknown, fallback = HOME_PATH): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.length > MAX_RETURN_PATH_LENGTH
  ) {
    return fallback;
  }

  let url: URL;
  let decodedPath: string;
  try {
    url = new URL(value, PARSE_ORIGIN);
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return fallback;
  }

  const path = `${url.pathname}${url.search}${url.hash}`;
  if (
    url.origin !== PARSE_ORIGIN ||
    /\/\/|[\\\p{Cc}]/u.test(decodedPath) ||
    isLoginFlowPath(decodedPath) ||
    path.length > MAX_RETURN_PATH_LENGTH
  ) {
    return fallback;
  }
  return path;
}
