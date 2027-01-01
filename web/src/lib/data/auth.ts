import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/supabase/paths";
import { toProfile } from "@/lib/data/mappers";
import type { HomeProfile } from "@/lib/data/types";
import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type AppClient = SupabaseClient<Database>;

export async function requireSession(): Promise<{
  supabase: AppClient;
  user: User;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(LOGIN_PATH);
  }
  return { supabase, user };
}

/** ログイン中の人の利用中プロフィール。退会していれば data は null */
export function getOwnProfile(supabase: AppClient) {
  return supabase.rpc("get_own_profile").maybeSingle();
}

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
  return { supabase, user, profile: toProfile(data) };
}
