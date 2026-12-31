# 020 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。決定は [README](README.md#決定)。

## 0 準備

- [ ] [019](../019-fix-npm-vulnerabilities/) が `main` に入っている
- [ ] Vercel の Node.js の版を見てもらう（ユーザー）。24 でなければ、マージで本番の版が変わる

## 1 Node.js

- [ ] `web/package.json` に `engines.node`、`@types/node` を 24 に
- [ ] `ci.yml` を `node-version-file` に変える
- [ ] `init-env.sh` が版を `.devcontainer/.env` に書き、`docker-compose.yml` から Dockerfile へ渡す。版が読めないときは失敗させる
- [ ] 今ある `.env` に版が無いとき、`in-container.sh` が書き直す

## 2 Supabase CLI

- [ ] `web/package.json` の `devDependencies` に、今と同じ版を固定で足す
- [ ] `supabase-workdir.sh` が `web/node_modules` の CLI を呼ぶ。入っていなければ、`npm ci` を促して止まる
- [ ] `ci.yml` の `db` / `e2e` から `supabase/setup-cli` を外し、`npm ci` で入ったものを使う
- [ ] Dockerfile から CLI の取得を外す

## 3 Playwright、GitHub CLI、`check.sh`

- [ ] Dockerfile の Playwright の版を lockfile から読む
- [ ] Dockerfile から GitHub CLI を外す
- [ ] `check.sh`: lockfile が変わっていたら `npm ci` をやり直す

## 4 確認

- [ ] コンテナを作り直し、`node`、`supabase`、`gh` の有無と版が想定どおり
- [ ] `docker compose` と Dev Container の両方で作り直せる
- [ ] `node_modules` が無い状態から、`check.sh` の `web` / `db` / `e2e` が通る
- [ ] 版の数字が、正のほかに残っていない（`docs/changes/` と `docs/auth.md` の記録は除く）

## 5 文書と完了

- [ ] `environment.md`、`tech-stack.md`: 版の数字を外し、正の場所を書く
- [ ] この変更の状態を「完了」にする
