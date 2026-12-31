# 開発ステータス

現在の状態と次のアクションの正。セッション開始時に確認し、作業が進んだら更新する。変更の一覧と状態は [changes/README.md](changes/README.md)。

**最終更新**: 2026-12-31

---

## 現在

| 項目 | 状態 |
|------|------|
| アプリ | 本番で稼働中（[our-mahjong-history.vercel.app](https://our-mahjong-history.vercel.app)）。当初の開発は完了。今ある機能は [overview.md](overview.md#機能の範囲) |
| 本番 DB | migration の反映は手動。反映の状況は `supabase migration list --linked` で見る（[手順](development.md#本番への-migration-の反映)） |
| 作業中 | [010](changes/010-dependency-automation/)（依存の自動更新） |
| 次のアクション | [026](changes/026-revoke-anon-execute/) の migration を[本番に反映](development.md#本番への-migration-の反映)する。Supabase CLI の更新 PR（[#26](https://github.com/rabut001/our-mahjong-history/pull/26)）を rebase し、`db` が通ることを確かめる。[010](changes/010-dependency-automation/tasks.md) の残りを進め、その後は[予定](#予定)の順 |

## 予定

この順で進める。

1. [010](changes/010-dependency-automation/): 依存の自動更新。終わったら、[セキュリティ監査を再開](#セキュリティ監査の再開)できる
2. [021](changes/021-supabase-cli-v3/): Supabase CLI を 3 系に上げる
3. [022](changes/022-held-updates-check/): 据え置き中の版の点検。010 の後なら、ほかと順番を入れ替えてよい
4. [023](changes/023-staging-environment/): 検証用の環境。できたら、[マージ後に確かめる例外](development.md#pr-は完了の状態で出す)をなくす
5. [024](changes/024-auto-merge-and-claude-fix/): 自動マージと Claude Code による修正。010 の様子を見て、始めるかを決める

監査と 021〜024 のどちらを先にするかは、010 が終わったときに決める。

### 据え置き中の版

上げずに止めている依存。更新 PR が来ないので、忘れないようここに載せる。理由と解除の条件は [`.github/dependabot.yml`](../.github/dependabot.yml) の `ignore` に書く。

- TypeScript 6.1 以上
- Supabase CLI のメジャー（[021](changes/021-supabase-cli-v3/) で上げる）
- `@types/node` のメジャー

## セキュリティ監査の再開

先送り中。文書は `docs/security-audit` ブランチの `docs/security/` にある。**GitHub に push していない**（ユーザーの PC だけにある）。リポジトリは公開なので、必須の修正が終わるまで push しない。

1. `main` から rebase する。2026-12-31 に一度行ったが、その後に [015](changes/015-slim-docs/) で文書を整理したため、`AGENTS.md`、`docs/development.md`、`docs/status.md` で衝突する見込み。`docs/security/` への案内は `AGENTS.md` の「読む文書」と本ファイルにあればよい
2. 監査の文書のリンクを直す。015 で見出しの「Phase 1-5」などを外し、`ui-spec.md` を `ui/` に、認証を `auth.md` に、関数や RLS の仕様を `er.md` に移したので、リンクが切れる。「Phase 6」「MVP」の記述も今の書き方に合わせる
3. 監査の文書は 2026 年 8 月末のコードが前提。今のコードと設定に合わせて見直す。009・010・011・019・020・026 の結果も反映し、自動更新の仕組みを `scope.md` に加える。023 と 024 が監査の後になったら、できたときに加える
4. 検証は「認可 / RLS」から始める。見つかった問題の修正は、監査のブランチではなく `main` から切ったブランチで行う

## ユーザーの確認待ち

（なし）

## ブロッカー

（なし）
