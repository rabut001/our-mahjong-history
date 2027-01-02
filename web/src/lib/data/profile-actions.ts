"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseDisplayName, trimToNull } from "@/lib/domain";
import {
  getOwnProfile,
  requireActiveProfile,
  requireSession,
} from "@/lib/data/auth";
import { isSessionInvalid, publicErrorMessage } from "@/lib/data/helpers";
import type { FormState } from "@/lib/data/types";
import { HOME_PATH, LOGIN_PATH, SIGNUP_PATH } from "@/lib/supabase/paths";

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseDisplayName(String(formData.get("displayName") ?? ""));
  if (!parsed.ok) {
    return { fieldErrors: { displayName: parsed.error } };
  }
  const comment = trimToNull(String(formData.get("comment") ?? ""));

  const { supabase, profile } = await requireActiveProfile();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.value, comment })
    .eq("id", profile.id);

  if (error) {
    return {
      formError: publicErrorMessage(
        error,
        "プロフィールを保存できませんでした。",
      ),
    };
  }

  revalidatePath(HOME_PATH);
  revalidatePath("/profile");
  redirect(HOME_PATH);
}

export async function withdrawAccountAction(
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  const { supabase } = await requireActiveProfile();

  // Auth まで消えてトークンが使えなくなるので、データ API はこれより後に呼ばない
  const { error } = await supabase.rpc("withdraw_account");
  if (error) {
    return {
      formError: publicErrorMessage(error, "退会できませんでした。"),
    };
  }

  // セッションはもう無い。ここでは Cookie を消す
  await supabase.auth.signOut();

  revalidatePath(HOME_PATH);
  redirect(LOGIN_PATH);
}

/** 退会したのに Auth が残っている人が、自分で退会を完了する */
export async function finishWithdrawalAction(
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  const { supabase } = await requireSession();
  const failed = {
    formError: "退会を完了できませんでした。時間をおいてやり直してください。",
  };

  const { data: profile, error } = await getOwnProfile(supabase);
  if (error && !isSessionInvalid(error)) {
    return failed;
  }
  // 利用中の人に withdraw_account を呼ぶと、退会になる
  if (profile) {
    redirect(HOME_PATH);
  }

  // 定期実行が先に Auth を消すと、セッションも消えて断られる。残りは無いので、完了として進む
  if (!error) {
    const { error: withdrawError } = await supabase.rpc("withdraw_account");
    if (withdrawError && !isSessionInvalid(withdrawError)) {
      return failed;
    }
  }
  await supabase.auth.signOut();

  revalidatePath(HOME_PATH);
  redirect(SIGNUP_PATH);
}
