import { e2eCommunityName } from "./env";
import {
  expectHeading,
  loginAsE2eUser,
  openCommunity,
  sectionLink,
} from "./helpers";
import { expect, test } from "./test";

test("E-40 開催日の欄を押すと、日付の選択を開く", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  await loginAsE2eUser(page);
  await openCommunity(page, e2eCommunityName());
  await sectionLink(page, "大会", "追加").click();
  await expectHeading(page, "大会を作成");
  const heldOn = page.getByRole("textbox", { name: "開催日", exact: true });
  const before = await heldOn.inputValue();

  // ブラウザが出すカレンダーは画面の外にあり、テストからは見えない。呼んだ回数で見る
  const opened = await page.evaluateHandle(() => {
    const calls: string[] = [];
    HTMLInputElement.prototype.showPicker = function () {
      calls.push(this.name);
    };
    return calls;
  });
  await heldOn.click();
  expect(await opened.jsonValue()).toEqual(["heldOn"]);

  await opened.evaluate((calls) => {
    HTMLInputElement.prototype.showPicker = function () {
      calls.push(this.name);
      throw new DOMException("断られた", "NotAllowedError");
    };
  });
  await heldOn.click();
  expect(await opened.jsonValue()).toEqual(["heldOn", "heldOn"]);

  await page.evaluate(() => {
    Reflect.deleteProperty(HTMLInputElement.prototype, "showPicker");
  });
  await heldOn.click();

  expect(errors).toEqual([]);
  await expect(heldOn).toHaveValue(before);
});
