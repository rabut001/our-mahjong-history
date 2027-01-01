"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  isInviteCodeFormat,
  parseCommunityName,
  trimToNull,
} from "@/lib/domain";
import { requireActiveProfile } from "@/lib/data/auth";
import { isUuid, publicErrorMessage } from "@/lib/data/helpers";
import type { FormState } from "@/lib/data/types";
import { HOME_PATH } from "@/lib/supabase/paths";

function revalidateCommunity(communityId: string) {
  revalidatePath(HOME_PATH);
  revalidatePath(`/communities/${communityId}`);
  revalidatePath(`/communities/${communityId}/edit`);
  revalidatePath(`/communities/${communityId}/invite`);
}

export async function createCommunityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseCommunityName(String(formData.get("name") ?? ""));
  if (!parsed.ok) {
    return { fieldErrors: { name: parsed.error } };
  }
  const comment = trimToNull(String(formData.get("comment") ?? ""));

  const { supabase } = await requireActiveProfile();
  const payload: { name: string; comment?: string } = { name: parsed.value };
  if (comment) {
    payload.comment = comment;
  }
  const { data, error } = await supabase.rpc("create_community", payload);

  if (error || !data) {
    return {
      formError: publicErrorMessage(
        error,
        "麻雀グループを作成できませんでした。",
      ),
    };
  }

  revalidatePath(HOME_PATH);
  redirect(`/communities/${data}`);
}

export async function updateCommunityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const communityId = String(formData.get("communityId") ?? "");
  if (!isUuid(communityId)) {
    return { formError: "麻雀グループが見つかりません。" };
  }

  const parsed = parseCommunityName(String(formData.get("name") ?? ""));
  if (!parsed.ok) {
    return { fieldErrors: { name: parsed.error } };
  }
  const comment = trimToNull(String(formData.get("comment") ?? ""));

  const { supabase } = await requireActiveProfile();
  const { error } = await supabase
    .from("communities")
    .update({ name: parsed.value, comment })
    .eq("id", communityId);

  if (error) {
    return {
      formError: publicErrorMessage(
        error,
        "麻雀グループを保存できませんでした。",
      ),
    };
  }

  revalidateCommunity(communityId);
  redirect(`/communities/${communityId}`);
}

export async function joinCommunityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = String(formData.get("code") ?? "");
  if (!raw.trim()) {
    return { fieldErrors: { code: "招待コードを入力してください。" } };
  }
  if (!isInviteCodeFormat(raw)) {
    return { fieldErrors: { code: "招待コードの形式が違います。" } };
  }

  const { supabase } = await requireActiveProfile();
  const { data, error } = await supabase.rpc("join_community", {
    code: raw.trim(),
  });

  if (error || !data) {
    return {
      fieldErrors: {
        code: publicErrorMessage(error, "参加できませんでした。"),
      },
    };
  }

  revalidatePath(HOME_PATH);
  revalidatePath(`/communities/${data}`);
  redirect(`/communities/${data}`);
}

export async function leaveCommunityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const communityId = String(formData.get("communityId") ?? "");
  if (!isUuid(communityId)) {
    return { formError: "麻雀グループが見つかりません。" };
  }

  const { supabase } = await requireActiveProfile();
  const { error } = await supabase.rpc("leave_community", {
    community_id: communityId,
  });

  if (error) {
    return {
      formError: publicErrorMessage(
        error,
        "麻雀グループを抜けられませんでした。",
      ),
    };
  }

  revalidatePath(HOME_PATH);
  redirect(HOME_PATH);
}

async function issueInvite(
  formData: FormData,
  failedMessage: string,
): Promise<FormState> {
  const communityId = String(formData.get("communityId") ?? "");
  if (!isUuid(communityId)) {
    return { formError: "麻雀グループが見つかりません。" };
  }

  const { supabase } = await requireActiveProfile();
  // コードと期限は DB が決める。今のコードがあれば差し替わる
  const { error } = await supabase.rpc("issue_invite_code", {
    community_id: communityId,
  });
  if (error) {
    return { formError: publicErrorMessage(error, failedMessage) };
  }

  revalidateCommunity(communityId);
  redirect(`/communities/${communityId}/invite`);
}

export async function issueInviteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return issueInvite(formData, "招待コードを発行できませんでした。");
}

export async function reissueInviteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return issueInvite(formData, "招待コードを再発行できませんでした。");
}

export async function removeMemberAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const communityId = String(formData.get("communityId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  if (!isUuid(communityId) || !isUuid(userId)) {
    return { formError: "メンバーを外せませんでした。" };
  }

  const { supabase, profile } = await requireActiveProfile();
  if (userId === profile.id) {
    return { formError: "自分を外すときは、麻雀グループを抜けてください。" };
  }

  const { error } = await supabase
    .from("community_memberships")
    .delete()
    .eq("community_id", communityId)
    .eq("user_id", userId);

  if (error) {
    return {
      formError: publicErrorMessage(error, "メンバーを外せませんでした。"),
    };
  }

  revalidateCommunity(communityId);
  redirect(`/communities/${communityId}`);
}
