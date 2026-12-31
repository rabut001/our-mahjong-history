"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { trimToNull } from "@/lib/domain";
import { requireActiveProfile } from "@/lib/data/auth";
import { isUuid, publicErrorMessage } from "@/lib/data/helpers";
import type { FormState } from "@/lib/data/types";

export async function saveAdjustmentsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "大会が見つかりません。" };
  }

  let titles: string[] = [];
  let amountsByParticipant: Record<string, number[]> = {};
  try {
    titles = JSON.parse(String(formData.get("titles") ?? "[]")) as string[];
    amountsByParticipant = JSON.parse(
      String(formData.get("amounts") ?? "{}"),
    ) as Record<string, number[]>;
  } catch {
    return { formError: "入力を読み取れませんでした。" };
  }

  const adjustments = Object.entries(amountsByParticipant)
    .filter(([participantId]) => isUuid(participantId))
    .map(([participantId, amounts]) => ({
      tournament_participant_id: participantId,
      adjustment_points_1: Number(amounts[0] ?? 0) || 0,
      adjustment_points_2: Number(amounts[1] ?? 0) || 0,
      adjustment_points_3: Number(amounts[2] ?? 0) || 0,
      adjustment_points_4: Number(amounts[3] ?? 0) || 0,
      adjustment_points_5: Number(amounts[4] ?? 0) || 0,
    }));

  const { supabase } = await requireActiveProfile();
  // タイトルと全員の値は 1 つのトランザクションで保存する。途中で失敗したら元のまま残る。
  // 省略した引数は NULL で保存される
  const { error } = await supabase.rpc("save_point_adjustments", {
    tournament_id: tournamentId,
    adjustment_points_1_title: trimToNull(titles[0] ?? "") ?? undefined,
    adjustment_points_2_title: trimToNull(titles[1] ?? "") ?? undefined,
    adjustment_points_3_title: trimToNull(titles[2] ?? "") ?? undefined,
    adjustment_points_4_title: trimToNull(titles[3] ?? "") ?? undefined,
    adjustment_points_5_title: trimToNull(titles[4] ?? "") ?? undefined,
    adjustments,
  });
  if (error) {
    return {
      formError: publicErrorMessage(
        error,
        "ポイントの補正を保存できませんでした。",
      ),
    };
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath(`/tournaments/${tournamentId}/adjustments`);
  redirect(`/tournaments/${tournamentId}`);
}
