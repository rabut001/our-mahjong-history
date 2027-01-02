import { describe, expect, it } from "vitest";
import {
  parseAdjustmentAmounts,
  parseAdjustmentTitles,
  parseManualTitles,
  parseMatchPlayers,
} from "./match-input";

const UNREADABLE = "入力を読み取れませんでした。";
const SCORE = "素点は-1,000,000〜1,000,000の整数で入力してください。";
const POINT = "ポイントは-100,000〜100,000で入力してください。";
const uuid = (n: number) => `11000000-0000-4000-8000-00000000000${n}`;

const SEATS = ["east", "south", "west", "north"] as const;
const player = (index: number, patch: Record<string, unknown> = {}) => ({
  participantId: uuid(index),
  seat: SEATS[index],
  score: 25000,
  tobiPoints: 0,
  yakitoriPoints: 0,
  otherPoints: [0, 0, 0, 0, 0],
  manualPoints: [0, 0, 0],
  baseOverride: null,
  umaOverride: 0,
  ...patch,
});
const four = (patch: Record<string, unknown> = {}) => [
  player(0, patch),
  player(1),
  player(2),
  player(3),
];
const parse = (players: unknown, count: 3 | 4 = 4) =>
  parseMatchPlayers(JSON.stringify(players), count);

describe("parseMatchPlayers", () => {
  it("マイナスの素点、小数のポイント、手入力の基本ポイントを受け入れる", () => {
    const players = four({
      score: -5000,
      tobiPoints: -10.5,
      otherPoints: [0.1, -0.2, 0, 0, 0],
      manualPoints: [1.5, 0, 0],
      baseOverride: -35.5,
      umaOverride: 4,
    });
    expect(parse(players)).toEqual({ ok: true, value: players });
    expect(parse(four().slice(0, 3), 3).ok).toBe(true);
  });

  it("範囲の端を受け入れる", () => {
    expect(parse(four({ score: 1_000_000, tobiPoints: 100_000 })).ok).toBe(
      true,
    );
    expect(parse(four({ score: -1_000_000, tobiPoints: -100_000 })).ok).toBe(
      true,
    );
  });

  it.each([
    ["score が文字列", { score: "50000" }],
    ["tobiPoints が文字列", { tobiPoints: "9" }],
    ["yakitoriPoints が null", { yakitoriPoints: null }],
    ["baseOverride が無い", { baseOverride: undefined }],
    ["umaOverride が真偽値", { umaOverride: true }],
    ["otherPoints が短い", { otherPoints: [0, 0, 0, 0] }],
    ["otherPoints が長い", { otherPoints: [0, 0, 0, 0, 0, 0] }],
    ["otherPoints に文字列", { otherPoints: ["1", 0, 0, 0, 0] }],
    ["manualPoints が配列でない", { manualPoints: 1 }],
    ["manualPoints が長い", { manualPoints: [0, 0, 0, 0] }],
    ["participantId が UUID でない", { participantId: "a" }],
    ["participantId が無い", { participantId: undefined }],
    ["seat が家でない", { seat: "center" }],
    ["seat が配列", { seat: ["east"] }],
  ])("%s なら読まない", (_label, patch) => {
    expect(parse(four(patch))).toEqual({ ok: false, error: UNREADABLE });
  });

  it.each([null, {}, "x", 1])("配列でない %j は読まない", (players) => {
    expect(parse(players)).toEqual({ ok: false, error: UNREADABLE });
  });

  it("要素が null でも、JSON でなくても、例外にしない", () => {
    expect(parse([null, null, null, null])).toEqual({
      ok: false,
      error: UNREADABLE,
    });
    expect(parseMatchPlayers("[", 4)).toEqual({ ok: false, error: UNREADABLE });
    expect(parseMatchPlayers(null, 4)).toEqual({
      ok: false,
      error: UNREADABLE,
    });
  });

  it("範囲の外は、直す所が分かる文にする", () => {
    for (const score of [1_000_001, -1_000_001, 25000.5]) {
      expect(parse(four({ score }))).toEqual({ ok: false, error: SCORE });
    }
    for (const patch of [
      { tobiPoints: 100_000.1 },
      { yakitoriPoints: -100_000.1 },
      { otherPoints: [0, 0, 0, 0, 1e300] },
      { manualPoints: [0, 0, -1e300] },
      { baseOverride: 1e300 },
      { umaOverride: 1e300 },
    ]) {
      expect(parse(four(patch))).toEqual({ ok: false, error: POINT });
    }
  });

  it("人数、家、参加者の決まりを見る", () => {
    expect(parse(four().slice(0, 3))).toEqual({
      ok: false,
      error: "人数がルールと一致しません。",
    });
    expect(parse([player(0), player(1), player(3)], 3)).toEqual({
      ok: false,
      error: "三麻では北家を使えません。",
    });
    expect(parse(four({ seat: "north" }))).toEqual({
      ok: false,
      error: "家が重複しています。",
    });
    expect(parse(four({ participantId: uuid(1) }))).toEqual({
      ok: false,
      error: "参加者が重複しています。",
    });
  });
});

describe("タイトル", () => {
  it("決まった数の文字列だけを読む", () => {
    expect(parseManualTitles('["席順","",""]')).toEqual({
      ok: true,
      value: ["席順", null, null],
    });
    expect(parseAdjustmentTitles('["チップ","","","",""]').ok).toBe(true);
    for (const raw of ['["a"]', "[1,2,3]", '["","","",""]', "{}", null]) {
      expect(parseManualTitles(raw)).toEqual({ ok: false, error: UNREADABLE });
    }
  });

  it("50 文字まで", () => {
    const titles = (length: number) =>
      JSON.stringify(["", "あ".repeat(length), ""]);
    expect(parseManualTitles(titles(50)).ok).toBe(true);
    expect(parseManualTitles(titles(51))).toEqual({
      ok: false,
      error: "タイトルは50文字までで入力してください（今は51文字）。",
    });
  });
});

describe("parseAdjustmentAmounts", () => {
  const amounts = (value: unknown) =>
    parseAdjustmentAmounts(JSON.stringify(value));

  it("参加者ごとの 5 つの数を読む", () => {
    expect(amounts({ [uuid(1)]: [-1.5, 0, 0, 0, 100_000] })).toEqual({
      ok: true,
      value: [{ participantId: uuid(1), amounts: [-1.5, 0, 0, 0, 100_000] }],
    });
    expect(amounts({})).toEqual({ ok: true, value: [] });
  });

  it.each([
    [{ a: [0, 0, 0, 0, 0] }],
    [{ [uuid(1)]: [0, 0, 0, 0] }],
    [{ [uuid(1)]: ["1", 0, 0, 0, 0] }],
    [{ [uuid(1)]: [null, 0, 0, 0, 0] }],
    [[[0, 0, 0, 0, 0]]],
    [null],
  ])("形の違う %j は読まない", (value) => {
    expect(amounts(value)).toEqual({ ok: false, error: UNREADABLE });
  });

  it("範囲の外はエラー", () => {
    expect(amounts({ [uuid(1)]: [0, 0, 0, 0, 100_000.1] })).toEqual({
      ok: false,
      error: POINT,
    });
  });
});
