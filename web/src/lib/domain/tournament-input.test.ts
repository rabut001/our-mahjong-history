import { describe, expect, it } from "vitest";
import { parseHeldOn } from "./tournament-input";

describe("parseHeldOn", () => {
  it.each(["1900-01-01", "2026-08-18", "2028-02-29", "2100-12-31"])(
    "%s を受け入れる",
    (value) => {
      expect(parseHeldOn(value)).toEqual({ ok: true, value });
    },
  );

  it.each(["", "2026-8-18", "2026-02-30", "2026-13-01", "infinity"])(
    "日付でない %s はエラー",
    (value) => {
      expect(parseHeldOn(value)).toEqual({
        ok: false,
        error: "開催日を入力してください。",
      });
    },
  );

  it.each(["1899-12-31", "2101-01-01"])("範囲の外の %s はエラー", (value) => {
    expect(parseHeldOn(value)).toEqual({
      ok: false,
      error: "開催日は1900年から2100年までで入力してください。",
    });
  });
});
