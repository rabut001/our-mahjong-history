"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseDisplayName, trimToNull } from "@/lib/domain";
import { deleteAuthUser, tryCreateAdminClient } from "@/lib/data/auth-admin";
import { requireActiveProfile, requireSession } from "@/lib/data/auth";
import { publicErrorMessage } from "@/lib/data/helpers";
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
  const { supabase, user } = await requireActiveProfile();

  // 墓石は元に戻せないので、Auth を消す準備ができてから始める
  const admin = tryCreateAdminClient();
  if (!admin) {
    return { formError: "退会できませんでした。" };
  }

  const { error } = await supabase.rpc("withdraw_account");
  if (error) {
    return {
      formError: publicErrorMessage(error, "退会できませんでした。"),
    };
  }

  // 失敗しても退会は完了として進める。残った Auth は DB の定期実行が消す
  await deleteAuthUser(admin, user.id);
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
  const { supabase, user } = await requireSession();
  const failed = {
    formError: "退会を完了できませんでした。時間をおいてやり直してください。",
  };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (error) {
    return failed;
  }
  // 利用中の人の Auth は消さない
  if (profile) {
    redirect(HOME_PATH);
  }

  const admin = tryCreateAdminClient();
  if (!admin || !(await deleteAuthUser(admin, user.id))) {
    return failed;
  }
  await supabase.auth.signOut();

  revalidatePath(HOME_PATH);
  redirect(SIGNUP_PATH);
}
