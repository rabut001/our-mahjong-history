# 020 版の指定を 1 か所に集める

状態: **完了**

## 目的

同じソフトウェアの版が、複数のファイルに書かれている。上げるたびに全部を直す必要があり、漏れると手元と CI と本番がずれる。指定を `web/package.json` と lockfile に集め、ほかはそこから読む。

これで、自動更新（[010](../010-dependency-automation/)）は GitHub 標準の Dependabot だけで足りるようになる。

## 決定

2026-12-31 にユーザーと決めた。

| 対象 | 今の指定場所 | 変更後の正 | ほかの場所の読み方 |
|------|--------------|------------|--------------------|
| Node.js | `.devcontainer/Dockerfile` の `FROM`、`ci.yml` 3 か所、Vercel の設定 | `web/package.json` の `engines.node`（`24.x`） | CI は `setup-node` の `node-version-file`。Vercel は `engines.node` をプロジェクトの設定より優先する。Dockerfile へは `init-env.sh` が `.devcontainer/.env` に書き、build の引数で渡す |
| Supabase CLI | Dockerfile の `ARG`、`ci.yml` 2 か所、文書 | `web/package.json` の `devDependencies` | CI もコンテナも、`npm ci` で入った `web/node_modules/.bin/supabase` を使う |
| Playwright | lockfile、Dockerfile の `ARG` | lockfile | Dockerfile はビルド時に lockfile から読む |
| GitHub CLI | Dockerfile の `ARG`、文書 | （なくす） | コンテナの中では使っていない。ホストの `gh` を使う |
| 文書の版の数字 | `docs/environment.md`、`docs/tech-stack.md` | （なくす） | 正のファイルへリンクする |

- **版そのものは変えない。** 置き場所の変更と、更新の不具合を混ぜないため
- `@types/node` は `^20` で、実行環境の Node.js 24 とずれている。ここで 24 に合わせる
- `scripts/check.sh` は `web/node_modules` があれば入れ直さない。lockfile を更新した後も古い版で検証してしまうので、lockfile が変わっていたら入れ直す
- Dev Container の作成時の `npm install` は `npm ci` にする。lockfile を書き換えず、CI と同じものが入る
- `docs/auth.md` の LINE の行は「CLI 2.114.0 では `config.toml` に書けない」という制約の記録なので、残す。[021](../021-supabase-cli-v3/) で、今も当てはまるかを確かめる

## 確かめたこと

2026-12-31 に、npm 版の `supabase@2.114.0` をコンテナの一時フォルダに入れて試した。

- 今の開発コンテナで起動し、`--workdir` を付けて動いているローカル Supabase の状態を読めた
- インストール時に実行されるスクリプトは無い。実行ファイルは OS ごとのパッケージとして lockfile に載る
- 展開後の大きさは 161 MB。`web/` に置くので、CI の `web` job と Vercel のビルドでも入る

実装の後に、使っている開発コンテナとは別の名前で作って確かめた。

- `docker compose` と、Dev Container の CLI（`@devcontainers/cli up`）の両方で作れる。Cursor / VS Code の画面からの Rebuild は試していない
- コンテナの中の Node.js、Supabase CLI、Playwright の版は変更前と同じ。`gh` は無い

## 手元で必要な作業

今ある開発コンテナは、作り直すまで前のイメージのまま動く。作り直すと、コンテナのホームにあるもの（`supabase login` と `gh` のログイン、Cursor の会話履歴など）は消えるので、要るものを先に退避する。手順は [environment.md](../../environment.md#開発コンテナ)。

## 採らなかった案

- **道具だけの `package.json` を別に作る**: Vercel のビルドに CLI が入らない利点はある。lockfile が 2 つになり、入れ忘れが起きやすくなるので採らない
- **リポジトリ直下に `package.json` を置く**: Next.js が、複数の lockfile からプロジェクトの範囲を誤って判断するおそれがある
- **`supabase/setup-cli` を続ける**: v3 は版を省くと lockfile から読むが、見るのはリポジトリ直下だけ。`npm ci` で入るので、部品を 1 つ減らす

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 版の更新
- `ci.yml` と `scripts/check.sh` で重なっている検証の手順をまとめること
- Postgres のメジャー（`supabase/config.toml` の `major_version`）
