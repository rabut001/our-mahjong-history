import type { Page } from "@playwright/test";
import {
  dataApiCheck,
  expectHeading,
  loginAsE2eUser,
  readSession,
  submitLogin,
} from "./helpers";
import { expect, test } from "./test";

test.describe("ログアウトの範囲", () => {
  test.describe.configure({ timeout: 90_000 });

  test("E-34 ログアウトは、押した端末だけ", async ({ page, browser }) => {
    const pc = await browser.newPage();
    await loginAsE2eUser(page);
    await loginAsE2eUser(pc);
    const expectPhone = await dataApiCheck(page);
    const expectPc = await dataApiCheck(pc);
    await expectPhone("使える");

    await page.goto("/profile");
    await page.getByRole("button", { name: "ログアウト", exact: true }).click();
    await expectHeading(page, "ログイン");
    await expectPhone("使えない");
    await page.goto("/communities");
    await expectHeading(page, "ログイン");

    await expectPc("使える");
    await pc.goto("/profile");
    await expectHeading(pc, "プロフィール");
    await pc.getByRole("button", { name: "保存する" }).click();
    await expectHeading(pc, "俺たちの雀歴");
    await expectPc("使える");
    await pc.close();
  });

  test("E-35 すべての端末からログアウトは、押した端末も", async ({
    page,
    browser,
  }) => {
    const pc = await browser.newPage();
    const friend = await browser.newPage();
    await loginAsE2eUser(page);
    await loginAsE2eUser(pc);
    await friend.goto("/login");
    await submitLogin(friend, `e2e-friend-${Date.now()}@example.com`);
    await expectHeading(friend, "表示名の登録");
    const expectPhone = await dataApiCheck(page);
    const expectPc = await dataApiCheck(pc);
    const expectFriend = await dataApiCheck(friend);
    await pc.goto("/profile");

    await page.goto("/profile");
    const open = page.getByRole("button", {
      name: "すべての端末からログアウト",
    });
    const dialog = page.getByRole("dialog");
    const submit = dialog.getByRole("button", { name: "ログアウトする" });
    await open.click();
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).toBeHidden();

    await page.route("**/profile", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await open.click();
    await submit.click();
    await expect(
      dialog.getByText("通信できませんでした。電波の状態を確かめて"),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
    await expectPhone("使える");
    await expectPc("使える");

    await submit.click();
    await expectHeading(page, "ログイン");
    await expectPhone("使えない");
    await expectPc("使えない");
    await page.goto("/communities");
    await expectHeading(page, "ログイン");
    await pc.reload();
    await expectHeading(pc, "ログイン");

    await expectFriend("使える");
    await friend.reload();
    await expectHeading(friend, "表示名の登録");
    await pc.close();
    await friend.close();
  });

  test("E-37 ログインが終わった後に、開いたままの画面のボタンを押す", async ({
    page,
    context,
  }) => {
    const button = (on: Page, name: string) =>
      on.getByRole("button", { name, exact: true });
    const cases = [
      {
        path: "/profile",
        press: (on: Page) => button(on, "保存する").click(),
      },
      {
        path: "/profile",
        press: (on: Page) => button(on, "ログアウト").click(),
        noReturn: true,
      },
      {
        path: "/profile",
        press: async (on: Page) => {
          await button(on, "すべての端末からログアウト").click();
          await button(on, "ログアウトする").click();
        },
      },
      {
        path: "/communities/new?from=x",
        press: async (on: Page) => {
          await on.getByRole("textbox").first().fill("金曜");
          await button(on, "作成する").click();
        },
      },
    ];

    // 先読みの返事が、押す前に Cookie を消すことがある（docs/e2e-cases.md の E-37）
    await context.route(/[?&]_rsc=/, (route) =>
      route.request().headers()["next-router-prefetch"]
        ? route.abort()
        : route.fallback(),
    );

    await loginAsE2eUser(page);
    const { session } = await readSession(context);
    const cookies = await context.cookies();
    const opened = [];
    for (const withCookie of [true, false]) {
      for (const { path, press, noReturn } of cases) {
        const tab = await context.newPage();
        await tab.goto(path);
        await expectHeading(tab, /プロフィール|麻雀グループを作成/);
        const next = noReturn && withCookie ? null : path;
        opened.push({ tab, press, next, withCookie });
      }
    }

    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/logout?scope=local`,
      {
        method: "POST",
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          authorization: `Bearer ${session.access_token}`,
        },
      },
    );
    expect(response.status).toBe(204);

    for (const { tab, press, next, withCookie } of opened) {
      await context.clearCookies();
      if (withCookie) {
        await context.addCookies(cookies);
      }
      const [request] = await Promise.all([
        tab.waitForRequest((sent) => sent.method() === "POST"),
        press(tab),
      ]);
      const { cookie = "" } = await request.allHeaders();
      expect(cookie.includes("omh-auth")).toBe(withCookie);
      await expectHeading(tab, "ログイン");
      expect(new URL(tab.url()).pathname).toBe("/login");
      expect(new URL(tab.url()).searchParams.get("next")).toBe(next);
      expect(await context.cookies()).toEqual([]);
    }

    const last = opened.at(-1)!.tab;
    await submitLogin(last);
    await expectHeading(last, "麻雀グループを作成");
    await expect(last).toHaveURL("/communities/new?from=x");
  });
});
