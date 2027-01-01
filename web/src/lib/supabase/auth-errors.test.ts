import { describe, expect, test } from "vitest";
import {
  authQueryKeyFromCallback,
  authQueryMessage,
  parseAuthQueryKey,
  sendCodeFailure,
  verifyCodeFailureMessage,
} from "./auth-errors";

describe("authQueryKeyFromCallback", () => {
  test("maps access_denied", () => {
    expect(authQueryKeyFromCallback({ error: "access_denied" })).toBe("denied");
  });

  test("maps expired codes", () => {
    expect(authQueryKeyFromCallback({ errorCode: "flow_state_expired" })).toBe(
      "expired",
    );
    expect(
      authQueryKeyFromCallback({
        authError: { message: "flow expired", code: "flow_state_expired" },
      }),
    ).toBe("expired");
  });

  test("falls back to oauth", () => {
    expect(
      authQueryKeyFromCallback({
        authError: { message: "bad code verifier", code: "bad_code_verifier" },
      }),
    ).toBe("oauth");
  });
});

describe("authQueryMessage", () => {
  test("whitelists keys", () => {
    expect(parseAuthQueryKey("denied")).toBe("denied");
    expect(parseAuthQueryKey("<script>")).toBeNull();
  });

  test("returns Japanese for login and signup", () => {
    expect(authQueryMessage("denied")).toBe("ログインがキャンセルされました。");
    expect(authQueryMessage("denied", "signup")).toBe(
      "登録がキャンセルされました。",
    );
    expect(authQueryMessage("oauth", "signup")).toBe(
      "この方法では登録できませんでした。",
    );
  });
});

describe("sendCodeFailure", () => {
  test("keeps the previous code usable when it is too soon to send", () => {
    const failure = sendCodeFailure({
      code: "over_email_send_rate_limit",
      status: 429,
    });
    expect(failure.tooSoon).toBe(true);
    expect(failure.message).toMatch(/^続けて送ることはできません。/);
    // 全体の送信の枠を超えたときも、Auth のコードは同じ
    expect(failure.message).toMatch(
      /それでも送れないときは、時間をおいてください。$/,
    );
    expect(failure.otherWays).toBe(true);
  });

  test("points to the address when the address is refused", () => {
    for (const code of ["validation_failed", "email_address_invalid"]) {
      expect(sendCodeFailure({ code, status: 400 })).toEqual({
        field: "email",
        message: "メールアドレスの形を確かめてください。",
      });
    }
  });

  test("tells how long to wait after too many requests", () => {
    expect(
      sendCodeFailure({ code: "over_request_rate_limit", status: 429 }),
    ).toEqual({
      message: "混み合っています。5分ほど待ってから、もう一度試してください。",
    });
  });

  test("offers other ways when the sender is not verified", () => {
    expect(sendCodeFailure({ code: "captcha_failed", status: 400 })).toEqual({
      otherWays: true,
      message:
        "ロボットではないことを確かめられませんでした。もう一度試してください。続くときは、広告を止める機能を切るか、別のブラウザで試してください。",
    });
  });

  test.each([
    { status: 0 },
    { status: 500 },
    { code: "signup_disabled", status: 422 },
  ])("asks to try later for anything else: %j", (error) => {
    expect(sendCodeFailure(error)).toEqual({
      message:
        "コードを送れませんでした。時間をおいて、もう一度試してください。",
    });
  });
});

describe("verifyCodeFailureMessage", () => {
  test("gives one message whatever Auth refuses", () => {
    const messages = ["otp_expired", "user_banned", "user_not_found"].map(
      (code) => verifyCodeFailureMessage({ code, status: 403 }),
    );
    expect(new Set(messages)).toEqual(
      new Set([
        "コードが違うか、期限が切れています。いちばん新しいメールのコードを入れるか、もう一度送ってください。",
      ]),
    );
  });

  test("tells how long to wait after too many requests", () => {
    expect(
      verifyCodeFailureMessage({
        code: "over_request_rate_limit",
        status: 429,
      }),
    ).toBe("混み合っています。5分ほど待ってから、もう一度試してください。");
  });

  test.each([{ status: 0 }, { status: 500 }, {}])(
    "does not blame the code when Auth did not answer: %j",
    (error) => {
      expect(verifyCodeFailureMessage(error)).toBe(
        "ログインできませんでした。時間をおいて、もう一度試してください。",
      );
    },
  );
});
