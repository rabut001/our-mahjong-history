# 007 どの AI でも管理できるようにする

状態: **Cursor での確認待ち**

## 目的

リポジトリの資産が Cursor 前提だったため、別の AI に切り替えると共通ルール・スキル・手順が伝わらなかった。特定のツールに依存しない形にする。

## 決めたこと

- 一度に使う AI は 1 つ。当面は Claude Code。別の AI への切り替えはありうるが、併用はしない
- AI ごとの役割分担や引き継ぎのルールは作らない
- 共通ルールの正は `AGENTS.md` だけ。`.cursor/rules/` は廃止
- 会話の書き出しはツールごとに作る。今は Cursor 用と Claude Code 用だけ。切り替えるときに、その AI 用を足す
- 既存の `chat-exports/` は残す
- 動作確認は Cursor + Grok と Claude Code の 2 つ

## 正

| 種類 | ファイル |
|------|----------|
| 共通ルール・置き場所 | [AGENTS.md](../../../AGENTS.md) |
| 開発環境・検証 | [development.md](../../development.md#ローカル開発環境) |
| 構成 | [tech-stack.md](../../tech-stack.md#ディレクトリ構成) |

開発コンテナの一般ユーザー化は [006](../006-devcontainer-non-root/)。

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- アプリ、DB / RLS の変更
- CI の検証内容の変更
