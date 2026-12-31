# 開発ステータス

現在の状態と次のアクションの正。セッション開始時に確認し、作業が進んだら更新する。変更の一覧と状態は [changes/README.md](changes/README.md)。

**最終更新**: 2026-12-31

---

## 現在

| 項目 | 状態 |
|------|------|
| アプリ | 本番で稼働中（[our-mahjong-history.vercel.app](https://our-mahjong-history.vercel.app)）。当初の開発は完了。今ある機能は [overview.md](overview.md#機能の範囲) |
| 本番 DB | migration の反映は手動。反映の状況は `supabase migration list --linked` で見る（[手順](development.md#本番への-migration-の反映)） |
| 作業中 | [017](changes/017-atomic-tournament-writes/)（大会の削除とポイントの補正を 1 つのトランザクションにする）。DB とアプリの [2 つの PR に分けて出す](changes/017-atomic-tournament-writes/README.md#本番への出し方) |
| 次のアクション | [010](changes/010-dependency-automation/)（依存の自動更新）。その後、[セキュリティ監査を再開](#セキュリティ監査の再開)する |

## 予定

時期は決まっていない。

- **検証用の環境**: PR を検証用の環境（Vercel の Preview と、Supabase の検証用プロジェクト）に出して動作を確かめ、完了の状態にしてから `main` へマージする運用に変える。これができたら、[マージ後に確かめる例外](development.md#pr-は完了の状態で出す)をなくす。Preview に接続情報を入れるので、[依存の更新 PR から読まれる危険](changes/010-dependency-automation/notes.md#vercel-の環境変数)への対策も決める

## セキュリティ監査の再開

先送り中。文書は `docs/security-audit` ブランチの `docs/security/` にある。**GitHub に push していない**（ユーザーの PC だけにある）。リポジトリは公開なので、必須の修正が終わるまで push しない。

1. `main` から rebase する。2026-12-31 に一度行ったが、その後に [015](changes/015-slim-docs/) で文書を整理したため、`AGENTS.md`、`docs/development.md`、`docs/status.md` で衝突する見込み。`docs/security/` への案内は `AGENTS.md` の「読む文書」と本ファイルにあればよい
2. 監査の文書のリンクを直す。015 で見出しの「Phase 1-5」などを外し、`ui-spec.md` を `ui/` に、認証を `auth.md` に、関数や RLS の仕様を `er.md` に移したので、リンクが切れる。「Phase 6」「MVP」の記述も今の書き方に合わせる
3. 監査の文書は 2026 年 8 月末のコードが前提。今のコードと設定に合わせて見直す。009・010・011 の結果も反映し、自動更新の仕組みを `scope.md` に加える
4. 検証は「認可 / RLS」から始める。見つかった問題の修正は、監査のブランチではなく `main` から切ったブランチで行う

## ユーザーの確認待ち

（なし）

## ブロッカー

（なし）
