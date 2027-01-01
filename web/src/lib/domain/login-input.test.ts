import { describe, expect, it } from "vitest";
import { parseEmail, parseLoginCode } from "./login-input";

describe("parseEmail", () => {
  it.each([
    ["taro@example.com", "taro@example.com"],
    [" taro+x@mail.example.co.jp\n", "taro+x@mail.example.co.jp"],
  ])("%j は前後の空白を除いて使う", (value, email) => {
    expect(parseEmail(value)).toEqual({ ok: true, value: email });
  });

  it.each(["", " ", "　"])("%j は空と同じ", (value) => {
    expect(parseEmail(value)).toEqual({
      ok: false,
      error: "メールアドレスを入力してください。",
    });
  });

  it.each([
    "taro",
    "taro@",
    "@example.com",
    "taro@example",
    "ta ro@example.com",
    "a@b@example.com",
  ])("%j は形が違う", (value) => {
    expect(parseEmail(value)).toEqual({
      ok: false,
      error: "メールアドレスの形を確かめてください。",
    });
  });
});

describe("parseLoginCode", () => {
  it.each([
    "01234567",
    " 0123 4567\n",
    "0123-4567",
    "０１２３　４５６７",
    "0123ー4567",
    "\u200B01234567\uFEFF",
  ])("%j は 01234567", (value) => {
    expect(parseLoginCode(value)).toEqual({ ok: true, value: "01234567" });
  });

  it.each(["", " ", "-"])("%j は空と同じ", (value) => {
    expect(parseLoginCode(value)).toEqual({
      ok: false,
      error: "コードを入力してください。",
    });
  });

  it.each(["1234567", "123456789", "1234567a", "٠١٢٣٤٥٦٧", "八桁のコード"])(
    "%j は 8 桁の数字ではない",
    (value) => {
      expect(parseLoginCode(value)).toEqual({
        ok: false,
        error: "メールに届いた8桁の数字を入力してください。",
      });
    },
  );
});
