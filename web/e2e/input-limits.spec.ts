import { expect, test } from "@playwright/test";
import { expectHeading, loginAsE2eUser } from "./helpers";

test("E-19 長さの上限を知らせ、上限ちょうどは保存できる", async ({ page }) => {
  await loginAsE2eUser(page);
  await page.goto("/communities/new");
  await expectHeading(page, "麻雀グループを作成");
  const name = page.getByLabel("麻雀グループ名");
  const comment = page.getByLabel("コメント");
  const submit = page.getByRole("button", { name: "作成する" });

  // 絵文字も改行も 1 文字。String の length や、送信のときの CRLF で数えると上限を超える
  const stamp = String(Date.now());
  const maxName = `${stamp}${"😀".repeat(50 - stamp.length)}`;
  const maxComment = `${"😀\n".repeat(499)}あ😀`;

  await name.fill(`${maxName}あ`);
  await comment.fill(`${maxComment}あ`);
  await submit.click();
  await expect(
    page.getByText(
      "麻雀グループ名は50文字までで入力してください（今は51文字）。",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "コメントは1,000文字までで入力してください（今は1,001文字）。",
    ),
  ).toBeVisible();
  await expect(name).toHaveValue(`${maxName}あ`);
  await expect(comment).toHaveValue(`${maxComment}あ`);

  await name.fill(maxName);
  await comment.fill(maxComment);
  await submit.click();
  await expectHeading(page, maxName);
  await page.getByRole("link", { name: "編集" }).click();
  await expectHeading(page, "麻雀グループを編集");
  await expect(name).toHaveValue(maxName);
  await expect(comment).toHaveValue(maxComment);
});
