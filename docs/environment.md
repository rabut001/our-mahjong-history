# 開発環境

環境の作り方・直し方と、スマホでの確認。検証のコマンドは [development.md](development.md#検証)。

## 開発コンテナ

ホストに Node.js / npm は不要。実行は Docker 上で行う。

| 方法 | 使い方 |
|------|--------|
| **Dev Container** | Cursor / VS Code で「Reopen in Container」。以降の `npm` / `supabase` はそのまま実行 |
| **ホストから実行** | `bash scripts/in-container.sh '<コマンド>'`。エディタに依存しない。コンテナが止まっていれば起動し、`supabase` もラッパーを通る。例: `bash scripts/in-container.sh 'cd web && npm run dev'` |
| **docker compose** | 初回だけホストで `bash .devcontainer/init-env.sh`。`docker compose -f .devcontainer/docker-compose.yml up -d` のあと `docker compose -f .devcontainer/docker-compose.yml exec app bash` |

Dev Container は `.devcontainer/docker-compose.yml` を参照する（[ci-cd-study](https://github.com/rabut001/ci-cd-study) のひな形に合わせる）。`network_mode: host` のため、Next.js はホストのポートで直接届く。PC のブラウザは `http://localhost:3000`。同一 LAN のスマホから見る手順は [同一 LAN のスマホから見る](#同一-lan-のスマホから見る)。

コンテナの作業ディレクトリは `/workspace`（リポジトリルートを bind mount）。Next.js は `/workspace/web`。ホットリロード用に polling を有効化する。`node_modules` 用の名前付き volume は作らない。コンテナユーザーは `node`（UID 1000）。root で動かすとホスト側に root 所有のファイルができ、コンテナの外から git や編集ができなくなる。apt は使えないため、OS パッケージは Dockerfile に足す。

`docker.sock` をマウントし、コンテナからホスト Docker を操作する（個人のローカル開発用）。`supabase start` はホスト Docker 上で公式スタックを起動する。CLI の bind はホスト実パスと一致させる（`alias supabase=...` が `.devcontainer/supabase-workdir.sh` を呼び、`web/node_modules` の CLI を `--workdir "$LOCAL_WORKSPACE_FOLDER"` 付きで実行する）。`npm ci` の前は使えない。`docker.sock` はホストの docker グループの番号（`DOCKER_GID`）をコンテナに渡して使う。

`.devcontainer/.env`（git 管理外）は `.devcontainer/init-env.sh` がホストで書く（`LOCAL_WORKSPACE_FOLDER`、`DOCKER_GID`、`NODE_VERSION`）。Dev Container は起動時に自動で実行する。`scripts/in-container.sh` も、足りない値があれば実行する。`docker compose` を直接使うときは手で実行する。

`.devcontainer/` を変えたあとは、Dev Container なら Rebuild、それ以外は `bash .devcontainer/init-env.sh && docker compose -f .devcontainer/docker-compose.yml up -d --build` で作り直す。コンテナのホームにあるもの（`supabase login` の状態など）は消える。`web/node_modules` は Dev Container の作成時に入る。それ以外は `bash scripts/in-container.sh 'cd web && npm ci'`（`scripts/check.sh` は、無いときと lockfile が変わったときに自動で入れる）。

`NODE_ENV` はコンテナに設定しない。`next dev` / `next build` が自分で決める（`development` に固定すると `npm run build` が失敗する）。

## 版の指定

版の数字は、次のファイルにだけ書く。ほかの場所と文書には書かない（[020](changes/020-single-version-source/)）。

| 対象 | 正 | 読む側 |
|------|----|--------|
| Node.js | `web/package.json` の `engines.node`。`<メジャー>.x` の形で書く（`init-env.sh` が読めるのはこの形だけ） | CI の `setup-node`、Vercel（プロジェクトの設定より優先される）、開発コンテナ（`init-env.sh` が `.devcontainer/.env` に書き、build の引数で渡す） |
| Supabase CLI | `web/package.json` の `devDependencies`。範囲ではなく 1 つの版に固定する | CI も開発コンテナも、`npm ci` で入った `web/node_modules/.bin/supabase` を使う |
| Playwright | `web/package-lock.json` | 開発コンテナの build（OS ライブラリを入れるとき） |

Node.js のメジャーを上げるときは、`@types/node` も合わせる。Node.js か Playwright の版を変えたら、開発コンテナを作り直す。GitHub CLI はコンテナに入れない。ホストの `gh` を使う。

## ローカル Supabase

| 項目 | 値 |
|------|-----|
| Studio | http://127.0.0.1:25323 |
| API | http://127.0.0.1:25321 |
| DB | postgresql://postgres:postgres@127.0.0.1:25322/postgres |
| Mailpit（ログインのコードなど、手元のメールが届く） | http://127.0.0.1:25324 |
| 未使用サービス | Storage / Realtime / Vector / Edge Runtime は切ってある |

ポートは 32768 より小さい番号にする。それ以上は Linux が外向きの通信に自動で割り当てる範囲で、先に使われると `supabase start` が失敗する（[025](changes/025-supabase-ports/)）。

`web/.env.local`（git 管理外）は URL と anon キー。変数の一覧は [tech-stack.md](tech-stack.md#環境変数)。

## ファイル

| ファイル | 役割 |
|----------|------|
| `.devcontainer/Dockerfile` | Node.js の開発イメージ。git / Docker CLI / Playwright（chromium）の OS ライブラリ。ユーザーは `node` |
| `.devcontainer/docker-compose.yml` | Dev Container とホスト CLI で共有。`docker.sock`、`network_mode: host` |
| `.devcontainer/init-env.sh` | ホストで `.devcontainer/.env` を書く（`LOCAL_WORKSPACE_FOLDER` / `DOCKER_GID` / `NODE_VERSION`） |
| `.devcontainer/devcontainer.json` | Dev Container 用（Cursor / VS Code）。上記 compose の `app` サービスを参照 |
| `scripts/in-container.sh` | ホストからコンテナの中でコマンドを実行する |
| `scripts/check.sh` | CI と同じ検証を手元で実行する（`web` / `db` / `e2e` / `all`） |

## 同一 LAN のスマホから見る

WSL2 は NAT のため、PC の `localhost:3000` だけでは同一 Wi-Fi のスマホに届かない。公開は一時的にし、確認が終わったら戻す。

**公開する**

1. 開発サーバを LAN 向けに待ち受け、スマホからの HMR を許可する。
   - `web/package.json` の `dev` を `next dev --hostname 0.0.0.0` にする（戻すときは `next dev --hostname 127.0.0.1`）
   - `web/next.config.ts` に `allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"]` を入れる
2. コンテナ内 `web/` で `npm run dev`（`http://localhost:3000`）
3. Windows の **管理者 PowerShell**（リポジトリルート）:

```powershell
powershell -ExecutionPolicy Bypass -File .devcontainer/expose-lan.ps1
```

4. スクリプトが表示する `http://<PCのIPv4>:3000` をスマホで開く。PC の `localhost` はそのまま使える。メールのログイン／登録は Next.js 経由なので、この URL でも使える。コードのメールは、PC で [Mailpit](#ローカル-supabase) を開いて見る。Google / LINE は LAN IP では使わない。

**元に戻す**

1. Windows の **管理者 PowerShell**:

```powershell
powershell -ExecutionPolicy Bypass -File .devcontainer/unexpose-lan.ps1
```

   3000 番の portproxy と、名前が `Our Mahjong History dev 3000` のファイアウォール規則だけを外す。
2. 開発サーバを localhost だけにする。`web/package.json` の `dev` を `next dev --hostname 127.0.0.1` に戻し、`web/next.config.ts` の `allowedDevOrigins` を外す。

スクリプトは `.devcontainer/expose-lan.ps1`（公開）と `.devcontainer/unexpose-lan.ps1`（戻す）。
