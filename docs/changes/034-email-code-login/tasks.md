# 034 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 表示名

- [x] 印、`decide_display_name`、`get_own_profile` の列、登録の trigger（`20270102180000_decide_display_name.sql`）
- [x] 前からある行に印が付き、更新日時は変わらない（手元の DB で、前の版から反映して見る）
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 検証用の環境での確認

033 の確認の後に行う。

- [ ] 作業 1 の migration を反映した後、前からある `profiles` のすべてに `display_name_decided_at` が入っている

  ```sql
  select count(*) from public.profiles where display_name_decided_at is null;
  ```

- [ ] 前のアプリ（`main`）のままで、メール、Google、LINE でログインでき、プロフィールを保存できる

## 完了

- [ ] この変更の状態を「完了」にする
