import { describe, expect, test } from "vitest";
import { HOME_PATH, oauthCallbackUrl, safeNextPath } from "./paths";

const origin = "https://example.com";

describe("oauthCallbackUrl", () => {
  test("omits next when it was not given", () => {
    expect(oauthCallbackUrl(origin, safeNextPath(undefined))).toBe(
      "https://example.com/auth/callback",
    );
  });

  test("omits next for the home path", () => {
    expect(oauthCallbackUrl(origin, HOME_PATH)).toBe(
      "https://example.com/auth/callback",
    );
  });

  test("keeps any other next", () => {
    const url = new URL(oauthCallbackUrl(origin, "/join?code=ABC&x=1"));
    expect(url.origin + url.pathname).toBe("https://example.com/auth/callback");
    expect([...url.searchParams]).toEqual([["next", "/join?code=ABC&x=1"]]);
  });
});
