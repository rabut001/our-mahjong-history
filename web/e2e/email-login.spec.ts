import type { Page } from "@playwright/test";
import { e2eEmail } from "./env";
import {
  codeField,
  dataApiCheck,
  emailField,
  expectHeading,
  headingTimeout,
  loginAsE2eUser,
  requestCode,
  submitLogin,
} from "./helpers";
import { receiveCode } from "./mailpit";
import { expect, test } from "./test";

const stamp = Date.now();
const newEmail = (name: string) => `e2e-${name}-${stamp}@example.com`;

// 要求の URL と Referer を集める
function watchUrls(page: Page) {
  const seen: string[] = [];
  page.on("request", (request) => {
    seen.push(request.url(), request.headers()["referer"] ?? "");
  });
  return () => seen.map((url) => decodeURIComponent(url)).join("\n");
}

async function verify(page: Page, code: string) {
  await codeField(page).fill(code);
  await page.getByRole("button", { name: /^(ログイン|登録)する$/ }).click();
}

test.describe("メールのコードでのログイン", () => {
  test.describe.configure({ timeout: 90_000 });

  test("E-26 初めての人は、表示名を決めてから使い始める", async ({ page }) => {
    const email = newEmail("signup");
    const urls = watchUrls(page);

    await page.goto("/signup");
    await page.getByRole("link", { name: "メールアドレスで登録" }).click();
    const code = await requestCode(page, email);
    await expectHeading(page, "登録");
    await verify(page, code);
    await expectHeading(page, "表示名の登録");
    await expect(page.getByText("はじめての登録です。")).toBeVisible();

    for (const path of [
      "/communities",
      "/profile",
      "/join",
      "/communities/new",
      "/help/community",
    ]) {
      await page.goto(path);
      await expectHeading(page, "表示名の登録");
      await expect(page).toHaveURL("/display-name");
    }

    const name = page.getByLabel("表示名");
    const submit = page.getByRole("button", { name: "登録する" });
    await submit.click();
    await expect(page.getByText("表示名を入力してください。")).toBeVisible();
    const maxName = `${stamp}${"😀".repeat(50 - String(stamp).length)}`;
    await name.fill(`${maxName}あ`);
    await submit.click();
    await expect(
      page.getByText("表示名は50文字までで入力してください（今は51文字）。"),
    ).toBeVisible();
    await name.fill(maxName);
    await submit.click();
    await expectHeading(page, "俺たちの雀歴");
    await expect(page).toHaveURL("/communities");
    await expect(page.getByText(maxName, { exact: true })).toBeVisible();

    await page.goto("/display-name");
    await expectHeading(page, "俺たちの雀歴");

    await page.getByRole("link", { name: "編集" }).click();
    await page.getByRole("button", { name: "ログアウト", exact: true }).click();
    await expectHeading(page, "ログイン");
    await submitLogin(page, email);
    await expectHeading(page, "俺たちの雀歴");
    await expect(page.getByText(maxName, { exact: true })).toBeVisible();

    expect(urls()).toContain("/signup/email");
    expect(urls()).not.toContain(email);
    expect(urls()).not.toContain(code);
  });

  test("E-27 画面を閉じても、コードを入れて続けられる", async ({
    page,
    browser,
  }) => {
    const email = newEmail("resume");
    await page.goto("/join?code=ABC");
    await expectHeading(page, "ログイン");
    await page.getByRole("link", { name: "メールアドレスでログイン" }).click();
    const code = await requestCode(page, email);
    await page.close();

    const other = await browser.newPage();
    await other.goto("/join?code=ABC");
    await expectHeading(other, "ログイン");
    await other.getByRole("link", { name: "メールアドレスでログイン" }).click();
    await other
      .getByRole("button", { name: "コードを受け取っている方" })
      .click();
    await expect(codeField(other)).toBeVisible();
    await emailField(other).fill(email);
    await verify(other, code);
    await expectHeading(other, "表示名の登録");

    const expectToken = await dataApiCheck(other);
    await expectToken("使える");
    await other.getByRole("button", { name: "戻る", exact: true }).click();
    await expectHeading(other, "ログイン");
    await expectToken("使えない");
    await other.goto("/join?code=ABC");
    await expectHeading(other, "ログイン");
    await submitLogin(other, email);
    await expectHeading(other, "表示名の登録");
    await other.getByLabel("表示名").fill("続きから");
    await other.getByRole("button", { name: "登録する" }).click();
    await expectHeading(other, "招待コードで参加");
    await expect(other).toHaveURL("/join?code=ABC");
    await other.close();
  });

  test("E-28 だめなときに、理由と次の操作が分かる", async ({ page }) => {
    const email = newEmail("errors");
    const main = page.getByRole("main");
    const urls = watchUrls(page);

    await page.goto("/login/email");
    await page.getByRole("button", { name: "コードを送る" }).click();
    await expect(
      page.getByText("メールアドレスを入力してください。"),
    ).toBeVisible();
    await emailField(page).fill("taro@example");
    await page.getByRole("button", { name: "コードを送る" }).click();
    await expect(
      page.getByText("メールアドレスの形を確かめてください。"),
    ).toBeVisible();
    await expect(emailField(page)).toHaveValue("taro@example");

    await requestCode(page, e2eEmail());
    const registered = (await main.innerText()).replace(e2eEmail(), "…");
    await page.getByRole("button", { name: "戻る", exact: true }).click();
    await expect(emailField(page)).toHaveValue(e2eEmail());
    const first = await requestCode(page, email);
    expect((await main.innerText()).replace(email, "…")).toBe(registered);

    await verify(page, first.slice(1));
    await expect(
      page.getByText("メールに届いた8桁の数字を入力してください。"),
    ).toBeVisible();
    await expect(codeField(page)).toHaveValue(first.slice(1));

    const refused = page.getByText("コードが違うか、期限が切れています。");
    const wrong = first.replace(/\d$/, (d) => String((Number(d) + 1) % 10));
    await verify(page, wrong);
    await expect(refused).toBeVisible();

    const resend = page.getByRole("button", { name: "コードをもう一度送る" });
    const sentAgain = page.getByText(
      "新しいコードを送りました。新しく届いたコードを入力してください。",
    );
    const second = await receiveCode(email, async () => {
      await resend.click();
      await expect(sentAgain).toBeVisible({ timeout: headingTimeout });
    });
    await resend.click();
    await expect(
      page.getByText("続けて送ることはできません。1分ほど待ってから"),
    ).toBeVisible();

    await verify(page, first);
    await expect(refused).toBeVisible();

    await page.route("**/login/email*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await verify(page, second);
    await expect(
      page.getByText("通信できませんでした。電波の状態を確かめて"),
    ).toBeVisible();
    await expect(codeField(page)).toHaveValue(second);
    await page.unrouteAll({ behavior: "wait" });

    await page.route("**/login/email*", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 429, body: "Too Many Requests" })
        : route.continue(),
    );
    await verify(page, second);
    await expect(
      page.getByText("何度も続くときは、10分ほど待ってからにしてください。"),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });

    await page.getByRole("button", { name: "ログインする" }).click();
    await expectHeading(page, "表示名の登録");
    expect(urls()).not.toContain("cloudflare");
  });

  test("E-29 JavaScript の読み込み前に送っても、アドレスが URL に出ない", async ({
    page,
  }) => {
    const email = newEmail("early");
    const urls = watchUrls(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await held;
      await route.continue();
    });
    try {
      await page.goto("/login/email", { waitUntil: "commit" });
      await emailField(page).fill(email);
      await page.getByRole("button", { name: "コードを送る" }).click();
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
    await expect(
      page.getByText(`${email} に、8桁のコードを送りました。`),
    ).toBeVisible({ timeout: headingTimeout });
    await expect(page).toHaveURL("/login/email");
    expect(urls()).not.toContain(email);
  });

  test("E-30 ほかのタブでログインした後は、送ると先へ進む", async ({
    page,
    context,
  }) => {
    await page.goto("/join?code=ABC");
    await expectHeading(page, "ログイン");
    await page.getByRole("link", { name: "メールアドレスでログイン" }).click();
    await emailField(page).fill(e2eEmail());

    const codePage = await context.newPage();
    await codePage.goto("/login/email");
    await codePage
      .getByRole("button", { name: "コードを受け取っている方" })
      .click();
    await expect(codeField(codePage)).toBeVisible();
    await emailField(codePage).fill(e2eEmail());
    await codeField(codePage).fill("00000000");

    await loginAsE2eUser(await context.newPage());

    await page.getByRole("button", { name: "コードを送る" }).click();
    await expectHeading(page, "招待コードで参加");
    await expect(page).toHaveURL("/join?code=ABC");

    await codePage.getByRole("button", { name: "ログインする" }).click();
    await expectHeading(codePage, "俺たちの雀歴");
    await expect(codePage).toHaveURL("/communities");
  });
});
