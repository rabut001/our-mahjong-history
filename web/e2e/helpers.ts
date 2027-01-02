import { expect, type Locator, type Page } from "@playwright/test";
import { e2eEmail } from "./env";
import { receiveCode } from "./mailpit";

export const headingTimeout = 20_000;

export function heading(page: Page, name: string | RegExp) {
  return page.getByRole("heading", { name, level: 1 });
}

export async function expectHeading(page: Page, name: string | RegExp) {
  await expect(heading(page, name)).toBeVisible({ timeout: headingTimeout });
}

export function sectionLink(page: Page, section: string, linkName: string) {
  return page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: section, exact: true }),
    })
    .getByRole("link", { name: linkName });
}

export function emailField(page: Page) {
  return page.getByLabel("メールアドレス");
}

export function codeField(page: Page) {
  // エラーの文もラベルの中に出るので、始まりだけを見る
  return page.getByLabel(/^コード/);
}

// アドレスを入れる画面から、コードを入れる画面まで進み、届いたコードを返す
export function requestCode(page: Page, email: string) {
  return receiveCode(email, async () => {
    await emailField(page).fill(email);
    await page.getByRole("button", { name: "コードを送る" }).click();
    await expect(
      page.getByText(`${email} に、8桁のコードを送りました。`),
    ).toBeVisible({ timeout: headingTimeout });
  });
}

// ログイン画面が開いているところから始める
export async function submitLogin(page: Page, email = e2eEmail()) {
  await page.getByRole("link", { name: "メールアドレスでログイン" }).click();
  await codeField(page).fill(await requestCode(page, email));
  await page.getByRole("button", { name: "ログインする" }).click();
}

export async function loginAsE2eUser(page: Page) {
  await page.goto("/login");
  await submitLogin(page);
  await expect(page).toHaveURL(/\/communities$/, { timeout: headingTimeout });
}

export async function openCommunity(page: Page, name: string) {
  await page.getByRole("link", { name: `${name}の詳細` }).click();
  await expectHeading(page, name);
}

// 保存の通信を止めている間に、ボタンが無効になることを確かめる
export async function submitExpectingDisabled(page: Page, button: Locator) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") {
      await held;
    }
    await route.continue();
  });
  try {
    await button.click();
    await expect(button).toBeDisabled();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
}

export async function goBack(page: Page) {
  await page.getByRole("link", { name: "戻る" }).click();
}
