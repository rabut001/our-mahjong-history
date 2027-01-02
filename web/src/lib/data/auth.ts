import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  DISPLAY_NAME_PATH,
  LOGIN_PATH,
  loginPathFrom,
  RETURN_PATH_HEADER,
  withNext,
} from "@/lib/supabase/paths";
import { toProfile } from "@/lib/data/mappers";
import type { HomeProfile } from "@/lib/data/types";
import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type AppClient = SupabaseClient<Database>;

export async function requireSession(): Promise<{
  supabase: AppClient;
  user: User;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(loginPathFrom((await headers()).get(RETURN_PATH_HEADER)));
  }
  return { supabase, user };
}

/** ログイン中の人の利用中プロフィール。退会していれば data は null */
export function getOwnProfile(supabase: AppClient) {
  return supabase.rpc("get_own_profile").maybeSingle();
}

/**
 * 本人が表示名を決めるまでは、ほかの画面へ進めない（docs/er.md の「登録のときの名前」）。
 * 列が無い DB では undefined になるので、null だけを見る
 */
export function isDisplayNameUndecided(row: {
  display_name_decided_at: string | null;
}) {
  return row.display_name_decided_at === null;
}

/** ログインの直後に開く画面。表示名が決まっていなければ、next を持って、決める画面へ */
export async function pathAfterLogin(supabase: AppClient, next: string) {
  const { data } = await getOwnProfile(supabase);
  return data && isDisplayNameUndecided(data)
    ? withNext(DISPLAY_NAME_PATH, next)
    : next;
}

/** 利用中で、表示名を決めた人だけを通す。画面と Server Action は、ここか getHomePageData を通る */
export async function requireActiveProfile(): Promise<{
  supabase: AppClient;
  user: User;
  profile: HomeProfile;
}> {
  const { supabase, user } = await requireSession();
  const { data, error } = await getOwnProfile(supabase);

  if (error) {
    throw new Error("プロフィールを取得できませんでした。");
  }
  if (!data) {
    redirect(LOGIN_PATH);
  }
  if (isDisplayNameUndecided(data)) {
    redirect(DISPLAY_NAME_PATH);
  }
  return { supabase, user, profile: toProfile(data) };
}
