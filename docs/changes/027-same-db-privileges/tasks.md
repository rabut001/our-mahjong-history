# 027 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

- [x] 甘い設定と厳しい設定で、今ある権限の差を調べる
- [x] 一覧の形、`service_role`、`config.toml`、`PUBLIC` の扱いをユーザーと決める
- [x] test-cases.md: M-13 を足し、重なる 7 ケースを消す
- [x] migration `20261231060000_revoke_default_privileges.sql`
- [x] `check-grants.sql` / `check-grants.sh`。`check-definer-grants` を消し、CI と `check.sh` につなぐ
- [x] テスト用の関数を、新しい既定でも呼べるようにする（`helpers.inc`）
- [x] わざと崩して検出できることを、両方の設定で確かめる
- [x] 両方の設定で、作り直した DB の静的検査、pgTAP、PostgREST
- [x] `bash scripts/check.sh db`
- [x] er.md、tech-stack.md、development.md、023 の tasks.md
- [x] この変更の状態を「完了」にする
