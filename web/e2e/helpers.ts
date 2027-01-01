import {
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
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

/** ログインの Cookie の中身。長いと、名前に番号の付いたいくつかに分かれる */
export async function readSession(context: BrowserContext) {
  const value = (await context.cookies())
    .filter(({ name }) => /^omh-auth(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cookie) => cookie.value)
    .join("");
  return {
    value,
    session: JSON.parse(
      Buffer.from(value.replace(/^base64-/, ""), "base64url").toString(),
    ),
  };
}

/** ログイン中のブラウザのトークンで、今もデータ API が使えるかを見る関数を返す */
export async function dataApiCheck(page: Page) {
  const { session } = await readSession(page.context());
  return async function expectToken(state: "使える" | "使えない") {
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_own_profile`,
      {
        method: "POST",
        headers: {
          apikey: key,
          authorization: `Bearer ${session.access_token}`,
          "content-type": "application/json",
        },
        body: "{}",
      },
    );
    const body = await response.json();
    if (state === "使える") {
      expect(response.status).toBe(200);
      expect(body).toHaveLength(1);
    } else {
      expect(response.status).toBe(401);
      expect(body.code).toBe("session_invalid");
    }
  };
}
