# 021 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。影響は [README](README.md#このリポジトリへの影響)。

- [x] [010](../010-dependency-automation/) が `main` に入っている
- [x] 移行ガイドを読み直し、README の影響の表を直す
- [x] `web/package.json` の `supabase` を 3 系にし、`supabase stop` の後に起動し直す
- [x] `ci.yml`、`scripts/check.sh`、`supabase/ci/`、`config.toml` の指定を直す
- [x] 型を作り直し、差分が無いか、あれば妥当かを確かめる
- [x] 最初から作り直した一時的な DB で、CI と同じ検査と Playwright
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`、`npm run build`
- [x] 本番につなぎ、`migration list`、`db push --dry-run`、`check-grants.sh` が新しい書き方で動く（変更はしない。ユーザーの了承後）
- [x] development.md、tech-stack.md、status.md、auth.md
- [x] `dependabot.yml` の据え置きを外し、status.md の「予定」からも消す
- [x] この変更の状態を「完了」にする
