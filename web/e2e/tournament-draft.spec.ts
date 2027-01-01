import type { Page } from "@playwright/test";
import { e2eCommunityName, e2eDisplayName } from "./env";
import {
  expectHeading,
  goBack,
  headingTimeout,
  loginAsE2eUser,
  openCommunity,
  sectionLink,
  submitLogin,
} from "./helpers";
import { expect, test } from "./test";

const stamp = Date.now();
const heldOn = "2026-11-23";

async function openNewTournament(page: Page, communityName: string) {
  await openCommunity(page, communityName);
  await sectionLink(page, "大会", "追加").click();
  await expectHeading(page, "大会を作成");
}

async function addGuest(page: Page, name: string) {
  await sectionLink(page, "ゲスト参加者", "追加").click();
  await expectHeading(page, "ゲスト参加者を追加");
  await page.getByLabel("表示名").fill(name);
  await page.getByRole("button", { name: "追加する" }).click();
  await expectHeading(page, "大会を作成");
}

async function expectFields(
  page: Page,
  values: { name: string; memo: string; guests: string[]; heldOn?: string },
) {
  await expectHeading(page, "大会を作成");
  if (values.heldOn) {
    await expect(
      page.getByRole("textbox", { name: "開催日", exact: true }),
    ).toHaveValue(values.heldOn);
  }
  await expect(page.getByLabel("大会名")).toHaveValue(values.name);
  await expect(page.getByLabel("メモ")).toHaveValue(values.memo);
  const guests = page.locator("section").filter({
    has: page.getByRole("heading", { name: "ゲスト参加者", exact: true }),
  });
  await expect(guests.getByRole("listitem")).toHaveCount(values.guests.length);
  for (const guest of values.guests) {
    await expect(guests.getByText(guest, { exact: true })).toBeVisible();
  }
}

const empty = { name: "", memo: "", guests: [] };

test.describe("大会を作る途中の下書き", () => {
  test.describe.configure({ timeout: 90_000 });

  test("E-23 画面を行き来しても入力が残り、URL に出ない", async ({ page }) => {
    const communityName = `e2e下書き ${stamp}`;
    const ruleName = `e2e下書きルール ${stamp}`;
    const name = `e2e下書き大会 ${stamp}`;
    const memo = "昼から\n会場は駅前 & 2階?";
    const [south, west] = [`南ゲスト${stamp}`, `西ゲスト${stamp}`];

    await loginAsE2eUser(page);
    await page.getByRole("link", { name: "追加" }).click();
    await expectHeading(page, "麻雀グループを作成");
    await page.getByLabel("麻雀グループ名").fill(communityName);
    await page.getByRole("button", { name: "作成する" }).click();
    await expectHeading(page, communityName);

    const seen: string[] = [];
    page.on("request", (request) => {
      seen.push(request.url(), request.headers()["referer"] ?? "");
    });

    await sectionLink(page, "大会", "追加").click();
    await expectHeading(page, "大会を作成");
    await page
      .getByRole("textbox", { name: "開催日", exact: true })
      .fill(heldOn);
    await page.getByLabel("大会名").fill(name);
    await page.getByLabel("メモ").fill(memo);

    await sectionLink(page, "参加者", "追加").click();
    await expectHeading(page, "参加者を追加");
    await page.getByText(e2eDisplayName(), { exact: true }).click();
    await page.getByRole("button", { name: "追加する" }).click();
    await expectHeading(page, "大会を作成");
    await expect(
      page.getByText(e2eDisplayName(), { exact: true }),
    ).toBeVisible();

    await addGuest(page, south);
    await addGuest(page, west);
    await expectFields(page, { heldOn, name, memo, guests: [south, west] });

    // 移る直前に入れた文字も残る
    await page.getByLabel("大会名").fill(`${name}改`);
    await page.goBack();
    await expectHeading(page, "ゲスト参加者を追加");
    await page.goBack();
    await expectFields(page, {
      heldOn,
      name: `${name}改`,
      memo,
      guests: [south, west],
    });
    await page.goForward();
    await expectHeading(page, "ゲスト参加者を追加");
    await page.goForward();
    await expectFields(page, {
      heldOn,
      name: `${name}改`,
      memo,
      guests: [south, west],
    });
    await page.getByLabel("大会名").fill(name);

    await page
      .getByRole("listitem")
      .filter({ hasText: west })
      .getByRole("button", { name: "外す" })
      .click();

    await sectionLink(page, "ルール", "追加").click();
    await expectHeading(page, "ルールを追加");
    await page.getByRole("link", { name: "新規作成" }).click();
    await expect(page).toHaveURL(/\/rules\/form$/, { timeout: headingTimeout });
    await page.getByLabel("表示名").fill(ruleName);
    await page.getByRole("button", { name: "追加する" }).click();
    await expectFields(page, { heldOn, name, memo, guests: [south] });
    await expect(page).toHaveURL(/\/tournaments\/new$/);
    await expect(page.getByText(ruleName, { exact: true })).toBeVisible();
    await expect(
      page.getByText(e2eDisplayName(), { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "作成する" }).click();
    await expectHeading(page, name);
    await expect(page.getByText("2026年11月23日")).toBeVisible();
    await expect(page.getByText("会場は駅前 & 2階?")).toBeVisible();
    await expect(page.getByText(south, { exact: true })).toBeVisible();
    await expect(page.getByText(west, { exact: true })).toHaveCount(0);

    await page.goBack();
    await expectFields(page, empty);

    const urls = seen.map((url) => decodeURIComponent(url)).join("\n");
    expect(urls).toContain("/tournaments/new/guests");
    for (const text of [name, "駅前", south, west, ruleName, heldOn]) {
      expect(urls).not.toContain(text);
    }
  });

  test("E-24 下書きは、作っている間の 1 つのタブだけ", async ({
    page,
    context,
  }) => {
    const typed = { name: "途中の大会", memo: "途中のメモ", guests: ["山田"] };
    async function typeDraft() {
      await page.getByLabel("大会名").fill(typed.name);
      await page.getByLabel("メモ").fill(typed.memo);
      await addGuest(page, "山田");
      await expectFields(page, typed);
    }

    const otherCommunity = `e2e下書き別 ${stamp}`;
    await loginAsE2eUser(page);
    await page.getByRole("link", { name: "追加" }).click();
    await expectHeading(page, "麻雀グループを作成");
    await page.getByLabel("麻雀グループ名").fill(otherCommunity);
    await page.getByRole("button", { name: "作成する" }).click();
    await expectHeading(page, otherCommunity);
    await page.getByRole("link", { name: "ホーム" }).click();

    await openNewTournament(page, e2eCommunityName());
    await typeDraft();
    await page.reload();
    await expectFields(page, empty);

    await typeDraft();
    const other = await context.newPage();
    await other.goto(page.url());
    await expectFields(other, empty);
    await other.getByLabel("大会名").fill("別のタブの大会");
    await sectionLink(page, "参加者", "追加").click();
    await expectHeading(page, "参加者を追加");
    await goBack(page);
    await expectFields(page, typed);
    await other.close();

    await goBack(page);
    await expectHeading(page, e2eCommunityName());
    await sectionLink(page, "大会", "追加").click();
    await expectFields(page, empty);

    await typeDraft();
    await page.getByRole("link", { name: "ホーム" }).click();
    await openNewTournament(page, otherCommunity);
    await expectFields(page, empty);

    await typeDraft();
    await context.clearCookies();
    await sectionLink(page, "参加者", "追加").click();
    await expectHeading(page, "ログイン");
    const next = new URL(page.url()).searchParams.get("next");
    expect(next).toMatch(
      /^\/communities\/[0-9a-f-]{36}\/tournaments\/new\/participants$/,
    );
    await submitLogin(page);
    await expectHeading(page, "参加者を追加");
    await goBack(page);
    await expectFields(page, empty);
  });

  test("E-25 JavaScript の読み込み前に入れた文字が残る", async ({ page }) => {
    await loginAsE2eUser(page);
    await openNewTournament(page, e2eCommunityName());

    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_next/static/**/*.js*", async (route) => {
      await held;
      await route.continue();
    });
    const typed = { heldOn, name: "早い大会", memo: "早いメモ" };
    try {
      await page.reload({ waitUntil: "commit" });
      await expectHeading(page, "大会を作成");
      await page
        .getByRole("textbox", { name: "開催日", exact: true })
        .fill(typed.heldOn);
      await page.getByLabel("大会名").fill(typed.name);
      await page.getByLabel("メモ").fill(typed.memo);
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }

    // 見た目の開催日は、JavaScript が動くと変わる
    await expect(page.locator('input[type="text"][readonly]')).toHaveValue(
      "2026/11/23",
    );
    await expectFields(page, { ...typed, guests: [] });
    await addGuest(page, "山田");
    await expectFields(page, { ...typed, guests: ["山田"] });
  });
});
