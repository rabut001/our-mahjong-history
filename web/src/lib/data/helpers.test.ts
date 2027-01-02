import { describe, expect, it } from "vitest";
import { publicErrorMessage } from "./helpers";

describe("publicErrorMessage", () => {
  it("上限を超えたときは、DB の文をそのまま出す", () => {
    const message = "試合は、1つの大会に500件までです。";
    expect(publicErrorMessage({ code: "OM001", message }, "失敗")).toBe(
      message,
    );
  });

  it("知らないエラーの文は出さない", () => {
    expect(
      publicErrorMessage({ code: "23514", message: "violates" }, "失敗"),
    ).toBe("失敗");
    expect(publicErrorMessage(null, "失敗")).toBe("失敗");
  });
});
