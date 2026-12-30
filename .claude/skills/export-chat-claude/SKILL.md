---
name: export-chat-claude
description: >-
  Exports the current Claude Code session transcript to chat-exports/ as
  Markdown (personal archive, not project docs). Claude Code only; in Cursor
  use export-chat instead. Use when the user asks to export the conversation,
  会話を出力, 会話をエクスポート, export-chat, chat-exports, transcript, or
  セッションをアーカイブ.
---

# 会話を chat-exports に出す（Claude Code 用）

個人保管用の生ログ。プロジェクトの正（overview / ui-spec 等）ではない。過去の `chat-exports/` は書き換えない。

形式は Cursor 用（`.cursor/skills/export-chat/`）と揃える。変換は手で Markdown を書かず、スクリプトに任せる。

## 手順

1. スラッグを決める。英語 kebab-case。会話の主題が分かる短い語（例: `multi-ai-assets`）。ユーザー指定があればそれを使う。
2. リポジトリルートで、**ホストのまま**スクリプトを実行する。Claude Code のログ（`~/.claude/projects/`）はホストにあり、コンテナからは見えない。Python 3 の標準ライブラリだけで動く。
3. 標準出力のパスと、伏せた箇所の件数をユーザーに伝える。
4. リポジトリは公開なので、コミットの前に、出したファイルに秘密情報や個人情報が残っていないか確認する。
5. コミットはユーザーが依頼したときだけ。

## スクリプト

```bash
python3 .claude/skills/export-chat-claude/scripts/export_chat.py --slug <kebab-slug>
```

| 引数 | 意味 |
|------|------|
| `--slug` | 必須。フォルダ名の末尾 |
| `--jsonl <path>` | ソース JSONL。省略時は今のセッション（`CLAUDE_CODE_SESSION_ID`） |
| `--latest` | 今のセッションではなく、このリポジトリで更新時刻が一番新しい JSONL |
| `--force` | 既存フォルダを上書き |

出力:

```
chat-exports/YYYY-MM-DD_HH-MM-<slug>-session/transcript.md
```

`YYYY-MM-DD_HH-MM` は最初のユーザー発言の時刻（UTC+9）。

## 注意

- 出すのは、ユーザーの発言、アシスタントの文章、ツール呼び出しの引数。ツールの結果、思考、サブエージェントの会話、システムからの通知は出さない
- トークンの形をした文字列とメールアドレス（`example.com` 等を除く）は伏せる。すべての秘密情報を見つけられるわけではない
- 今のセッションを出すと、書き出しを実行した時点までの内容になる
- 既存ディレクトリがあるときは `--force` なしで失敗する。過去ログを消さない
