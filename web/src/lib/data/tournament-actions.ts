"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  PARTICIPANT_MAX,
  parseGuestName,
  parseTournamentForm,
} from "@/lib/domain";
import { requireActiveProfile } from "@/lib/data/auth";
import {
  isForeignKeyViolation,
  isUniqueViolation,
  isUuid,
  publicErrorMessage,
} from "@/lib/data/helpers";
import { copyCommunityRulesToTournament } from "@/lib/data/rules";
import { getTournamentDetail } from "@/lib/data/tournaments";
import type { FormState } from "@/lib/data/types";

function revalidateTournament(communityId: string, tournamentId: string) {
  revalidatePath(`/communities/${communityId}`);
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/tournaments/${tournamentId}/edit`);
}

export async function createTournamentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const communityId = String(formData.get("communityId") ?? "");
  if (!isUuid(communityId)) {
    return { formError: "麻雀グループが見つかりません。" };
  }
  const parsed = parseTournamentForm(formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }
  const userIds = [
    ...new Set(
      formData
        .getAll("userId")
        .map(String)
        .filter((id) => isUuid(id)),
    ),
  ];
  const guestNames: string[] = [];
  for (const raw of formData.getAll("guestName").map(String)) {
    const guestName = parseGuestName(raw, guestNames);
    if (!guestName.ok) {
      return { formError: guestName.error };
    }
    guestNames.push(guestName.value);
  }
  // 大会を作った後に参加者で断られると、大会だけが残る
  if (userIds.length + guestNames.length > PARTICIPANT_MAX) {
    return {
      formError: `参加者は、ゲストと合わせて${PARTICIPANT_MAX}人までです。`,
    };
  }

  const { supabase } = await requireActiveProfile();
  const { data, error } = await supabase
    .from("tournaments")
    .insert({
      community_id: communityId,
      held_on: parsed.value.heldOn,
      name: parsed.value.name,
      memo: parsed.value.memo,
    })
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return {
      formError: publicErrorMessage(error, "大会を作成できませんでした。"),
    };
  }

  await copyCommunityRulesToTournament(communityId, data.id);

  if (userIds.length > 0 || guestNames.length > 0) {
    const { data: memberships, error: memberError } = await supabase
      .from("community_memberships")
      .select("user_id")
      .eq("community_id", communityId);
    if (memberError) {
      return {
        formError: publicErrorMessage(
          memberError,
          "大会を作成できませんでした。",
        ),
      };
    }
    const allowed = new Set((memberships ?? []).map((row) => row.user_id));
    const rows = [
      ...userIds
        .filter((userId) => allowed.has(userId))
        .map((userId) => ({
          tournament_id: data.id,
          user_id: userId,
          guest_display_name: null as string | null,
        })),
      ...guestNames.map((name) => ({
        tournament_id: data.id,
        user_id: null as string | null,
        guest_display_name: name,
      })),
    ];
    const { error: participantError } = await supabase
      .from("tournament_participants")
      .insert(rows);
    if (participantError) {
      return {
        formError: publicErrorMessage(
          participantError,
          "大会を作成できませんでした。",
        ),
      };
    }
  }

  revalidateTournament(communityId, data.id);
  redirect(`/tournaments/${data.id}`);
}

export async function updateTournamentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "大会が見つかりません。" };
  }
  const parsed = parseTournamentForm(formData);
  if (!parsed.ok) {
    return { fieldErrors: parsed.fieldErrors };
  }

  const { supabase } = await requireActiveProfile();
  const tournament = await getTournamentDetail(tournamentId);
  if (!tournament) {
    return { formError: "大会が見つかりません。" };
  }

  const { error } = await supabase
    .from("tournaments")
    .update({
      held_on: parsed.value.heldOn,
      name: parsed.value.name,
      memo: parsed.value.memo,
    })
    .eq("id", tournamentId);
  if (error) {
    return {
      formError: publicErrorMessage(error, "大会を保存できませんでした。"),
    };
  }

  revalidateTournament(tournament.communityId, tournamentId);
  redirect(`/tournaments/${tournamentId}`);
}

export async function deleteTournamentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "大会を削除できませんでした。" };
  }
  const { supabase } = await requireActiveProfile();
  const tournament = await getTournamentDetail(tournamentId);
  if (!tournament) {
    return { formError: "大会が見つかりません。" };
  }

  // 大会と配下は 1 つのトランザクションで消す。途中で失敗したら元のまま残る
  const { error } = await supabase.rpc("delete_tournament", {
    tournament_id: tournamentId,
  });
  if (error) {
    return {
      formError: publicErrorMessage(error, "大会を削除できませんでした。"),
    };
  }

  revalidatePath(`/communities/${tournament.communityId}`);
  redirect(`/communities/${tournament.communityId}`);
}

export async function addParticipantsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "参加者を追加できませんでした。" };
  }
  const userIds = formData.getAll("userId").map(String).filter(isUuid);
  if (userIds.length === 0) {
    return { formError: "追加する人を選んでください。" };
  }

  const { supabase } = await requireActiveProfile();
  const { error } = await supabase.from("tournament_participants").insert(
    userIds.map((userId) => ({
      tournament_id: tournamentId,
      user_id: userId,
    })),
  );
  if (error) {
    return {
      formError: publicErrorMessage(error, "参加者を追加できませんでした。"),
    };
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/tournaments/${tournamentId}/edit`);
  redirect(`/tournaments/${tournamentId}/edit`);
}

export async function addGuestAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "ゲストを追加できませんでした。" };
  }
  const { supabase } = await requireActiveProfile();
  const tournament = await getTournamentDetail(tournamentId);
  if (!tournament) {
    return { formError: "大会が見つかりません。" };
  }
  const existing = tournament.participants
    .map((item) => item.guestDisplayName)
    .filter((name): name is string => Boolean(name));
  const parsed = parseGuestName(
    String(formData.get("displayName") ?? ""),
    existing,
  );
  if (!parsed.ok) {
    return { fieldErrors: { displayName: parsed.error } };
  }

  const { error } = await supabase.from("tournament_participants").insert({
    tournament_id: tournamentId,
    guest_display_name: parsed.value,
  });
  if (error) {
    if (isUniqueViolation(error)) {
      return { fieldErrors: { displayName: "同じ名前のゲストがいます。" } };
    }
    return {
      formError: publicErrorMessage(error, "ゲストを追加できませんでした。"),
    };
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/tournaments/${tournamentId}/edit`);
  redirect(`/tournaments/${tournamentId}/edit`);
}

export async function removeParticipantAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const participantId = String(formData.get("participantId") ?? "");
  if (!isUuid(tournamentId) || !isUuid(participantId)) {
    return { formError: "参加者を外せませんでした。" };
  }

  const { supabase } = await requireActiveProfile();
  const { error } = await supabase
    .from("tournament_participants")
    .delete()
    .eq("id", participantId)
    .eq("tournament_id", tournamentId);
  if (error) {
    if (isForeignKeyViolation(error)) {
      return { formError: "試合に出ているため外せません。" };
    }
    return {
      formError: publicErrorMessage(error, "参加者を外せませんでした。"),
    };
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/tournaments/${tournamentId}/edit`);
  return { ok: true };
}
