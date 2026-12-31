import { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

/** キーが未設定なら null。ログにはキーの値を出さない */
export function tryCreateAdminClient(): AdminClient | null {
  try {
    return createAdminClient();
  } catch {
    console.error("管理用の Supabase クライアントを作れませんでした。");
    return null;
  }
}

/**
 * auth.users を消し、消えた状態になったかを返す。
 * supabase-js は失敗を例外ではなく error で返す。ログに出すのは ID とエラーの種類だけ。
 */
export async function deleteAuthUser(
  admin: AdminClient,
  userId: string,
): Promise<boolean> {
  let reason: string;
  try {
    const { error } = await admin.auth.admin.deleteUser(userId);
    // 定期実行が先に消していることがある
    if (!error || error.code === "user_not_found") {
      return true;
    }
    reason = `status=${error.status ?? "-"} code=${error.code ?? "-"}`;
  } catch {
    reason = "exception";
  }
  console.error(
    `退会した人の Auth を削除できませんでした。auth.users.id=${userId} ${reason}`,
  );
  return false;
}
