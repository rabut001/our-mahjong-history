# 013 ドキュメントだけの変更で CI とデプロイを省く

状態: **作業中**（設定は完了。スキップの動作は、マージ後の最初のドキュメント PR で確かめる）

## 目的

アプリの動作に影響しない変更で、CI の待ち時間（1 回 3 分ほど）と本番デプロイをなくす。使えていない Vercel のプレビューは作らない。

## 決定

| 対象 | 決定 | 理由 |
|------|------|------|
| CI | `changes` job が変更ファイルを調べ、ドキュメントだけなら `db` / `web` / `e2e` を job の `if` で飛ばす | `paths-ignore` でワークフローごと省くと、必須チェックが結果待ちのまま残り、マージできない。job の `if` で飛ばしたものは合格として扱われる（[GitHub の文書](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)） |
| 本番デプロイ | `web/vercel.json` の `ignoreCommand`。最後に成功したデプロイから `web/` に変更がなければビルドしない | 直前の commit と比べると、間のデプロイが失敗したり飛ばされたりしたときに変更を取りこぼす |
| プレビュー | `git.deploymentEnabled` で `main` 以外を止める | Preview に環境変数を入れない方針なので、Supabase につながらず使えない。ビルドは CI の `e2e` が確かめている |

迷ったら動かす側に倒す。判定が失敗したときは、CI もデプロイもすべて動く。

「ドキュメントだけ」の定義は [scripts/docs-only.sh](../../../scripts/docs-only.sh)。`web/` の `.md` は Prettier の対象なので含めない。

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 変更した場所ごとの細かい切り分け（`supabase/` だけなら `db` だけ動かす、など）
- `protect-main` の変更
