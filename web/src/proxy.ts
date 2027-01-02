import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/update-session";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // 静的なファイルの取得は通さない。Server Action の形の要求（Next-Action のヘッダーか、
  // 本文のあるもの）は、パスによらず通す
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    { source: "/(.*)", has: [{ type: "header", key: "next-action" }] },
    { source: "/(.*)", has: [{ type: "header", key: "content-type" }] },
    // 入口が中へ渡すヘッダー（RETURN_PATH_HEADER）。付いていたら、どのパスでも入口で消す
    { source: "/(.*)", has: [{ type: "header", key: "x-omh-return-path" }] },
  ],
};
