import { describe, expect, it } from "vitest";
import {
  isInviteActive,
  isInviteCodeFormat,
  normalizeInviteCode,
  tokyoYmd,
} from "./invite";

describe("normalizeInviteCode", () => {
  it("小文字と別名を正規化する", () => {
    expect(normalizeInviteCode(" iloabcxyz1 ")).toBe("110ABCXYZ1");
  });
});

describe("isInviteCodeFormat", () => {
  it("正規化後に 10 文字なら受け入れる", () => {
    expect(isInviteCodeFormat("abcdefghjk")).toBe(true);
    expect(isInviteCodeFormat("ILO" + "A".repeat(7))).toBe(true);
  });

  it("長さや字母外は拒否する", () => {
    expect(isInviteCodeFormat("ABCDEFGHJ")).toBe(false);
    expect(isInviteCodeFormat("ABCDEFGHJKU")).toBe(false);
    expect(isInviteCodeFormat("ABCDEFGHJ*")).toBe(false);
  });
});

describe("isInviteActive", () => {
  // DB が返す形（UTC）。日本時間では 2026-08-25
  const expiresAt = "2026-08-25T03:00:00+00:00";

  it("期限当日までは有効", () => {
    expect(isInviteActive(expiresAt, "2026-08-24")).toBe(true);
    expect(isInviteActive(expiresAt, "2026-08-25")).toBe(true);
  });

  it("その日を過ぎたら無効", () => {
    expect(isInviteActive(expiresAt, "2026-08-26")).toBe(false);
  });

  it("期限の日付は日本時間で見る", () => {
    expect(isInviteActive("2026-08-25T15:00:00+00:00", "2026-08-26")).toBe(
      true,
    );
  });
});

describe("tokyoYmd", () => {
  it("UTC 前日でも JST 当日になる", () => {
    expect(tokyoYmd(new Date("2026-08-18T15:30:00Z"))).toBe("2026-08-19");
  });
});
