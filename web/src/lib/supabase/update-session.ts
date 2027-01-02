import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseClient } from "@/lib/supabase/client";
import {
  cookieSettings,
  isOldCookie,
  isSessionCookie,
} from "@/lib/supabase/cookies";
import {
  HOME_PATH,
  AUTH_ERROR_PARAM,
  RETURN_PATH_HEADER,
  isLoginPage,
  isPublicPath,
  loginPathFrom,
  safeReturnPath,
} from "@/lib/supabase/paths";

export async function updateSession(request: NextRequest) {
  const cookiesToSet: Parameters<NextResponse["cookies"]["set"]>[] = [];

  // 戻り先は、ここで URL から決める。ブラウザが付けた値は、中へ渡さない
  request.headers.delete(RETURN_PATH_HEADER);

  const { options } = cookieSettings();
  for (const { name } of request.cookies.getAll()) {
    if (isOldCookie(name)) {
      cookiesToSet.push([name, "", { ...options, maxAge: 0 }]);
    }
  }

  function withCookies(response: NextResponse) {
    cookiesToSet.forEach((cookie) => response.cookies.set(...cookie));
    return response;
  }

  // 本文は移動先の URL。種類は Next.js が付けない（docs/tech-stack.md の「応答の種類」）
  function redirectTo(url: URL) {
    return withCookies(
      NextResponse.redirect(url, {
        headers: { "content-type": "text/plain; charset=utf-8" },
      }),
    );
  }

  const { pathname, search } = request.nextUrl;
  const publicPath = isPublicPath(pathname);

  // Server Action は、その中でログインを確かめる（docs/auth.md の「ログインの確認」）
  if (request.headers.has("next-action")) {
    const currentPath = `${pathname}${search}`;
    const hasSession = request.cookies
      .getAll()
      .some(({ name, value }) => value && isSessionCookie(name));
    if (!hasSession && !publicPath) {
      // 画面の部品は、ふつうのリダイレクトを読めない。Server Action の中の redirect と同じヘッダーで知らせる
      return withCookies(
        new NextResponse(null, {
          status: 401,
          headers: { "x-action-redirect": loginPathFrom(currentPath) },
        }),
      );
    }
    request.headers.set(RETURN_PATH_HEADER, safeReturnPath(currentPath));
    return withCookies(NextResponse.next({ request }));
  }

  // 期限切れの Cookie だと、作るだけで更新が始まる。Server Action の分岐より前では作らない
  const supabase = createSupabaseClient({
    getAll: () => request.cookies.getAll(),
    set(name, value, options) {
      request.cookies.set(name, value);
      cookiesToSet.push([name, value, options]);
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !publicPath) {
    return redirectTo(
      new URL(loginPathFrom(`${pathname}${search}`), request.nextUrl),
    );
  }

  if (user && isLoginPage(pathname)) {
    if (!request.nextUrl.searchParams.get(AUTH_ERROR_PARAM)) {
      return redirectTo(new URL(HOME_PATH, request.nextUrl));
    }
  }

  return withCookies(NextResponse.next({ request }));
}
