import type { Page } from "@playwright/test";
import { e2eDisplayName, e2eEmail } from "./env";
import {
  codeField,
  emailField,
  expectHeading,
  goBack,
  headingTimeout,
  readSession,
  requestCode,
  submitLogin,
} from "./helpers";
import { expect, test } from "./test";

const SESSION_COOKIE = "omh-auth";

// ログイン中のブラウザのトークンを、URL のハッシュの形にする
async function sessionHash(page: Page) {
  const { session } = await readSession(page.context());
  return new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: "3600",
    token_type: "bearer",
  });
}

test("E-01 未ログインはログインへ", async ({ page }) => {
  await page.goto("/communities");
  await expect(page).toHaveURL(/\/login/);
  await expectHeading(page, "ログイン");
  await expect(
    page.getByRole("link", { name: "メールアドレスでログイン" }),
  ).toBeVisible();
});

test("E-02 アカウント作成を表示する", async ({ page }) => {
  await page.goto("/signup");
  await expectHeading(page, "登録");
  await page.getByRole("link", { name: "メールアドレスで登録" }).click();
  await expect(emailField(page)).toBeVisible();
  await expectHeading(page, "登録");
  await expect(
    page.getByRole("button", { name: "コードを送る" }),
  ).toBeVisible();
  await goBack(page);
  await expect(
    page.getByRole("link", { name: "メールアドレスで登録" }),
  ).toBeVisible();
});

test("E-03 ログインできる、トップが見える", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "メールアドレスでログイン" }).click();
  const code = await requestCode(page, e2eEmail());
  const fullWidth = [...code].map((digit) =>
    String.fromCodePoint(digit.codePointAt(0)! + 0xfee0),
  );
  await codeField(page).fill(
    ` ${fullWidth.slice(0, 4).join("")}　${fullWidth.slice(4).join("")}`,
  );
  await page.getByRole("button", { name: "ログインする" }).click();
  await expectHeading(page, "俺たちの雀歴");
  await expect(page).toHaveURL("/communities");
  await expect(page.getByText(e2eDisplayName(), { exact: true })).toBeVisible();
});

test("E-07 callback 失敗はログインにメッセージ", async ({ page, browser }) => {
  await page.goto("/login?auth=denied");
  await expectHeading(page, "ログイン");
  await expect(
    page.getByText("ログインがキャンセルされました。"),
  ).toBeVisible();

  await submitLogin(page);
  await expect(page).toHaveURL(/\/communities$/, { timeout: 20_000 });

  const other = await browser.newPage();
  await other.goto(`/auth/callback#${await sessionHash(page)}`);
  await expectHeading(other, "ログイン");
  await expect(
    other.getByText("この方法ではログインできませんでした。"),
  ).toBeVisible();
  await other.goto("/communities");
  await expectHeading(other, "ログイン");
  await other.close();

  await page.goto("/login?auth=denied");
  await expect(page).toHaveURL(/\/login/);
  await expectHeading(page, "ログイン");
  await expect(
    page.getByText("ログインがキャンセルされました。"),
  ).toBeVisible();
});

test("E-08 ログインの HTML にフォームが入る", async ({ request }) => {
  const response = await request.get("/login");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toMatch(/<button[^>]*>Googleでログイン<\/button>/);
  expect(html).toMatch(/<button[^>]*>LINEでログイン<\/button>/);
  expect(html).toMatch(/<a[^>]*>メールアドレスでログイン<\/a>/);
});

test("E-09 アカウント作成の HTML にボタンが入る", async ({ request }) => {
  const response = await request.get("/signup");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toMatch(/<button[^>]*>Googleで登録<\/button>/);
  expect(html).toMatch(/<button[^>]*>LINEで登録<\/button>/);
  expect(html).toMatch(/<a[^>]*>メールアドレスで登録<\/a>/);
});

test("E-20 ログインの後はアプリの中の戻り先へ", async ({ page, context }) => {
  await page.goto("/join?code=ABC");
  await expectHeading(page, "ログイン");
  await submitLogin(page);
  await expect(page).toHaveURL("/join?code=ABC", {
    timeout: headingTimeout,
  });
  await expectHeading(page, "招待コードで参加");

  for (const query of [
    `next=${encodeURIComponent("/\\other.invalid/")}`,
    "next=/profile&next=/join",
  ]) {
    await context.clearCookies();
    await page.goto(`/login?${query}`);
    await expectHeading(page, "ログイン");
    await submitLogin(page);
    await expectHeading(page, "俺たちの雀歴");
    await expect(page).toHaveURL("/communities");
  }

  await context.clearCookies();
  await page.goto("/login?next=/_next/static/none.js");
  await expectHeading(page, "ログイン");
  await submitLogin(page);
  await expect(page).toHaveURL("/_next/static/none.js", {
    timeout: headingTimeout,
  });
  await expect(page.getByText("Not Found")).toBeVisible();
});

test("E-22 応答に種類と文字コードが付く", async ({ request }) => {
  const cases = [
    { path: "/communities", status: 307, type: "text/plain" },
    {
      path: "/login",
      headers: { RSC: "1" },
      status: 200,
      type: "text/x-component",
    },
    // 本文が無いので、種類も無い
    { path: "/auth/callback", status: 307 },
    {
      path: "/_next/image?url=%2Ficon.png&w=64&q=75",
      status: 404,
      type: "text/html",
    },
  ];
  for (const { path, headers, status, type } of cases) {
    const response = await request.get(path, {
      headers,
      // RSC は、Next.js が一度だけ、値の付いた URL へ移す
      maxRedirects: headers ? 1 : 0,
    });
    expect(response.status(), path).toBe(status);
    expect(response.headers()["content-type"], path).toBe(
      type && `${type}; charset=utf-8`,
    );
  }
});

test("E-31 Server Action は、画面ではないパスでもログインが要る", async ({
  request,
}) => {
  const id = "0".repeat(42);
  const forms = [
    { headers: { "Next-Action": id } },
    { multipart: { [`$ACTION_ID_${id}`]: "" } },
  ];
  for (const path of [
    "/none.svg",
    "/favicon.ico",
    "/_next/image",
    "/_next/static/none.js",
  ]) {
    for (const form of forms) {
      const response = await request.post(path, { ...form, maxRedirects: 0 });
      const isForm = "multipart" in form;
      expect(response.status(), path).toBe(isForm ? 307 : 401);
      expect(
        response.headers()[isForm ? "location" : "x-action-redirect"],
        path,
      ).toMatch(/^(http:\/\/localhost:\d+)?\/login\?next=/);
    }
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
  }

  // 戻り先は、入口が URL から決める。要求に付いた値は使わない
  for (const path of ["/communities/x", "/communities/x.png"]) {
    const response = await request.get(path, {
      headers: { "x-omh-return-path": "/profile" },
      maxRedirects: 0,
    });
    expect(response.status(), path).toBe(307);
    const location = new URL(response.headers().location, "http://localhost");
    expect(location.pathname, path).toBe("/login");
    expect(location.searchParams.get("next"), path).toBe(path);
  }
});

test("E-36 守りのヘッダーが付く", async ({
  page,
  context,
  request,
  baseURL,
  violations,
}) => {
  const html = await (await request.get("/login")).text();
  const script = /\/_next\/static\/[^"]+\.js/.exec(html)?.[0];
  expect(script).toBeTruthy();
  const cases: {
    path: string;
    headers?: Record<string, string>;
    status: number;
  }[] = [
    { path: "/login", status: 200 },
    { path: "/login", headers: { RSC: "1" }, status: 200 },
    { path: "/communities", status: 307 },
    { path: "/auth/callback", status: 307 },
    { path: script!, status: 200 },
    { path: "/none.svg", status: 404 },
    { path: "/_next/static/none.js", status: 404 },
  ];
  const expectHeaders = (actual: Record<string, string>, name: string) => {
    expect(actual["x-content-type-options"], name).toBe("nosniff");
    expect(actual["referrer-policy"], name).toBe(
      "strict-origin-when-cross-origin",
    );
    const enforced = actual["content-security-policy"];
    expect(enforced, name).toContain("frame-ancestors 'none'");
    expect(
      actual["content-security-policy-report-only"] ?? enforced,
      name,
    ).toContain("default-src 'self'");
  };
  for (const { path, headers, status } of cases) {
    const response = await request.get(path, {
      headers,
      maxRedirects: headers ? 1 : 0,
    });
    expect(response.status(), path).toBe(status);
    expectHeaders(response.headers(), path);
  }

  await page.goto("/login");
  await expectHeading(page, "ログイン");
  await page.evaluate(() => {
    const image = document.createElement("img");
    image.src = "https://example.com/icon.png";
    document.body.append(image);
  });
  await expect.poll(() => violations.join()).toContain("img-src");
  violations.length = 0;

  await page.route("**/auth/v1/authorize?*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>authorize</h1>" }),
  );
  const action = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Googleでログイン" }).click();
  expectHeaders((await action).headers(), "Server Action");
  await page.waitForURL("**/auth/v1/authorize?*");

  // 外のサイトから手元のサーバーへの通信は、許さないと、ヘッダーを見る前に止まる
  await context.grantPermissions(["local-network-access"]);
  await page.route("https://example.com/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<iframe src="${baseURL}/login"></iframe>`,
    }),
  );
  await page.goto("https://example.com/");
  await expect.poll(() => violations.join()).toContain("frame-ancestors");
  await expect(
    page.frameLocator("iframe").getByRole("heading", { name: "ログイン" }),
  ).toHaveCount(0);
  violations.length = 0;
});

test("E-32 Google と LINE のログインを始める", async ({ page, baseURL }) => {
  // ローカルの Auth には Google と LINE が無いので、移動の先は差し替える
  await page.route("**/auth/v1/authorize?*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>authorize</h1>" }),
  );
  await page.goto("/join?code=ABC");
  const google = page.getByRole("button", { name: "Googleでログイン" });
  const line = page.getByRole("button", { name: "LINEでログイン" });
  const challenges = new Set<string | null>();
  for (const { button, provider, autoLogin } of [
    { button: google, provider: "google", autoLogin: null },
    { button: line, provider: "custom:line", autoLogin: "true" },
  ]) {
    await button.click();
    await page.waitForURL("**/auth/v1/authorize?*");
    const query = new URL(page.url()).searchParams;
    expect(query.get("provider")).toBe(provider);
    expect(query.get("disable_ios_auto_login")).toBe(autoLogin);
    expect(query.get("code_challenge_method")).toBe("s256");
    expect(query.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    challenges.add(query.get("code_challenge"));
    const returnUrl = new URL(query.get("redirect_to")!);
    expect(returnUrl.origin + returnUrl.pathname).toBe(
      `${baseURL}/auth/callback`,
    );
    expect([...returnUrl.searchParams]).toEqual([["next", "/join?code=ABC"]]);
    await page.goBack();
    await expectHeading(page, "ログイン");
    await expect(google).toBeEnabled();
    await expect(line).toBeEnabled();
  }
  expect(challenges.size).toBe(2);

  await page.route("**/login?*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await google.click();
  await expect(
    page.getByText("通信できませんでした。電波の状態を確かめて"),
  ).toBeVisible();

  await page.goto("/signup");
  await page.getByRole("button", { name: "Googleで登録" }).click();
  await page.waitForURL("**/auth/v1/authorize?*");
  await page.goto("/auth/callback?error=access_denied");
  await expectHeading(page, "登録");
  await expect(page.getByText("登録がキャンセルされました。")).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.map(({ name }) => name)).toEqual([
    `${SESSION_COOKIE}-code-verifier`,
  ]);
});

test("E-33 Cookie はスクリプトから読めず、前の名前のものは消える", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const attemptCookies = [`${SESSION_COOKIE}-code-verifier`, "omh-oauth-from"];
  async function expectCookies(names: string[]) {
    const cookies = await context.cookies();
    expect(cookies.map(({ name }) => name).sort()).toEqual(names.sort());
    for (const cookie of cookies) {
      expect(cookie, cookie.name).toMatchObject({
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
      });
      if (attemptCookies.includes(cookie.name)) {
        expect(cookie.expires, cookie.name).toBeLessThanOrEqual(
          Date.now() / 1000 + 600,
        );
      }
    }
    expect(await page.evaluate(() => document.cookie)).toBe("");
  }

  await page.route("**/auth/v1/authorize?*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>authorize</h1>" }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Googleでログイン" }).click();
  await page.waitForURL("**/auth/v1/authorize?*");
  await page.goBack();
  await expectHeading(page, "ログイン");
  await expectCookies(attemptCookies);

  await page.getByRole("link", { name: "メールアドレスでログイン" }).click();
  const code = await requestCode(page, e2eEmail());
  await expectCookies(attemptCookies);
  await codeField(page).fill(code);
  await page.getByRole("button", { name: "ログインする" }).click();
  await expectHeading(page, "俺たちの雀歴");
  await expectCookies([...attemptCookies, SESSION_COOKIE]);
  const { value, session } = await readSession(context);
  expect(Object.keys(session).sort()).toEqual([
    "access_token",
    "expires_at",
    "expires_in",
    "refresh_token",
    "token_type",
  ]);

  const oldNames = [
    "sb-127-auth-token",
    "sb-127-auth-token.0",
    "sb-127-auth-token-code-verifier",
    "sb-127-auth-token-flows-code-verifier",
    "omh_oauth_from",
  ];
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  for (const { path, message } of [
    { path: "/communities", message: "" },
    {
      path: "/auth/callback?code=x",
      message: "この方法ではログインできませんでした。",
    },
  ]) {
    await other.addCookies(
      oldNames.map((name) => ({ name, value, url: baseURL })),
    );
    await otherPage.goto(path);
    await expectHeading(otherPage, "ログイン");
    await expect(otherPage.locator("form p")).toHaveText(
      message ? [message] : [],
    );
    expect(await other.cookies()).toEqual([]);
  }
  await other.close();

  await page.goto("/profile");
  await page.getByRole("button", { name: "ログアウト", exact: true }).click();
  await expectHeading(page, "ログイン");
  await expectCookies(["omh-oauth-from"]);
});
