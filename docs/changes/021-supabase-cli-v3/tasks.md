# 021 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。影響は [README](README.md#このリポジトリへの影響)。

- [ ] [010](../010-dependency-automation/) が `main` に入っている
- [ ] 移行ガイドを読み直し、README の影響の表を直す
- [ ] `web/package.json` の `supabase` を 3 系にし、`supabase stop` の後に起動し直す
- [ ] `ci.yml`、`scripts/check.sh`、`supabase/ci/` の指定を直す
- [ ] 型を作り直し、差分が無いか、あれば妥当かを確かめる
- [ ] `bash scripts/check.sh` の `web`、`db`、`e2e`
- [ ] 本番につなぎ、`migration list` と `db push --dry-run` が新しい書き方で動く（変更はしない。ユーザーの了承後）
- [ ] development.md、tech-stack.md、status.md、auth.md
- [ ] `dependabot.yml` の据え置きを外し、status.md の「予定」からも消す
- [ ] この変更の状態を「完了」にする
