"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { trimToNull } from "@/lib/domain";
import { requireActiveProfile } from "@/lib/data/auth";
import { isUuid, publicErrorMessage } from "@/lib/data/helpers";
import {
  parseAdjustmentAmounts,
  parseAdjustmentTitles,
} from "@/lib/data/match-input";
import type { FormState } from "@/lib/data/types";

export async function saveAdjustmentsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tournamentId = String(formData.get("tournamentId") ?? "");
  if (!isUuid(tournamentId)) {
    return { formError: "大会が見つかりません。" };
  }

  const titles = parseAdjustmentTitles(formData.get("titles"));
  if (!titles.ok) {
    return { formError: titles.error };
  }
  const rows = parseAdjustmentAmounts(formData.get("amounts"));
  if (!rows.ok) {
    return { formError: rows.error };
  }

  const { supabase } = await requireActiveProfile();
  // タイトルと全員の値は 1 つのトランザクションで保存する。途中で失敗したら元のまま残る。
  // 省略した引数は NULL で保存される
  const { error } = await supabase.rpc("save_point_adjustments", {
    tournament_id: tournamentId,
    adjustment_points_1_title: trimToNull(titles.value[0] ?? "") ?? undefined,
    adjustment_points_2_title: trimToNull(titles.value[1] ?? "") ?? undefined,
    adjustment_points_3_title: trimToNull(titles.value[2] ?? "") ?? undefined,
    adjustment_points_4_title: trimToNull(titles.value[3] ?? "") ?? undefined,
    adjustment_points_5_title: trimToNull(titles.value[4] ?? "") ?? undefined,
    adjustments: rows.value.map(({ participantId, amounts }) => ({
      tournament_participant_id: participantId,
      adjustment_points_1: amounts[0],
      adjustment_points_2: amounts[1],
      adjustment_points_3: amounts[2],
      adjustment_points_4: amounts[3],
      adjustment_points_5: amounts[4],
    })),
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
