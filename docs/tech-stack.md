# 技術構成

使っている技術、コードの層、データアクセス、テストと CI。認証は [auth.md](auth.md)、開発環境は [environment.md](environment.md)。

## 概要

| レイヤ | 技術 | 備考 |
|--------|------|------|
| フロントエンド | Next.js 16 + React 19 | App Router。React Server Components を基本とし、操作のある部分だけ Client Component |
| 言語 | TypeScript | `strict: true` |
| スタイリング | Tailwind CSS 4 | モバイルファースト。トークンは `web/src/app/globals.css` の `@theme` |
| DB / Auth | Supabase | PostgreSQL + Auth + RLS。`pg_cron` で、退会時に消し損ねた Auth を片付ける |
| デプロイ | Vercel | 本番はコンテナ化しない |
| ローカル開発 | Docker | Node.js の開発コンテナ。ホストに Node は置かない。版の正は [environment.md](environment.md#版の指定) |

---

## データアクセス

- 独自の REST / Route Handler による CRUD API は作らない。データ API は Supabase（PostgREST + RLS）
- **読み取り**: React Server Components から Supabase クライアント
- **更新**: Server Action 内で Supabase クライアントを呼ぶ（薄いラッパー）
- RLS だけでは循環する更新（麻雀グループの作成・参加、退会など）と、途中で失敗すると中途半端な状態が残る更新（試合とポイントの補正の保存、大会の削除）は、同じ経路で `supabase.rpc`（[Postgres 関数](er.md#関数)）を呼ぶ
- 認証セッションは `@supabase/ssr`（cookie）
- 利用者の Auth の削除だけは Supabase Auth Admin（Server Action から、管理用のキー `SUPABASE_SERVICE_ROLE_KEY` で呼ぶ）

## DB の変更

- スキーマの変更は、必ず `supabase/migrations/` の SQL で行う。Dashboard から直接変えない
- 表・シーケンス・関数を足す・消すときと、権限を変えるときは、`supabase/ci/check-grants.sql` の一覧も直す（[権限の付け方](er.md#権限の付け方)）
- 変えたら型を作り直す: `supabase gen types typescript | web/node_modules/.bin/prettier --parser typescript --no-semi > web/src/lib/supabase/database.types.ts`。CLI は整形せずに出力するので、差分を読めるように整形する

---

## ディレクトリ構成

```
our-mahjong-history/            # リポジトリ名（Our Mahjong History）
├── AGENTS.md                 # AI 向け共通ルールの正
├── docs/
├── scripts/                  # in-container.sh / check.sh / docs-only.sh / staging-db.sh
│   └── held-updates/         # 据え置き中の版の点検
├── chat-exports/             # 会話の個人保管用。開発の参照には使わない
├── .agents/skills/           # AI 共通のスキル
├── .claude/skills/           # Claude Code 用。共通分は .agents/ へのリンク
├── .cursor/skills/           # Cursor 用（export-chat）
├── .devcontainer/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── devcontainer.json
│   ├── init-env.sh           # ホストで .env を書く
│   ├── supabase-alias.sh     # alias supabase=ラッパー
│   └── supabase-workdir.sh   # --workdir を付けて公式 CLI を呼ぶ
├── .github/
│   ├── dependabot.yml        # 依存の自動更新
│   └── workflows/            # ci.yml（db / web / e2e）、held-updates.yml（週 1 回）
├── web/                      # Next.js アプリ
│   ├── src/
│   │   ├── app/              # ルート。読む・並べるだけ
│   │   ├── proxy.ts          # 未ログインはログインへ（cookie セッション更新）
│   │   ├── components/       # 見た目。計算も fetch もしない。共通は `ui/`
│   │   └── lib/
│   │       ├── domain/       # 純関数。React / Supabase に依存しない
│   │       ├── data/         # RSC / Server Action と DB 型の変換
│   │       └── supabase/     # クライアントと生成型 `database.types.ts`
│   ├── e2e/                  # Playwright（正は docs/e2e-cases.md）
│   ├── eslint-rules/         # ローカル ESLint（死んだ type="button"）
│   └── package.json
└── supabase/
    ├── config.toml
    ├── ci/                   # Advisors 除外ラッパー、auth.uid() 静的検査、PostgREST と同時の操作の通し
    ├── migrations/
    └── tests/                # pgTAP。ファイル名は *_test.sql
```

UI は camelCase のドメイン型だけを見る。`database.types.ts` は `lib/data/` と `lib/supabase/` の外に出さない。

---

## テスト

アクセス制御の正は RLS。検証は本物の Postgres（RLS 有効）に対して行う。Supabase クライアントのモックでは権限を担保しない。`test-cases.md` / `calc-cases.md` / `e2e-cases.md` のケースは実装より前に書き、テストはケース ID と 1 対 1 で実装する。

| 層 | ツール | 用途 |
|----|--------|------|
| DB / RLS（主） | pgTAP（`supabase test db`。`supabase/tests/*_test.sql`） | [test-cases.md](test-cases.md)。権限行列、制約、関数。成功より、他グループ・未ログイン・墓石・未所属が失敗することを厚くする |
| DB 静的検査 | `supabase db lint` / `db advisors` / 権限の検査 / `auth.uid()` 検査 | 型、RLS 付け忘れ、`search_path`、表と関数の権限、本人取得。[DB の静的検査](#db-の静的検査) |
| PostgREST（副） | ローカル Auth の JWT + anon キー | [test-cases.md](test-cases.md) の `P-*`。GRANT・RPC 公開・[データ API の入口](er.md#データ-api-の入口) |
| 同時の操作 | 2 つの `psql` 接続 | [test-cases.md](test-cases.md) の `X-*`。ロックと、後から確定した側の判定 |
| アプリ単体 | Vitest | ポイント計算・順位・整形（[calc-cases.md](calc-cases.md)）と、バリデーションなどの純関数（ケースの文書は持たない）。権限には使わない |
| アプリ静的検査 | ESLint / `tsc` / Prettier | 型と体裁。有効な `type="button"` に `onClick` が無いものを落とす |
| 画面 | Playwright | [e2e-cases.md](e2e-cases.md)（通常画面の到達、各表に 1 行）。権限行列の代替にしない |

見た目のピクセル一致と、全画面の Testing Library は CI にしない。確認は 375px の操作。テスト専用の画面は作らない。

### CI

`.github/workflows/ci.yml`。`db` / `web` / `e2e` の 3 つの job で、手元の `scripts/check.sh` と同じ内容を実行する。`web` は Supabase を起動しない。

ドキュメントだけの変更では、`changes` job の判定（`scripts/docs-only.sh`）で 3 つとも飛ばす。飛ばしたものは合格として扱われる。

### 依存の自動更新

[Dependabot](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-version-updates) が、新しい版と脆弱性を見つけて PR を作る。設定の正は `.github/dependabot.yml`。マージは人が決める（[更新 PR の扱い方](development.md#依存の更新-pr)）。

- **対象**: `web/` の npm（Supabase CLI と Playwright を含む）と、GitHub Actions
- **対象外**: Node.js のメジャー（下の点検で見る）、開発コンテナの OS のパッケージ、本番の Postgres。間接の依存は、直接の依存と一緒に上がるときか、脆弱性が見つかったときだけ

上げずに止めている依存（`ignore`）と Node.js のメジャーは、`.github/workflows/held-updates.yml` が週 1 回点検し、1 つの Issue にまとめる（[通知が来たときの進め方](development.md#据え置き中の版の通知)、[決めた理由](changes/022-held-updates-check/README.md#実装で決めたこと)）。一覧の正は `dependabot.yml`。

- 最新版の情報を取得する job には、書き込みの権限を渡さない。Issue に書く job では、npm を動かさない
- 新しいワークフローも、使う Actions を `ci.yml` と同じ書き方にすれば、Dependabot が一緒に上げる

### DB の静的検査

誰がどの行を読み書きできるか（RLS と関数の動き）の正は pgTAP。どのロールに何の権限を付けるか（GRANT）の正は `check-grants.sql` の一覧。静的検査は **定義の形**（付け忘れ・公開範囲）を見るもので、pgTAP の代わりにしない。

| コマンド | 見ること | 見ないこと |
|----------|----------|------------|
| `supabase db lint` | 型、未使用変数、`EXECUTE` の連結（インジェクション） | RLS、`auth.uid()`、引数名、GRANT |
| `supabase db advisors --type security`（`run-security-advisors.sh`） | RLS 未設定、`search_path` 未固定など | 0028 / 0029（DEFINER 関数の公開）。`check-grants.sh` が見る |
| `check-grants.sh` | `public` / `private` のスキーマ・表・列・シーケンス・関数の権限と、既定の権限が、許可の一覧と完全に一致するか。`PUBLIC` / `anon` / `authenticated` / `service_role` を見る | RLS、関数の中身、ほかのスキーマ |
| `check-definer-auth-uid.sh` | DEFINER 関数がユーザー ID を引数に取らず、本体で `auth.uid()` を使うか（trigger は対象外） | 呼んだあと無視する誤用 |

スクリプトは `supabase/ci/`。

- `check-grants.sh` は、一覧に無い権限があっても、一覧にある権限が無くても落とす。`--remote` を付けると、同じ検査を本番に対して行う（[反映の手順](development.md#本番への-migration-の反映)）。`--remote=<ref>` なら、ほかのプロジェクトに対して行う
- 権限の一覧に `anon` と `PUBLIC` の表・関数の行を足さない。未ログインはすべて不可。例外は[データ API の入口](er.md#データ-api-の入口)の関数だけ
- 一覧で `EXECUTE (DEFINER)` を `authenticated` に付けるのは、意図して公開する関数だけ
- `auth.uid()` の検査は、新しい関数も自動で対象になる。例外は `allowlist.json` の `authUidExclude` に書く

---

## デプロイ

| サービス | 役割 |
|----------|------|
| Vercel | Next.js アプリのホスティング（本番。コンテナ化しない）。[our-mahjong-history.vercel.app](https://our-mahjong-history.vercel.app)。デプロイするのは `main`（本番）と `staging`（[検証用の Preview](development.md#検証用の環境で確かめる)）だけ。`web/` に変更がなければビルドしない。同じ commit の Redeploy では必ずビルドする（`web/vercel.json`）。Preview は Vercel Authentication（Standard Protection）で保護し、自分だけが開ける。Root Directory は `web`。独自ドメインは使わない |
| Supabase Cloud | 本番の DB・Auth・RLS。Tokyo の `our-mahjong-history`（`hmkyrdkqqjmomggekxbj`）。メール確認あり。Google / LINE |
| Supabase Cloud（検証用） | 検証用の DB・Auth。Tokyo の `our-mahjong-history-staging`（`jnpboozrkhzhyxbhrbfi`）。本番のデータと鍵は置かない。Postgres の細かい版は本番と違う |
| GitHub | ソースコード管理。公開リポジトリ [rabut001/our-mahjong-history](https://github.com/rabut001/our-mahjong-history) |
| Docker | ローカル開発のみ |

## 環境変数

ローカル: `web/.env.local`（git 管理外）。本番: Vercel の Production。検証用: Vercel の Preview のうち `staging` ブランチだけ。ほかの Preview には入れない。本番の値を Preview に入れない。変えたら、再デプロイするまで効かない。

鍵は、本番も検証用も新しい形式（publishable / secret）を使う。変数の名前は古い形式（anon / service_role）のころのまま。古い形式の鍵は、本番も検証用も 2027-01-01 に無効にしたので、入れても 401 になる。古い形式は Supabase が 2027 年の初めに廃止する予定（[文書](https://supabase.com/docs/guides/api/api-keys)）。使い続けるのは、ローカルの `supabase status` の鍵だけ。

| 変数 | 置き場 | 用途 |
|------|--------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | `web/.env.local` / Vercel | プロジェクト URL（ローカルは `http://127.0.0.1:25321`） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 同上 | 公開してよいキー。Vercel には publishable キー、ローカルは `supabase status` の anon キー |
| `SUPABASE_SERVICE_ROLE_KEY` | 同上（サーバー専用。クライアントに出さない） | 退会時の Auth Admin。Vercel には secret キー、ローカルは `supabase status` の service_role |
| Google client secret / LINE シークレット | **Supabase Dashboard**（Vercel には置かない） | OAuth。本番と検証用で別のもの。リポジトリに置かない |
