import { expect, test } from "@playwright/test";
import { dataApiCheck, expectHeading, loginAsE2eUser } from "./helpers";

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
});
