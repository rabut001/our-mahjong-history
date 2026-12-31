# 開発ステータス

現在の状態と次のアクションの正。セッション開始時に確認し、作業が進んだら更新する。変更の一覧と状態は [changes/README.md](changes/README.md)。

**最終更新**: 2026-12-31

---

## 現在

| 項目 | 状態 |
|------|------|
| アプリ | 本番で稼働中（[our-mahjong-history.vercel.app](https://our-mahjong-history.vercel.app)）。当初の開発は完了。今ある機能は [overview.md](overview.md#機能の範囲) |
| 本番 DB | migration の反映は手動。反映の状況は `supabase migration list --remote` で見る（[手順](development.md#本番への-migration-の反映)） |
| 作業中 | [023](changes/023-staging-environment/) 検証用の環境（[タスク](changes/023-staging-environment/tasks.md)）。[022](changes/022-held-updates-check/) 据え置き中の版の点検。実装は終わり、[マージ後の確認](changes/022-held-updates-check/tasks.md#マージ後の確認)が残っている |
| 次のアクション | 023 の Vercel とログインの設定（ユーザー）。並行して、022 のマージ後の確認。届いた更新 PR は[手順](development.md#依存の更新-pr)に沿って見る |

## 予定

この順で進める。

1. [023](changes/023-staging-environment/): 検証用の環境。できたら、[マージ後に確かめる例外](development.md#pr-は完了の状態で出す)をなくす
2. [024](changes/024-auto-merge-and-claude-fix/): 自動マージと Claude Code による修正。[010](changes/010-dependency-automation/) の様子を見て、始めるかを決める

順番を決めていないもの:

- [028](changes/028-node-26/): Node.js を 26 に上げる。急がない。推奨は 023 の後

[セキュリティ監査の再開](#セキュリティ監査の再開)は 023 の後。024 とどちらを先にするかは、[ユーザーが決める](#ユーザーの確認待ち)。

### 据え置き中の版

[ラベル `held-updates` の Issue](https://github.com/rabut001/our-mahjong-history/issues?q=is%3Aissue+label%3Aheld-updates) にある。週 1 回の点検で自動で書き直される（[進め方](development.md#据え置き中の版の通知)）。「最終点検」が 2 週間より前なら、点検が止まっている。

## セキュリティ監査の再開

先送り中。文書は `docs/security-audit` ブランチの `docs/security/` にある。**GitHub に push していない**（ユーザーの PC だけにある）。リポジトリは公開なので、必須の修正が終わるまで push しない。

1. `main` から rebase する。2026-12-31 に一度行ったが、その後に [015](changes/015-slim-docs/) で文書を整理したため、`AGENTS.md`、`docs/development.md`、`docs/status.md` で衝突する見込み。`docs/security/` への案内は `AGENTS.md` の「読む文書」と本ファイルにあればよい
2. 監査の文書のリンクを直す。015 で見出しの「Phase 1-5」などを外し、`ui-spec.md` を `ui/` に、認証を `auth.md` に、関数や RLS の仕様を `er.md` に移したので、リンクが切れる。「Phase 6」「MVP」の記述も今の書き方に合わせる
3. 監査の文書は 2026 年 8 月末のコードが前提。今のコードと設定に合わせて見直す。009・010・011・019・020・021・022・023・026・027 の結果も反映し、自動更新の仕組みを `scope.md` に加える。024 が監査の後になったら、できたときに加える
4. 検証は「認可 / RLS」から始める。見つかった問題の修正は、監査のブランチではなく `main` から切ったブランチで行う

## ユーザーの確認待ち

- 023 の後に、セキュリティ監査の再開と 024 のどちらを先にするか。推奨は監査の再開

## ブロッカー

（なし）
