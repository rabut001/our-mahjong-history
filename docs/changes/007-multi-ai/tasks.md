# 007 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 実装

- [x] `.cursor/rules/` の内容を `AGENTS.md` にまとめて廃止
- [x] `expose-lan` を `.agents/skills/` へ移し、`.claude/skills/` からリンク
- [x] Claude Code 用の `export-chat-claude`（Cursor 用の `export-chat` はそのまま）
- [x] `scripts/in-container.sh` と `scripts/check.sh`
- [x] Cursor 前提の記述と、実態と違う記述を直す（README / development / tech-stack / status / `web/README.md`）

## 2 確認

- [x] `scripts/check.sh` の `web` / `db` / `e2e`（`db` と `e2e` はリポジトリのコピーと別の DB で実施）
- [x] Claude Code: 共通ルールとスキル 2 つが読み込まれる
- [ ] Cursor + Grok: 共通ルールが読み込まれ、`expose-lan` と `export-chat` が使える（ユーザー確認）
