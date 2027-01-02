"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseDisplayNameForm, parseProfileForm } from "@/lib/domain";
import {
  getOwnProfile,
  requireActiveProfile,
  requireSession,
} from "@/lib/data/auth";
import { isSessionInvalid, publicErrorMessage } from "@/lib/data/helpers";
import { signOut } from "@/lib/data/sign-out";
import type { FormState } from "@/lib/data/types";
import {
  HOME_PATH,
  LOGIN_PATH,
  SIGNUP_PATH,
  safeReturnPath,
} from "@/lib/supabase/paths";

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseProfileForm(formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { supabase, profile } = await requireActiveProfile();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.value.displayName,
      comment: parsed.value.comment,
    })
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

/** 初めてログインした人が、表示名を決める。まだ決めていない人が呼ぶので requireActiveProfile は通さない */
export async function decideDisplayNameAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseDisplayNameForm(formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.rpc("decide_display_name", {
    display_name: parsed.value.displayName,
  });
  if (error) {
    return {
      formError: publicErrorMessage(error, "表示名を登録できませんでした。"),
    };
  }

  // 決める前に開いた画面は、どれもここへの移動として残っている
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formData.get("next")));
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
  await signOut(supabase, "global");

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
  await signOut(supabase, "global");

  revalidatePath(HOME_PATH);
  redirect(SIGNUP_PATH);
}
