import { describe, expect, it } from "vitest";
import {
  parseCommunityForm,
  parseProfileForm,
  parseTournamentForm,
} from "./form-input";

function form(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }
  return formData;
}

describe("フォームの検査", () => {
  it("読んだ値を返す。空のコメントは null", () => {
    expect(
      parseProfileForm(form({ displayName: " 佐藤 ", comment: " " })),
    ).toEqual({ ok: true, value: { displayName: "佐藤", comment: null } });
  });

  it("だめな欄すべてにエラーを付ける", () => {
    expect(
      parseCommunityForm(form({ name: "", comment: "あ".repeat(1001) })),
    ).toEqual({
      ok: false,
      fieldErrors: {
        name: "麻雀グループ名を入力してください。",
        comment: "コメントは1,000文字までで入力してください（今は1,001文字）。",
      },
    });
  });

  it("無い項目は空として扱う", () => {
    expect(parseTournamentForm(form({ name: "夏大会" }))).toEqual({
      ok: false,
      fieldErrors: { heldOn: "開催日を入力してください。" },
    });
  });
});
