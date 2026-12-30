# 006 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 移行

- [x] リポジトリの所有者をホストのユーザーに変更（`chown`）
- [x] 旧コンテナから Cursor の会話履歴をリポジトリの外へ退避

## 2 実装

- [x] compose の `user: node` と `group_add`（ホストの docker グループの番号）
- [x] `.devcontainer/init-env.sh`（`.env` と `supabase/snippets` を用意）
- [x] Playwright（chromium）の OS ライブラリをイメージに含める
- [x] `NODE_ENV: development` を外す（`npm run build` が失敗するため）
- [x] development.md / tech-stack.md / README.md

## 3 確認

- [x] コンテナ内で git / docker / `supabase start` / `npm run dev` / `npm run build`
- [x] lint / typecheck / format:check / vitest / `supabase db lint`
- [x] `supabase test db` と Playwright（リポジトリのコピーと別の DB で実施）
- [x] root 所有のファイルができないこと
- [x] Cursor で Rebuild and Reopen in Container（ユーザー確認）

旧コンテナの認証情報は引き継がない。使うときに `gh auth login` / `supabase login` をやり直す。
