import { describe, expect, test } from "vitest";
import {
  HOME_PATH,
  isPublicPath,
  oauthCallbackUrl,
  safeReturnPath,
  withNext,
} from "./paths";

const origin = "https://example.com";

describe("oauthCallbackUrl", () => {
  test("omits next when it was not given", () => {
    expect(oauthCallbackUrl(origin, safeReturnPath(undefined))).toBe(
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

describe("isPublicPath", () => {
  test.each([
    "/login",
    "/login/email",
    "/signup",
    "/signup/email",
    "/auth/callback",
  ])("opens without logging in: %j", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  test.each(["/", "/communities", "/display-name", "/auth/x", "/login/x"])(
    "requires a login: %j",
    (path) => {
      expect(isPublicPath(path)).toBe(false);
    },
  );
});

describe("withNext", () => {
  test("keeps the return path as one parameter", () => {
    expect(withNext("/login/email", HOME_PATH)).toBe("/login/email");
    const url = new URL(withNext("/login/email", "/join?code=ABC&x=1"), origin);
    expect(url.pathname).toBe("/login/email");
    expect([...url.searchParams]).toEqual([["next", "/join?code=ABC&x=1"]]);
  });
});

describe("safeReturnPath", () => {
  const id = "3f2b8c1e-5d4a-4f6b-9c7d-0a1b2c3d4e5f";

  test.each([
    "/",
    "/communities",
    `/communities/${id}`,
    `/communities/${id}/`,
    `/tournaments/${id}/edit`,
    "/join?code=ABC&x=1",
    `/communities/${id}/tournaments/new?d=2027-01-02&u=${id}&u=${id}#rules`,
    "/display-name?next=/join",
    "/login-help",
    "/communities?q=a//b",
    "/communities?url=https://other.test/",
    "/communities?q=%0A%2F%5C",
  ])("keeps a path inside the app: %j", (value) => {
    expect(safeReturnPath(value)).toBe(value);
  });

  test("returns the path as the URL parser reads it", () => {
    expect(safeReturnPath("/communities?n=新年 大会#結果")).toBe(
      `/communities?n=${encodeURIComponent("新年 大会")}#${encodeURIComponent("結果")}`,
    );
    expect(safeReturnPath("/commu\tni\nties")).toBe("/communities");
    expect(safeReturnPath("/profile/../join")).toBe("/join");
    expect(safeReturnPath("/communities\\x")).toBe("/communities/x");
  });

  test.each([
    "//other.test",
    "///other.test",
    "/\\other.test",
    "/\\/other.test",
    "/\\\\other.test",
    "\\\\other.test",
    "/\t/other.test",
    "/\n/other.test",
    "/\r/other.test",
    "/\t\\other.test",
    "\t//other.test",
    " //other.test",
    "//user@other.test",
    "/\\user:pass@other.test",
    "//other.test:8080/communities",
    "//[",
    "https://other.test",
    "https:other.test",
    "https:/communities",
    "javascript:alert(1)",
    "data:text/html,x",
    "other.test",
    "?next=/communities",
    "#top",
  ])("falls back when it is not a path of this app: %j", (value) => {
    expect(safeReturnPath(value)).toBe(HOME_PATH);
  });

  test.each([
    "/.//other.test",
    "/./\\other.test",
    "/..//other.test",
    "/x/..//other.test",
    "/%2e//other.test",
    "/communities//x",
    "/%2f/other.test",
    "/%2F%2Fother.test",
    "/%2fother.test",
    "/%5cother.test",
    "/%5C%5Cother.test",
    "/%09/other.test",
    "/%0d%0aother.test",
    "/\u0000other.test",
    "/%",
    "/%ff",
  ])("falls back when the path is ambiguous: %j", (value) => {
    expect(safeReturnPath(value)).toBe(HOME_PATH);
  });

  test.each([
    "/login",
    "/login/",
    "/login?auth=denied",
    "/%6cogin",
    "/x/../login",
    "/signup",
    "/login/email",
    "/signup#x",
    "/signup/email?next=/communities",
    "/auth",
    "/auth/callback",
    "/%61uth/callback",
  ])("falls back for the pages that handle login: %j", (value) => {
    expect(safeReturnPath(value)).toBe(HOME_PATH);
  });

  test.each([
    undefined,
    null,
    "",
    [[]],
    [["/profile", "/join"]],
    [["//other.test"]],
    1,
    {},
    new File([], "x"),
  ])("falls back when it is not one string: %j", (value) => {
    expect(safeReturnPath(value)).toBe(HOME_PATH);
  });

  test("falls back when it is longer than a URL can be", () => {
    const fits = `/join?code=${"a".repeat(14 * 1024 - 11)}`;
    expect(safeReturnPath(fits)).toBe(fits);
    expect(safeReturnPath(`${fits}a`)).toBe(HOME_PATH);
    // 符号にすると 1 文字が 9 文字になる
    expect(safeReturnPath(`/join?code=${"あ".repeat(2000)}`)).toBe(HOME_PATH);
    expect(safeReturnPath(`/${"x/../".repeat(1_000_000)}`)).toBe(HOME_PATH);
  });

  test("uses the given fallback", () => {
    expect(safeReturnPath("//other.test", "/join")).toBe("/join");
    expect(safeReturnPath(null, "/join")).toBe("/join");
    expect(safeReturnPath("/profile", "/join")).toBe("/profile");
  });
});
