"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  calculateMatchPoints,
  MANUAL_TITLE_MESSAGE,
  parseOptionalText,
  parseTitledSlots,
} from "@/lib/domain";
import { requireActiveProfile } from "@/lib/data/auth";
import { isUuid, publicErrorMessage } from "@/lib/data/helpers";
import { parseManualTitles, parseMatchPlayers } from "@/lib/data/match-input";
import { toRuleFormDataFromRow } from "@/lib/data/rules";
import type { FormState } from "@/lib/data/types";

async function saveMatch(formData: FormData, matchId: string | null) {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const ruleId = String(formData.get("ruleId") ?? "");
  if (!isUuid(tournamentId) || !isUuid(ruleId)) {
    return { formError: "試合を保存できませんでした。" } satisfies FormState;
  }

  const titles = parseManualTitles(formData.get("manualTitles"));
  if (!titles.ok) {
    return { formError: titles.error };
  }
  const comment = parseOptionalText(
    String(formData.get("comment") ?? ""),
    "コメント",
  );
  if (!comment.ok) {
    return { formError: comment.error };
  }

  const { supabase } = await requireActiveProfile();
  const { data: ruleRow, error: ruleError } = await supabase
    .from("tournament_rules")
    .select(
      "id, player_count, starting_score, return_score, oka_tie_handling, uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled, other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate, notes, name",
    )
    .eq("id", ruleId)
    .eq("tournament_id", tournamentId)
    .maybeSingle();
  if (ruleError || !ruleRow) {
    return { formError: "ルールが見つかりません。" };
  }
  const rule = toRuleFormDataFromRow(ruleRow);
  if (!rule) {
    return { formError: "ルールが見つかりません。" };
  }
  const players = parseMatchPlayers(formData.get("players"), rule.playerCount);
  if (!players.ok) {
    return { formError: players.error };
  }
  const manual = parseTitledSlots(
    {
      titles: titles.value,
      values: players.value.map((player) => player.manualPoints),
    },
    MANUAL_TITLE_MESSAGE,
  );
  if (!manual.ok) {
    return { formError: manual.error };
  }
  const calculated = calculateMatchPoints(
    players.value.map((player, index) => ({
      ...player,
      manualPoints: manual.value.values[index] ?? [],
    })),
    rule,
  );

  // 試合と結果は 1 つのトランザクションで保存する。途中で失敗したら元のまま残る。
  // 省略した引数は NULL で保存される
  const { data: savedId, error } = await supabase.rpc("save_match", {
    match_id: matchId ?? undefined,
    tournament_id: tournamentId,
    tournament_rule_id: ruleId,
    comment: comment.value ?? undefined,
    manual_points_1_title: manual.value.titles[0] ?? undefined,
    manual_points_2_title: manual.value.titles[1] ?? undefined,
    manual_points_3_title: manual.value.titles[2] ?? undefined,
    results: calculated.map((row) => ({
      tournament_participant_id: row.participantId,
      seat: row.seat,
      score: row.score,
      base_points: row.basePoints,
      uma_points: row.umaPoints,
      tobi_points: row.tobiPoints,
      yakitori_points: row.yakitoriPoints,
      other_points_1: row.otherPoints[0],
      other_points_2: row.otherPoints[1],
      other_points_3: row.otherPoints[2],
      other_points_4: row.otherPoints[3],
      other_points_5: row.otherPoints[4],
      manual_points_1: row.manualPoints[0],
      manual_points_2: row.manualPoints[1],
      manual_points_3: row.manualPoints[2],
      points: row.points,
      rank: row.rank,
    })),
  });
  if (error) {
    return {
      formError: publicErrorMessage(error, "試合を保存できませんでした。"),
    };
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/matches/${savedId}`);
  redirect(`/matches/${savedId}`);
}

export async function createMatchAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return saveMatch(formData, null);
}

export async function updateMatchAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const matchId = String(formData.get("matchId") ?? "");
  if (!isUuid(matchId)) {
    return { formError: "試合が見つかりません。" };
  }
  return saveMatch(formData, matchId);
}

export async function deleteMatchAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const matchId = String(formData.get("matchId") ?? "");
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(matchId) || !isUuid(tournamentId)) {
    return { formError: "試合を削除できませんでした。" };
  }
  const { supabase } = await requireActiveProfile();
  const { error } = await supabase.from("matches").delete().eq("id", matchId);
  if (error) {
    return {
      formError: publicErrorMessage(error, "試合を削除できませんでした。"),
    };
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  redirect(`/tournaments/${tournamentId}`);
}
