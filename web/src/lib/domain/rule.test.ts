import { describe, expect, it } from "vitest";
import { parseRuleInput } from "./rule";

const base = {
  name: "四麻標準",
  playerCount: "4",
  startingScore: "25000",
  returnScore: "30000",
  okaTieHandling: "kamicha",
  umaEnabled: "true",
  umaTieHandling: "kamicha",
  umaPoints1: "30",
  umaPoints2: "10",
  tobiEnabled: "true",
  yakitoriEnabled: "false",
  otherNames: ["祝儀", "", "", "", ""],
  rate: "1.0",
  notes: "",
};

describe("parseRuleInput", () => {
  it("既定の四麻を受け入れる", () => {
    const parsed = parseRuleInput(base);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.playerCount).toBe(4);
    expect(parsed.value.umaPoints2).toBe(10);
    expect(parsed.value.otherPoints1Name).toBe("祝儀");
    expect(parsed.value.otherPoints2Name).toBeNull();
  });

  it("空の表示名はエラー", () => {
    const parsed = parseRuleInput({ ...base, name: "  " });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.fieldErrors.name).toBe("ルールの表示名が未設定です");
  });

  it("三麻のウマは 2位⇔3位を持たない", () => {
    const parsed = parseRuleInput({
      ...base,
      playerCount: "3",
      umaPoints1: "20",
      umaPoints2: "10",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.umaPoints2).toBeNull();
  });

  it("ウマあり四麻でウマptが空ならエラー", () => {
    const parsed = parseRuleInput({ ...base, umaPoints2: "" });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.fieldErrors.umaPoints2).toBe(
      "ウマのポイントを入力してください。",
    );
  });

  it.each([
    ["startingScore", "-1", "0〜1,000,000の整数を入力してください。"],
    ["returnScore", "1000001", "0〜1,000,000の整数を入力してください。"],
    ["umaPoints1", "-100001", "-100,000〜100,000の整数を入力してください。"],
    ["umaPoints2", "100001", "-100,000〜100,000の整数を入力してください。"],
    ["rate", "1000.1", "0〜1,000の数を入力してください。"],
    ["rate", "Infinity", "0〜1,000の数を入力してください。"],
  ] as const)("範囲の外の %s（%s）はエラー", (field, value, message) => {
    const parsed = parseRuleInput({ ...base, [field]: value });
    expect(parsed).toEqual({ ok: false, fieldErrors: { [field]: message } });
  });

  it.each([
    ["0", "0", "0", "0", "0"],
    ["1000000", "1000000", "100000", "-100000", "1000"],
  ])(
    "範囲の端を受け入れる（持ち点 %s）",
    (startingScore, returnScore, umaPoints1, umaPoints2, rate) => {
      const parsed = parseRuleInput({
        ...base,
        startingScore,
        returnScore,
        umaPoints1,
        umaPoints2,
        rate,
      });
      expect(parsed.ok).toBe(true);
    },
  );

  it("長すぎる表示名・その他ポイント・メモは、それぞれの欄のエラー", () => {
    const long = (length: number) =>
      parseRuleInput({
        ...base,
        name: "あ".repeat(length),
        otherNames: ["祝儀", "", "あ".repeat(length)],
        notes: "あ".repeat(length * 20),
      });
    expect(long(50).ok).toBe(true);
    expect(long(51)).toEqual({
      ok: false,
      fieldErrors: {
        name: "表示名は50文字までで入力してください（今は51文字）。",
        otherNames:
          "その他ポイントは50文字までで入力してください（今は51文字）。",
        notes: "メモは1,000文字までで入力してください（今は1,020文字）。",
      },
    });
  });

  it("負のレートはエラー", () => {
    const parsed = parseRuleInput({ ...base, rate: "-1" });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.fieldErrors.rate).toBe("0〜1,000の数を入力してください。");
  });
});
