import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseClient } from "@/lib/supabase/client";
import { cookieSettings, isOldCookie } from "@/lib/supabase/cookies";
import {
  HOME_PATH,
  LOGIN_PATH,
  AUTH_ERROR_PARAM,
  isLoginPage,
  isPublicPath,
  safeReturnPath,
} from "@/lib/supabase/paths";

export async function updateSession(request: NextRequest) {
  const cookiesToSet: Parameters<NextResponse["cookies"]["set"]>[] = [];
  const supabase = createSupabaseClient({
    getAll: () => request.cookies.getAll(),
    set(name, value, options) {
      request.cookies.set(name, value);
      cookiesToSet.push([name, value, options]);
    },
  });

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

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const publicPath = isPublicPath(pathname);

  // Auth の障害で確かめられないとき、Server Action は、その中の確認に任せる。
  // ここで止めると、ログアウトを押しても Cookie を消せない
  const isAction = request.headers.has("next-action");
  const authIsDown = error && (!error.status || error.status >= 500);

  if (!user && !publicPath && !(isAction && authIsDown)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = LOGIN_PATH;
    loginUrl.search = "";
    const next = safeReturnPath(`${pathname}${request.nextUrl.search}`);
    if (next !== HOME_PATH) {
      loginUrl.searchParams.set("next", next);
    }
    return redirectTo(loginUrl);
  }

  // Server Action は止めず、その中で先へ進める
  if (user && isLoginPage(pathname) && !isAction) {
    if (!request.nextUrl.searchParams.get(AUTH_ERROR_PARAM)) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = HOME_PATH;
      homeUrl.search = "";
      return redirectTo(homeUrl);
    }
  }

  return withCookies(NextResponse.next({ request }));
}
