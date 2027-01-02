import { describe, expect, it } from "vitest";
import {
  ADJUSTMENT_TITLE_MESSAGE,
  MANUAL_TITLE_MESSAGE,
  packTitledSlots,
  parseTitledSlots,
} from "./titled-slots";

const parse = (titles: (string | null)[], values: number[][]) =>
  parseTitledSlots({ titles, values }, MANUAL_TITLE_MESSAGE);

describe("parseTitledSlots", () => {
  it("空の枠を前に詰め、タイトルと全員の値を組のまま動かす", () => {
    expect(
      parse(
        [null, "チップ", "", "席順", null],
        [
          [0, 1, 0, 10, 0],
          [0, -2, 0, 0, 0],
          [0, 0, 0, -30.5, 0],
        ],
      ),
    ).toEqual({
      ok: true,
      value: {
        titles: ["チップ", "席順", null, null, null],
        values: [
          [1, 10, 0, 0, 0],
          [-2, 0, 0, 0, 0],
          [0, -30.5, 0, 0, 0],
        ],
      },
    });
  });

  it("詰める所が無ければ、そのまま", () => {
    const slots = {
      titles: ["a", "b", "c"],
      values: [
        [1, 2, 3],
        [4, 5, 6],
      ],
    };
    expect(parse(slots.titles, slots.values)).toEqual({
      ok: true,
      value: slots,
    });
  });

  it("タイトルだけの枠は残し、すべて空なら何も使わない", () => {
    expect(parse(["", "チップ", ""], [[0, 0, 0]])).toEqual({
      ok: true,
      value: { titles: ["チップ", null, null], values: [[0, 0, 0]] },
    });
    expect(parse(["", " ", "\u200B"], [[0, 0, 0]])).toEqual({
      ok: true,
      value: { titles: [null, null, null], values: [[0, 0, 0]] },
    });
  });

  it.each([null, "", " 　", "\u200B"])(
    "1 人でも値があれば、タイトルが %j の枠は断る",
    (title) => {
      const values = [
        [1, 0, 0],
        [0, 0, -0.1],
      ];
      expect(parse(["チップ", null, title], values)).toEqual({
        ok: false,
        error: MANUAL_TITLE_MESSAGE,
      });
      expect(
        parseTitledSlots(
          { titles: ["チップ", null, title], values },
          ADJUSTMENT_TITLE_MESSAGE,
        ),
      ).toEqual({ ok: false, error: ADJUSTMENT_TITLE_MESSAGE });
    },
  );

  it("タイトルの前後の空白を除き、長さの上限を見る", () => {
    expect(parse([" チップ ", ""], [[1, 0]])).toMatchObject({
      value: { titles: ["チップ", null] },
    });
    expect(parse(["あ".repeat(51), ""], [[1, 0]])).toEqual({
      ok: false,
      error: "タイトルは50文字までで入力してください（今は51文字）。",
    });
  });
});

describe("packTitledSlots", () => {
  it("前に保存した、値だけの枠も残す", () => {
    expect(
      packTitledSlots({
        titles: ["", "", "席順"],
        values: [
          [0, 5, 1],
          [0, 0, 2],
        ],
      }),
    ).toEqual({
      titles: ["", "席順", null],
      values: [
        [5, 1, 0],
        [0, 2, 0],
      ],
      count: 2,
    });
  });
});
