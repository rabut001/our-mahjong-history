# 010 調査メモ

2026-12-31 時点の `main`（`0c78cba`）で確認した。版と脆弱性の件数は日々変わるので、着手時に取り直す。

## 脆弱性の現状

`npm audit` は 16 件（重大 2 / 高 4 / 中 10）。本番で使う依存は `source-map-js` の 1 件だけで、残りは開発用。直接指定しているのは `vitest` だけで、残りは間接の依存。

| 重大度 | パッケージ |
|--------|------------|
| 重大 | `cross-spawn`、`vite` |
| 高 | `source-map-js`（**本番**）、`brace-expansion`、`js-yaml`、`zod` |
| 中 | `vitest`、`@vitest/mocker`、`minimatch`、`semver`、`typescript-eslint` と `@typescript-eslint/*`（5 件） |

**`npm audit fix` で 0 件になる。** コピーで試し、`package.json` は変わらず `package-lock.json` だけが変わった。更新後のテストは実行していない。

## 自動更新だけでは解消しない理由

- 「新しい版が出たら PR を作る」だけだと、Dependabot の npm の対象は直接指定した依存だけ。間接の依存は別に設定が要る
- 修正版が無い脆弱性は残る。件数が 0 であり続けるわけではない

そのため、今ある 16 件は最初に手でまとめて直し、以降を自動にする。

## 版を指定している場所

| 対象 | 今の版 | 場所 | 一緒に上げるもの |
|------|--------|------|------------------|
| Next.js | 16.5.3 | `web/package.json` | `next` と `eslint-config-next` |
| React | 19.2.8 | `web/package.json` | `react` と `react-dom` |
| Node.js | 24 | `.devcontainer/Dockerfile` の `FROM`、`ci.yml` の `node-version` 3 か所、本番の Vercel（値は未確認） | すべて。`@types/node` は `^20` で、実行環境とずれている |
| Supabase CLI | 2.114.0 | Dockerfile の `ARG`、`ci.yml` 2 か所、`docs/development.md`、`docs/tech-stack.md` 2 か所 | すべて |
| Playwright | 1.62.1 | `web/package-lock.json`、Dockerfile の `ARG` | 両方 |
| GitHub CLI | 2.97.0 | Dockerfile の `ARG`、`docs/tech-stack.md` | 両方 |
| GitHub Actions | `checkout@v4`、`setup-node@v4`、`supabase/setup-cli@v1` | `ci.yml` | 今の版は Node.js 20 向けで、CI に非推奨の警告が出ている |

文書に版の数字を書いておくと、更新のたびに古くなる。文書からは数字を外し、Dockerfile と `ci.yml` を参照させる方がよい。ただし `docs/tech-stack.md` の LINE の行は「CLI 2.114.0 では `config.toml` に書けない」という制約の記録なので、消さずに、CLI を上げたとき今も当てはまるかを確かめる。

## CI で分からないこと

合格しても、次は確かめられていない。

- **開発コンテナ**: CI は Dockerfile をビルドしない。Node.js、Supabase CLI、GitHub CLI、Playwright の Dockerfile 側の更新は、壊れていても合格する
- **Google / LINE のログイン**、パスワード再設定メールの送信、退会: E2E の対象外（[e2e-cases.md](../../e2e-cases.md)）
- **サーバー側の描画エラー**: ブラウザで描画し直すと合格する（[009](../009-auth-form-ssr/) の例）
- **PR 同士の組み合わせ**: `protect-main` は、最新の `main` に合わせてから CI を通すことまでは求めていない。別々に合格した 2 つの PR を続けて入れると壊れることがある

## GitHub の現在の設定

| 項目 | 状態 |
|------|------|
| Dependabot alerts / security updates | どちらも無効 |
| 自動マージ（リポジトリの設定） | 無効 |
| `protect-main` | PR 必須、承認 0、`db` / `web` / `e2e` 必須、bypass なし |
| Actions の既定のトークン権限 | 読み取りだけ |
| 使える Actions | 制限なし |
| Actions の秘密情報 | 登録なし |
| 公開範囲 | 公開 |

承認は 0 なので、CI に合格すればボットの PR も承認なしでマージできる。

## Vercel の環境変数

Supabase の 3 つの変数は **Production だけ**に入れる（[tech-stack.md](../../tech-stack.md#環境変数)）。2026-12-31 にユーザーが Dashboard で登録し直した。

- Preview に入れない。入れると、マージ前の更新 PR のビルド中に、新しいパッケージから値を読める。そのためプレビューは Supabase につながらない
- Production の値は、更新を `main` に入れた後の本番ビルドで、新しいパッケージから読める。公開直後の版を待つ日数（[kickoff.md](kickoff.md#決めることユーザーに確認する) の D）は、この危険を減らすためにも要る

## 公式文書で確認した制約

### Dependabot

- Dependabot の PR で動く処理は、既定で読み取り専用のトークンになり、Actions の秘密情報を読めない。使えるのは **Dependabot 用の秘密情報**だけ（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions)）
- npm で間接の依存を通常の更新の対象にはできない。公開直後の版を待つ `cooldown` は、脆弱性の更新には効かない（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)）
- セキュリティ更新には、dependency graph と Dependabot alerts を有効にする必要がある（[文書](https://docs.github.com/en/code-security/concepts/supply-chain-security/about-dependabot-security-updates)）
- 他の人やボットが PR にコミットを足すと、既定では Dependabot はその PR の rebase を止める（[文書](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/managing-pull-requests-for-dependency-updates)）

### Renovate

- `setup-node` の `node-version` を更新できる（[文書](https://docs.renovatebot.com/modules/manager/github-actions/)）
- 正規表現の指定で、Dockerfile の `ARG …_VERSION` など任意のファイルの版を更新できる（[文書](https://docs.renovatebot.com/modules/manager/regex/)）

### GitHub Actions

- `GITHUB_TOKEN` による push では、CI が普通には始まらない。PR の CI は承認待ちで止まる（[文書](https://docs.github.com/en/actions/concepts/security/github_token)）。**Claude の修正を `GITHUB_TOKEN` で push すると、必須の CI が終わらずマージできない**
- `workflow_run` と `pull_request_target` は、信用できないコードを取り出して使わないよう警告されている（[文書](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)）

### Claude Code Action（`anthropics/claude-code-action@v1`）

- 認証は `ANTHROPIC_API_KEY` か、`claude setup-token` で作る `CLAUDE_CODE_OAUTH_TOKEN`（[文書](https://code.claude.com/docs/en/github-actions)）
- ボットが起動した処理は既定で拒否する。`allowed_bots` に更新ボットの名前が要る
- Claude の GitHub App の認証で push すれば CI が動く。`github_token` は渡さない
- 公式に CI 失敗時の自動修正の例がある（[ci-failure-auto-fix.yml](https://github.com/anthropics/claude-code-action/blob/main/examples/ci-failure-auto-fix.yml)）。**そのままでは使えない**
  - `allowed_bots` が無く、更新ボットの PR では止まる
  - `GITHUB_TOKEN` で取り出すため、修正後の CI が動かないおそれがある
  - `workflow_run` で PR のブランチを作業フォルダの直下に取り出しており、[security.md](https://github.com/anthropics/claude-code-action/blob/main/docs/security.md) の注意と食い違う

## 未確認のこと

- Vercel の Node.js の版
- `workflow_run` で起動した処理から、Actions の秘密情報を読めるか（起点が Dependabot のとき）
- Claude の GitHub App が `.github/workflows/` を変更できるか。公式文書どうしで記述が食い違う
- Renovate の lockfile 更新と脆弱性対応が、npm の間接の依存をどこまで直すか
- Dependabot が `ci.yml` の `node-version` と Dockerfile の `ARG` を更新しないこと。文書に記載が無いだけで、試していない
