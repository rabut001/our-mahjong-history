export const LOGIN_PATH = "/login";
export const LOGIN_EMAIL_PATH = "/login/email";
export const SIGNUP_PATH = "/signup";
export const SIGNUP_EMAIL_PATH = "/signup/email";
export const DISPLAY_NAME_PATH = "/display-name";
export const HOME_PATH = "/communities";
export const CALLBACK_PATH = "/auth/callback";
export const AUTH_ERROR_PARAM = "auth";
/** 要求の入口（update-session.ts）が、Server Action に、押した画面のパスを渡すヘッダー */
export const RETURN_PATH_HEADER = "x-omh-return-path";

/** ログインとアカウント作成の画面。ログイン中の人には出さない */
export function isLoginPage(pathname: string) {
  return (
    pathname === LOGIN_PATH ||
    pathname === LOGIN_EMAIL_PATH ||
    pathname === SIGNUP_PATH ||
    pathname === SIGNUP_EMAIL_PATH
  );
}

/** ログインしていない人にも開けるもの */
export function isPublicPath(pathname: string) {
  return isLoginPage(pathname) || pathname === CALLBACK_PATH;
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

/** ログインが要るので送る先。value は、今の画面のパス */
export function loginPathFrom(value: unknown) {
  return withNext(LOGIN_PATH, safeReturnPath(value));
}

// 解釈のためだけの置き場所。結果には出ない
const PARSE_ORIGIN = "https://app.invalid";
// Vercel が受け付ける URL の長さ
const MAX_RETURN_PATH_LENGTH = 14 * 1024;

function isLoginFlowPath(path: string) {
  return [LOGIN_PATH, SIGNUP_PATH, "/auth"].some(
    (root) => path === root || path.startsWith(`${root}/`),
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
