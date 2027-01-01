import { describe, expect, it } from "vitest";
import {
  parseCommunityName,
  parseDisplayName,
  parseOptionalName,
  parseOptionalText,
  textLength,
  WITHDRAWN_DISPLAY_NAME,
} from "./text";

const family = "👨‍👩‍👧";

describe("textLength", () => {
  it.each([
    ["あいう", 3],
    ["😀", 1],
    ["𠮟る", 2],
    [family, 5],
    ["か\u3099", 2],
    ["a\nb", 3],
  ])("%j は %i 文字", (value, length) => {
    expect(textLength(value)).toBe(length);
  });
});

describe("parseCommunityName", () => {
  it.each([
    "",
    "   ",
    "　",
    "\n\r\n",
    "\u200B",
    "\u3164\uFE0F",
    "\u2800 \u00AD",
  ])("見える文字の無い %j は空と同じ", (value) => {
    expect(parseCommunityName(value)).toEqual({
      ok: false,
      error: "麻雀グループ名を入力してください。",
    });
  });

  it.each([
    [" 金曜麻雀 ", "金曜麻雀"],
    ["　金曜　麻雀\uFEFF", "金曜　麻雀"],
    [family, family],
  ])("%j は前後の空白だけを除く", (value, name) => {
    expect(parseCommunityName(value)).toEqual({ ok: true, value: name });
  });

  it("50 文字まで。絵文字も 1 文字と数える", () => {
    const name = "😀".repeat(50);
    expect(parseCommunityName(` ${name} `)).toEqual({ ok: true, value: name });
    expect(parseCommunityName(`${name}あ`)).toEqual({
      ok: false,
      error: "麻雀グループ名は50文字までで入力してください（今は51文字）。",
    });
  });
});

describe("parseDisplayName", () => {
  it("空はエラー", () => {
    expect(parseDisplayName("")).toEqual({
      ok: false,
      error: "表示名を入力してください。",
    });
  });

  it("退会済みの予約名は使えない", () => {
    expect(parseDisplayName(WITHDRAWN_DISPLAY_NAME)).toEqual({
      ok: false,
      error: "この表示名は使えません。",
    });
  });
});

describe("parseOptionalText", () => {
  it("空白のみは null", () => {
    expect(parseOptionalText("  \n ", "メモ")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("前後の空白を除き、改行は 1 文字として数える", () => {
    const text = `${"あ\n".repeat(499)}ああ`;
    expect(
      parseOptionalText(` ${text.replaceAll("\n", "\r\n")} `, "メモ"),
    ).toEqual({ ok: true, value: text });
    expect(parseOptionalText(`${text}あ`, "メモ")).toEqual({
      ok: false,
      error: "メモは1,000文字までで入力してください（今は1,001文字）。",
    });
  });
});

describe("parseOptionalName", () => {
  it("空は null、50 文字まで", () => {
    expect(parseOptionalName(" ", "タイトル")).toEqual({
      ok: true,
      value: null,
    });
    expect(parseOptionalName("あ".repeat(50), "タイトル").ok).toBe(true);
    expect(parseOptionalName("あ".repeat(51), "タイトル").ok).toBe(false);
  });
});
