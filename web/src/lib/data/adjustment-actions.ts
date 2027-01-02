"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ADJUSTMENT_TITLE_MESSAGE, parseTitledSlots } from "@/lib/domain";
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
  const slots = parseTitledSlots(
    {
      titles: titles.value,
      values: rows.value.map((row) => row.amounts),
    },
    ADJUSTMENT_TITLE_MESSAGE,
  );
  if (!slots.ok) {
    return { formError: slots.error };
  }

  const { supabase } = await requireActiveProfile();
  // タイトルと全員の値は 1 つのトランザクションで保存する。途中で失敗したら元のまま残る。
  // 省略した引数は NULL で保存される
  const { error } = await supabase.rpc("save_point_adjustments", {
    tournament_id: tournamentId,
    adjustment_points_1_title: slots.value.titles[0] ?? undefined,
    adjustment_points_2_title: slots.value.titles[1] ?? undefined,
    adjustment_points_3_title: slots.value.titles[2] ?? undefined,
    adjustment_points_4_title: slots.value.titles[3] ?? undefined,
    adjustment_points_5_title: slots.value.titles[4] ?? undefined,
    adjustments: rows.value.map(({ participantId }, index) => ({
      tournament_participant_id: participantId,
      adjustment_points_1: slots.value.values[index]?.[0],
      adjustment_points_2: slots.value.values[index]?.[1],
      adjustment_points_3: slots.value.values[index]?.[2],
      adjustment_points_4: slots.value.values[index]?.[3],
      adjustment_points_5: slots.value.values[index]?.[4],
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
