import { e2eDisplayName } from "./env";
import {
  expectHeading,
  goBack,
  headingTimeout,
  loginAsE2eUser,
  openCommunity,
  sectionLink,
  submitExpectingDisabled,
} from "./helpers";
import { expect, test } from "./test";

const stamp = Date.now();
const communityName = `e2eグループ ${stamp}`;
const ruleName = `e2eルール ${stamp}`;
const tournamentName = `e2e大会 ${stamp}`;
const guests = ["ゲスト南", "ゲスト西", "ゲスト北"] as const;
const adjustmentTitle = "席順";
const manualTitle = "役満";

test.describe.serial("E-12〜E-18 麻雀グループから試合まで", () => {
  test.describe.configure({ timeout: 90_000 });

  test("E-12 麻雀グループを作成し編集を開く", async ({ page }) => {
    await loginAsE2eUser(page);
    await page.getByRole("link", { name: "追加" }).click();
    await expectHeading(page, "麻雀グループを作成");
    await page.getByLabel("麻雀グループ名").fill(communityName);
    await page.getByRole("button", { name: "作成する" }).click();
    await expectHeading(page, communityName);
    await page.getByRole("link", { name: "編集" }).click();
    await expectHeading(page, "麻雀グループを編集");
  });

  test("E-13 既定ルールを追加し編集を開く", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await sectionLink(page, "ルール", "追加").click();
    await expectHeading(page, "ルールを追加");
    await page.getByLabel("表示名").fill(ruleName);
    await submitExpectingDisabled(
      page,
      page.getByRole("button", { name: "追加する" }),
    );
    await expectHeading(page, communityName);
    await expect(page.getByText(ruleName, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: `${ruleName}の詳細` }).click();
    await expectHeading(page, "ルールを編集");
  });

  test("E-14 招待コードを発行し、再発行する", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await sectionLink(page, "メンバー", "招待").click();
    await expectHeading(page, "招待");
    await page.getByRole("button", { name: "発行する" }).click();
    const code = page.getByText(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    await expect(code).toBeVisible({ timeout: 20_000 });
    const issued = await code.innerText();
    await page.getByRole("button", { name: "再発行する" }).click();
    await expect(code).not.toHaveText(issued, { timeout: 20_000 });
    await expect(code).toBeVisible();
  });

  test("E-15 大会作成と作成中の子画面", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await sectionLink(page, "大会", "追加").click();
    await expectHeading(page, "大会を作成");
    await page.getByLabel("大会名").fill(tournamentName);

    await sectionLink(page, "参加者", "追加").click();
    await expectHeading(page, "参加者を追加");
    await goBack(page);
    await expectHeading(page, "大会を作成");

    await sectionLink(page, "ゲスト参加者", "追加").click();
    await expectHeading(page, "ゲスト参加者を追加");
    await goBack(page);
    await expectHeading(page, "大会を作成");

    await sectionLink(page, "ルール", "追加").click();
    await expectHeading(page, "ルールを追加");
    await page.getByRole("link", { name: "新規作成" }).click();
    // 選択とフォームは見出しが同じ。移り終わる前に「戻る」を押さないよう URL で待つ
    await expect(page).toHaveURL(/\/rules\/form(\?|$)/, {
      timeout: headingTimeout,
    });
    await expectHeading(page, "ルールを追加");
    await goBack(page);
    await expect(page).toHaveURL(/\/rules(\?|$)/, { timeout: headingTimeout });
    await expectHeading(page, "ルールを追加");
    await goBack(page);
    await expectHeading(page, "大会を作成");
    await page.getByLabel("大会名").fill(tournamentName);

    await page.getByRole("button", { name: "作成する" }).click();
    await expectHeading(page, tournamentName);
  });

  test("E-16 大会編集で参加者・ゲスト・ルール", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await page.getByRole("link", { name: `${tournamentName}の詳細` }).click();
    await expectHeading(page, tournamentName);
    await page.getByRole("link", { name: "編集" }).click();
    await expectHeading(page, "大会を編集");

    await sectionLink(page, "参加者", "追加").click();
    await expectHeading(page, "参加者を追加");
    await page.getByText(e2eDisplayName(), { exact: true }).click();
    await page.getByRole("button", { name: "追加する" }).click();
    await expectHeading(page, "大会を編集");
    await expect(
      page.getByText(e2eDisplayName(), { exact: true }),
    ).toBeVisible();

    for (const guest of guests) {
      await sectionLink(page, "ゲスト参加者", "追加").click();
      await expectHeading(page, "ゲスト参加者を追加");
      await page.getByLabel("表示名").fill(guest);
      await page.getByRole("button", { name: "追加する" }).click();
      await expectHeading(page, "大会を編集");
      await expect(page.getByText(guest, { exact: true })).toBeVisible();
    }

    await sectionLink(page, "ルール", "追加").click();
    await expectHeading(page, "ルールを追加");
    await page.getByRole("link", { name: "新規作成" }).click();
    // 選択とフォームは見出しが同じ。移り終わる前に「戻る」を押さないよう URL で待つ
    await expect(page).toHaveURL(/\/rules\/new\/form(\?|$)/, {
      timeout: headingTimeout,
    });
    await expectHeading(page, "ルールを追加");
    await goBack(page);
    await expect(page).toHaveURL(/\/rules\/new(\?|$)/, {
      timeout: headingTimeout,
    });
    await expectHeading(page, "ルールを追加");
    await goBack(page);
    await expectHeading(page, "大会を編集");

    await page.getByRole("link", { name: `${ruleName}の詳細` }).click();
    await expectHeading(page, "ルールを編集");
  });

  test("E-17 試合を追加し編集を開く", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await page.getByRole("link", { name: `${tournamentName}の詳細` }).click();
    await expectHeading(page, tournamentName);

    await sectionLink(page, "試合一覧", "追加").click();
    await expectHeading(page, "試合結果を追加");

    await page
      .getByLabel("東家の参加者")
      .selectOption({ label: e2eDisplayName() });
    await page.getByLabel("南家の参加者").selectOption({ label: "ゲスト南" });
    await page.getByLabel("西家の参加者").selectOption({ label: "ゲスト西" });
    await page.getByLabel("北家の参加者").selectOption({ label: "ゲスト北" });

    await page.getByLabel(`${e2eDisplayName()}の素点`).fill("35000");
    await page.getByLabel("ゲスト南の素点").fill("25000");
    await page.getByLabel("ゲスト西の素点").fill("25000");
    const northScore = page.getByLabel("ゲスト北の素点");
    await northScore.click();
    await northScore.pressSequentially("-5000");
    await expect(northScore).toHaveValue("-5000");
    await northScore.fill("15000");

    await submitExpectingDisabled(
      page,
      page.getByRole("button", { name: "追加する" }),
    );
    await expect(page).toHaveURL(/\/matches\//, { timeout: 20_000 });
    await expectHeading(page, "#1");
    await expect(
      page.getByText(e2eDisplayName(), { exact: true }),
    ).toBeVisible();

    await page.getByRole("link", { name: "修正" }).click();
    await expectHeading(page, "試合を編集");
    const editNorthScore = page.getByLabel("ゲスト北の素点");
    await editNorthScore.fill("");
    await editNorthScore.pressSequentially("-8000");
    await expect(editNorthScore).toHaveValue("-8000");
  });

  test("E-38 隠れたトビとタイトルの無い試合個別を保存しない", async ({
    page,
  }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await page.getByRole("link", { name: `${tournamentName}の詳細` }).click();
    await expectHeading(page, tournamentName);
    await sectionLink(page, "試合一覧", "追加").click();
    await expectHeading(page, "試合結果を追加");

    const players = [e2eDisplayName(), ...guests] as const;
    const [east, south, west, north] = players;
    const winds = ["東家", "南家", "西家", "北家"] as const;
    for (const [index, name] of players.entries()) {
      await page
        .getByLabel(`${winds[index]}の参加者`)
        .selectOption({ label: name });
    }
    async function fillScores(scores: number[]) {
      for (const [index, name] of players.entries()) {
        await page.getByLabel(`${name}の素点`).fill(String(scores[index]));
      }
    }
    // 見出しの後ろに、東南西北の順で並ぶ
    const northTotal = page
      .getByText("合計pt", { exact: true })
      .locator("xpath=following-sibling::p[4]");
    const tobi = page.getByLabel(`${north}のトビ`);

    await fillScores([40000, 30000, 30000, 0]);
    await tobi.fill("-10");
    await expect(northTotal).toHaveText("-70.0");
    await fillScores([35000, 25000, 25000, 15000]);
    await expect(tobi).toHaveCount(0);
    await expect(northTotal).toHaveText("-45.0");

    const title = (row: number) =>
      page.getByLabel(`試合個別pt${row}のタイトル`);
    await page.getByRole("button", { name: "行を追加" }).click();
    await page.getByRole("button", { name: "行を追加" }).click();
    const untitled = page.getByLabel(`${south}の試合個別1`);
    await untitled.fill("7");
    await title(2).fill(manualTitle);
    await page.getByLabel(`${east}の${manualTitle}`).fill("3");
    await page.getByLabel(`${west}の${manualTitle}`).fill("-3");
    const submit = page.getByRole("button", { name: "追加する" });
    await submit.click();
    await expect(
      page.getByText(
        "ポイントを入れた行には、タイトルを入力してください。使わない行は、ポイントを消してください。",
      ),
    ).toBeVisible();
    await expect(untitled).toHaveValue("7");
    await expect(title(2)).toHaveValue(manualTitle);

    await untitled.fill("");
    await submit.click();
    await expect(page).toHaveURL(/\/matches\/[0-9a-f-]{36}$/, {
      timeout: headingTimeout,
    });
    await page.getByRole("link", { name: "修正" }).click();
    await expectHeading(page, "試合を編集");
    await expect(title(1)).toHaveValue(manualTitle);
    await expect(title(2)).toHaveCount(0);
    for (const [name, value] of [
      [east, "3"],
      [south, ""],
      [west, "-3"],
      [north, ""],
    ] as const) {
      await expect(page.getByLabel(`${name}の${manualTitle}`)).toHaveValue(
        value,
      );
    }
    await page.getByLabel(`${north}の素点`).fill("0");
    await expect(tobi).toHaveValue("");
  });

  test("E-18 ポイントを補正する", async ({ page }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await page.getByRole("link", { name: `${tournamentName}の詳細` }).click();
    await expectHeading(page, tournamentName);
    await page.getByRole("link", { name: "ポイント補正" }).click();
    await expectHeading(page, "ポイントの補正");

    await page.getByLabel("補正1のタイトル").fill(adjustmentTitle);
    await page
      .getByLabel(`${e2eDisplayName()}の${adjustmentTitle}`)
      .fill("1.0");
    await submitExpectingDisabled(
      page,
      page.getByRole("button", { name: "保存する" }),
    );
    await expectHeading(page, tournamentName);
    await page.getByRole("link", { name: "ポイント補正" }).click();
    await expectHeading(page, "ポイントの補正");
    await expect(page.getByLabel("補正1のタイトル")).toHaveValue(
      adjustmentTitle,
    );
  });

  test("E-39 タイトルの無い補正を保存せず、空の列を詰める", async ({
    page,
  }) => {
    await loginAsE2eUser(page);
    await openCommunity(page, communityName);
    await page.getByRole("link", { name: `${tournamentName}の詳細` }).click();
    await expectHeading(page, tournamentName);
    await page.getByRole("link", { name: "ポイント補正" }).click();
    await expectHeading(page, "ポイントの補正");

    const movedTitle = "会場優遇";
    const [south, west, north] = guests;
    const title = (column: number) =>
      page.getByLabel(`補正${column}のタイトル`);
    await expect(title(1)).toHaveValue(adjustmentTitle);
    await page.getByLabel(`${e2eDisplayName()}の${adjustmentTitle}`).fill("");
    await title(1).fill("");
    await page.getByRole("button", { name: "列を追加" }).click();
    await page.getByRole("button", { name: "列を追加" }).click();
    const untitled = page.getByLabel(`${south}の補正2`);
    await untitled.fill("7");
    await title(3).fill(movedTitle);
    await page.getByLabel(`${e2eDisplayName()}の${movedTitle}`).fill("10");
    await page.getByLabel(`${west}の${movedTitle}`).fill("-10.5");
    const submit = page.getByRole("button", { name: "保存する" });
    await submit.click();
    await expect(
      page.getByText(
        "ポイントを入れた列には、タイトルを入力してください。使わない列は、ポイントを消してください。",
      ),
    ).toBeVisible();
    await expect(untitled).toHaveValue("7");
    await expect(title(3)).toHaveValue(movedTitle);

    await untitled.fill("");
    await submit.click();
    await expectHeading(page, tournamentName);
    await page.getByRole("link", { name: "ポイント補正" }).click();
    await expectHeading(page, "ポイントの補正");
    await expect(title(1)).toHaveValue(movedTitle);
    await expect(title(2)).toHaveCount(0);
    for (const [name, value] of [
      [e2eDisplayName(), "10"],
      [south, ""],
      [west, "-10.5"],
      [north, ""],
    ] as const) {
      await expect(page.getByLabel(`${name}の${movedTitle}`)).toHaveValue(
        value,
      );
    }
  });
});
