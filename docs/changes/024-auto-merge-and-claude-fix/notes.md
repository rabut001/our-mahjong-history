# 024 調査メモ

2026-12-31 に公式文書で確認した。研究プレビューの機能を含むので、着手時に読み直す。GitHub と Dependabot の現状は [010 の notes](../010-dependency-automation/notes.md)。

## 自動マージ

- `dependabot/fetch-metadata` で更新の種類（開発用か、メジャーか）を調べ、`gh pr merge --auto --merge` を実行する例がある（[文書](https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/automate-dependabot-with-actions)）
- リポジトリの設定で、自動マージを許可する必要がある
- `GITHUB_TOKEN` で起こした出来事は、ほかのワークフローを始めない（[文書](https://docs.github.com/en/actions/concepts/security/github_token)）。自動マージの後、`main` への push で動く CI は始まらない見込み

## ラベルでの起動

- Dependabot の PR で動く処理のトークンは、既定で読み取り専用。`permissions` で必要なものだけ足せる（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions)）
- クラウドの定期実行は、GitHub の PR・Issue・リリースの出来事、API、時刻で起動できる。PR は作成者やラベルで絞り込める。CI の失敗を直接のきっかけにはできない（[文書](https://code.claude.com/docs/en/routines)）
- 1 つの PR で 2 回目のラベル付けは起きないので、修正の回数を 1 回に抑えられる見込み

## クラウドの定期実行

- Claude の GitHub App をリポジトリに入れる必要がある
- PR の出来事で起動すると、PR の先頭の commit から始まる
- push 先は、指示しなければ `claude/` で始まるブランチ
- commit と PR は、ユーザーの名前で作られる
- サブスクリプションの利用枠を使う。起動の回数に、1 時間あたりの上限がある

## GitHub Actions で動かす場合（採らなかった案）

- 認証は `ANTHROPIC_API_KEY` か、`claude setup-token` で作る `CLAUDE_CODE_OAUTH_TOKEN`（[文書](https://code.claude.com/docs/en/github-actions)）
- ボットが起動した処理は既定で拒否する。`allowed_bots` に更新ボットの名前が要る
- `workflow_run` と `pull_request_target` は、信用できないコードを取り出して使わないよう警告されている（[文書](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)）
- 作成者に書き込み権限が無い PR では、リポジトリのコードを動かすコマンドを既定で禁止する。ボットも同じ扱い（[security.md](https://github.com/anthropics/claude-code-action/blob/main/docs/security.md)）
- 公式に CI 失敗時の自動修正の例がある（[ci-failure-auto-fix.yml](https://github.com/anthropics/claude-code-action/blob/main/examples/ci-failure-auto-fix.yml)）。`allowed_bots` が無い、`GITHUB_TOKEN` で取り出す、PR のブランチを作業フォルダの直下に取り出す、の 3 点で、そのままでは使えない

## 未確認のこと

- `GITHUB_TOKEN` で付けたラベルで、クラウドの定期実行が起動するか。だめなら、その実行を始めることだけができる API のトークンを、Dependabot 用の秘密情報に置いて呼び出す
- クラウドの実行環境で `supabase start` が動くか。動かなくても、修正の PR の CI で検証できる
- 自動マージの後、Vercel のデプロイが今までどおり動くか
