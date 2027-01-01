import { expect, type Locator, type Page } from "@playwright/test";
import { e2eEmail, e2ePassword } from "./env";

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

// ログイン画面が開いているところから始める
export async function submitLogin(page: Page) {
  await page.getByLabel("メールアドレス").fill(e2eEmail());
  await page.getByLabel("パスワード").fill(e2ePassword());
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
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
