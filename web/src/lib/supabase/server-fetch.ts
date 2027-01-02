import { authLimitSignal } from "@/lib/supabase/auth-limit";

// アプリがログに書くのは、このファイルの 1 行だけ。決まりは docs/tech-stack.md の「ログ」

/** 使い方によって起きる、想定どおりの拒否。ほかは想定外 */
const REFUSAL_CODES = new Set([
  "OM001", // 件数などの上限
  "P0001", // 使用中のルールの変更
  "P0002", // 招待コードが無効、対象が無い
  "23001", // 使われているものの削除
  "23503",
  "23505", // 名前の重複
  "session_invalid", // ほかの端末などで、ログアウトした後
]);

/** 決まった形のコードだけを通す。ほかの文字は、ログに出さない */
function safeCode(code: unknown) {
  return typeof code === "string" && /^[\w-]{1,64}$/.test(code)
    ? code
    : "unknown";
}

export function logFailure(
  operation: string,
  status: number,
  code: unknown,
  expected: boolean,
) {
  const line = `[failure] ${operation} status=${status} code=${safeCode(code)}`;
  if (expected) {
    console.warn(line);
  } else {
    console.error(line);
  }
}

/** 例: `POST rest/rpc/save_match`、`POST auth/token(password)`。クエリは、値が入るので出さない */
function operationName(input: RequestInfo | URL, init?: RequestInit) {
  const request = input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input));
  const method = init?.method ?? request?.method ?? "GET";
  const resource = url.pathname.replace(/^\/(rest|auth)\/v1\//, "$1/");
  const grant = url.searchParams.get("grant_type");
  return `${method} ${resource}${grant ? `(${safeCode(grant)})` : ""}`;
}

/** ログインの更新が、混雑で断られたか */
export function isBusyRefresh(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  response: Response,
) {
  return (
    response.status === 429 &&
    operationName(input, init) === "POST auth/token(refresh_token)"
  );
}

async function errorCode(response: Response): Promise<unknown> {
  try {
    const body = await response.clone().json();
    // Auth は、API の版によって error_code か code に入れる
    return body?.error_code ?? body?.code;
  } catch {
    return undefined;
  }
}

/** Google / LINE のトークンは使わないので、受け取った所で捨てる（docs/auth.md の「Cookie」） */
async function withoutProviderTokens(response: Response) {
  const session = await response.json();
  delete session.provider_token;
  delete session.provider_refresh_token;
  return Response.json(session);
}

/**
 * サーバーの Supabase クライアントに渡す fetch。失敗した要求を 1 行ずつログに残す。
 * Supabase は別の場所へ移さないので、転送の返事は追わず、失敗にする
 */
export async function serverFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const operation = operationName(input, init);
  // 打ち切った後のやり直しは、送らない。打ち切ったことは、送っていた要求の分だけ残す
  const signal = authLimitSignal();
  signal?.throwIfAborted();
  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      redirect: "error",
      ...(signal && { signal }),
    });
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: unknown } };
    logFailure(operation, 0, cause?.code ?? name, false);
    throw error;
  }
  if (response.ok) {
    return operation.startsWith("POST auth/token(")
      ? withoutProviderTokens(response)
      : response;
  }

  const code = await errorCode(response);
  // Auth が 4xx で断るのは、コードの誤り、期限切れ、送りすぎなど。401 だけは鍵の設定の誤り
  const refusedByAuth =
    operation.includes(" auth/") &&
    response.status >= 400 &&
    response.status < 500 &&
    response.status !== 401;
  logFailure(
    operation,
    response.status,
    code,
    refusedByAuth || REFUSAL_CODES.has(String(code)),
  );
  return response;
}
