import { expect, test } from "@playwright/test";
import {
  dataApiCheck,
  expectHeading,
  loginAsE2eUser,
  submitLogin,
} from "./helpers";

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

  test("E-35 ほかの端末もログアウトは、押した端末のほか", async ({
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
    const open = page.getByRole("button", { name: "ほかの端末もログアウト" });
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
    await expectPc("使える");

    await submit.click();
    await expect(
      page.getByText("ほかの端末をログアウトしました。"),
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expectPc("使えない");
    await pc.reload();
    await expectHeading(pc, "ログイン");

    await expectPhone("使える");
    await page.goto("/communities");
    await expectHeading(page, "俺たちの雀歴");
    await expectFriend("使える");
    await friend.reload();
    await expectHeading(friend, "表示名の登録");
    await pc.close();
    await friend.close();
  });
});
