import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { serverFetch } from "@/lib/supabase/server-fetch";
import type { Database } from "@/lib/supabase/database.types";
import {
  HOME_PATH,
  LOGIN_PATH,
  AUTH_ERROR_PARAM,
  isLoginPage,
  isPublicPath,
  safeReturnPath,
} from "@/lib/supabase/paths";

// 本文は移動先の URL。種類は Next.js が付けない（docs/tech-stack.md の「応答の種類」）
function redirectTo(url: URL) {
  return NextResponse.redirect(url, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });
  const { url, anonKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    global: { fetch: serverFetch },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const publicPath = isPublicPath(pathname);

  if (!user && !publicPath) {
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
  if (user && isLoginPage(pathname) && !request.headers.has("next-action")) {
    if (!request.nextUrl.searchParams.get(AUTH_ERROR_PARAM)) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = HOME_PATH;
      homeUrl.search = "";
      return redirectTo(homeUrl);
    }
  }

  return supabaseResponse;
}
