import { expect, test } from "@playwright/test";
import { e2eDisplayName, e2eEmail, e2ePassword } from "./env";
import { expectHeading, headingTimeout, submitLogin } from "./helpers";

test("E-01 未ログインはログインへ", async ({ page }) => {
  await page.goto("/communities");
  await expect(page).toHaveURL(/\/login/);
  await expectHeading(page, "ログイン");
  await expect(page.getByLabel("メールアドレス")).toBeVisible();
});

test("E-02 アカウント作成を表示する", async ({ page }) => {
  await page.goto("/signup");
  await expectHeading(page, "アカウント作成");
  await page.getByRole("button", { name: "メールアドレスで登録" }).click();
  await expectHeading(page, "アカウント作成");
  await expect(page.getByLabel("表示名")).toBeVisible();
  await expect(page.getByLabel("メールアドレス")).toBeVisible();
  await expect(page.getByLabel("パスワード", { exact: true })).toBeVisible();
  await expect(page.getByLabel("パスワード（確認）")).toBeVisible();
  await expect(page.getByRole("button", { name: "登録する" })).toBeVisible();
});

test("E-03 ログインできる、トップが見える", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("メールアドレス").fill(e2eEmail());
  await page.getByLabel("パスワード").fill(e2ePassword());
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/communities$/, { timeout: 20_000 });
  await expectHeading(page, "俺たちの雀歴");
  await expect(page.getByText(e2eDisplayName(), { exact: true })).toBeVisible();
});

test("E-04 パスワードを忘れたを表示する", async ({ page }) => {
  await page.goto("/forgot-password");
  await expectHeading(page, "パスワードを忘れた");
  await expect(page.getByLabel("メールアドレス")).toBeVisible();
  await expect(page.getByRole("button", { name: "送信する" })).toBeVisible();
});

test("E-05 再設定メール送信後を表示する", async ({ page }) => {
  await page.goto("/forgot-password/sent");
  await expectHeading(page, "パスワードを忘れた");
});

test("E-06 パスワードの再設定を表示する", async ({ page }) => {
  await page.goto("/reset-password");
  await expectHeading(page, "パスワードの再設定");
  await expect(page.getByRole("button", { name: "変更する" })).toBeVisible();
});

test("E-07 callback 失敗はログインにメッセージ", async ({ page }) => {
  await page.goto("/login?auth=denied");
  await expectHeading(page, "ログイン");
  await expect(
    page.getByText("ログインがキャンセルされました。"),
  ).toBeVisible();

  await page.getByLabel("メールアドレス").fill(e2eEmail());
  await page.getByLabel("パスワード").fill(e2ePassword());
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/communities$/, { timeout: 20_000 });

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
  expect(html).toMatch(/<input[^>]*type="email"/);
  expect(html).toMatch(/<button[^>]*>Googleでログイン<\/button>/);
  expect(html).toMatch(/<button[^>]*>LINEでログイン<\/button>/);
});

test("E-09 アカウント作成の HTML にボタンが入る", async ({ request }) => {
  const response = await request.get("/signup");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toMatch(/<button[^>]*>Googleで登録<\/button>/);
  expect(html).toMatch(/<button[^>]*>LINEで登録<\/button>/);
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
    { path: "/auth/callback", status: 200, type: "text/html" },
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
      `${type}; charset=utf-8`,
    );
  }
});
