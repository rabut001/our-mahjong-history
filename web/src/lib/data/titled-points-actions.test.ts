import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADJUSTMENT_TITLE_MESSAGE,
  emptyRuleFormData,
  MANUAL_TITLE_MESSAGE,
} from "@/lib/domain";

// 画面を通さずに送られても、Server Action が同じ決まりで守ることを見る

const rpc = vi.fn();
const query = {
  select: () => query,
  eq: () => query,
  maybeSingle: async () => ({ data: { id: "rule" }, error: null }),
};

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/data/auth", () => ({
  requireActiveProfile: async () => ({ supabase: { from: () => query, rpc } }),
}));
vi.mock("@/lib/data/rules", () => ({
  toRuleFormDataFromRow: () => ({ ...emptyRuleFormData(), name: "四麻" }),
}));

const { createMatchAction } = await import("./match-actions");
const { saveAdjustmentsAction } = await import("./adjustment-actions");

const uuid = (n: number) => `11000000-0000-4000-8000-00000000000${n}`;
const SEATS = ["east", "south", "west", "north"];

function form(values: Record<string, unknown>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(
      name,
      typeof value === "string" ? value : JSON.stringify(value),
    );
  }
  return formData;
}

function saveMatch({
  scores = [40000, 30000, 20000, 10000],
  tobi = [0, 0, 0, 0],
  titles = ["", "", ""],
  manual = [] as number[][],
}) {
  return createMatchAction(
    {},
    form({
      tournamentId: uuid(8),
      ruleId: uuid(9),
      manualTitles: titles,
      players: scores.map((score, index) => ({
        participantId: uuid(index),
        seat: SEATS[index],
        score,
        tobiPoints: tobi[index],
        yakitoriPoints: 0,
        otherPoints: [0, 0, 0, 0, 0],
        manualPoints: manual[index] ?? [0, 0, 0],
        baseOverride: null,
        umaOverride: 0,
      })),
    }),
  );
}

const saved = () => rpc.mock.calls[0]?.[1];

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: uuid(7), error: null });
});

describe("試合の保存", () => {
  it("値があってタイトルの無い試合個別は、保存しない", async () => {
    expect(
      await saveMatch({ titles: ["", "席順", ""], manual: [[1, 2, 0]] }),
    ).toEqual({ formError: MANUAL_TITLE_MESSAGE });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("空の枠を詰め、タイトルと全員の値を同じ枠で保存する", async () => {
    await saveMatch({
      titles: ["", "席順", "役満"],
      manual: [
        [0, 3, 0],
        [0, 0, 8],
        [0, -3, -8],
      ],
    });
    expect(saved()).toMatchObject({
      manual_points_1_title: "席順",
      manual_points_2_title: "役満",
      manual_points_3_title: undefined,
      results: [
        { manual_points_1: 3, manual_points_2: 0, manual_points_3: 0 },
        { manual_points_1: 0, manual_points_2: 8, manual_points_3: 0 },
        { manual_points_1: -3, manual_points_2: -8, manual_points_3: 0 },
        { manual_points_1: 0, manual_points_2: 0, manual_points_3: 0 },
      ],
    });
    expect(
      saved().results.map((row: { points: number }) => row.points),
    ).toEqual([63, 18, -31, -50]);
  });

  it("0 点以下の人がいなければ、送られたトビの値を使わない", async () => {
    await saveMatch({ tobi: [5, 0, 0, -5] });
    expect(saved().results).toMatchObject([
      { tobi_points: 0, points: 60 },
      { tobi_points: 0, points: 10 },
      { tobi_points: 0, points: -20 },
      { tobi_points: 0, points: -50 },
    ]);
  });
});

describe("ポイントの補正の保存", () => {
  const save = (titles: string[], amounts: Record<string, number[]>) =>
    saveAdjustmentsAction({}, form({ tournamentId: uuid(8), titles, amounts }));

  it("値があってタイトルの無い枠は、保存しない", async () => {
    expect(
      await save(["チップ", "", "", "", ""], {
        [uuid(1)]: [1, 0, 0, 0, 0],
        [uuid(2)]: [0, 0, 0, 0, 2],
      }),
    ).toEqual({ formError: ADJUSTMENT_TITLE_MESSAGE });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("空の枠を詰め、タイトルと全員の値を同じ枠で保存する", async () => {
    await save(["", "チップ", "", "", "会場優遇"], {
      [uuid(1)]: [0, 1, 0, 0, 10],
      [uuid(2)]: [0, -1, 0, 0, 0],
    });
    const rest = {
      adjustment_points_3: 0,
      adjustment_points_4: 0,
      adjustment_points_5: 0,
    };
    expect(saved()).toEqual({
      tournament_id: uuid(8),
      adjustment_points_1_title: "チップ",
      adjustment_points_2_title: "会場優遇",
      adjustments: [
        {
          tournament_participant_id: uuid(1),
          adjustment_points_1: 1,
          adjustment_points_2: 10,
          ...rest,
        },
        {
          tournament_participant_id: uuid(2),
          adjustment_points_1: -1,
          adjustment_points_2: 0,
          ...rest,
        },
      ],
    });
  });
});
