# 技術構成

使っている技術、コードの層、データアクセス、テストと CI。認証は [auth.md](auth.md)、開発環境は [environment.md](environment.md)。

## 概要

| レイヤ | 技術 | 備考 |
|--------|------|------|
| フロントエンド | Next.js 16 + React 19 | App Router。React Server Components を基本とし、操作のある部分だけ Client Component |
| 言語 | TypeScript | `strict: true` |
| スタイリング | Tailwind CSS 4 | モバイルファースト。トークンは `web/src/app/globals.css` の `@theme` |
| DB / Auth | Supabase | PostgreSQL + Auth + RLS。`pg_cron` で、退会した人の Auth が残っていれば片付ける |
| デプロイ | Vercel | 本番はコンテナ化しない |
| ローカル開発 | Docker | Node.js の開発コンテナ。ホストに Node は置かない。版の正は [environment.md](environment.md#版の指定) |

---

## データアクセス

- 独自の REST / Route Handler による CRUD API は作らない。データ API は Supabase（PostgREST + RLS）
- **読み取り**: React Server Components から Supabase クライアント
- **更新**: Server Action 内で Supabase クライアントを呼ぶ（薄いラッパー）
- RLS だけでは循環する更新（麻雀グループの作成・参加、退会など）と、途中で失敗すると中途半端な状態が残る更新（試合とポイントの補正の保存、大会の削除）は、同じ経路で `supabase.rpc`（[Postgres 関数](er.md#関数)）を呼ぶ
- 認証セッションは `@supabase/ssr`（[Cookie](auth.md#cookie)）。クライアントは `web/src/lib/supabase/client.ts` の `createSupabaseClient` だけで作り、サーバーだけで使う
- アプリは、いつもログイン中の本人として Supabase を呼ぶ。管理用のキー（secret / service_role）は使わないので、環境変数にも置かない。退会も [`withdraw_account`](er.md#rpc) で終わる

## DB の変更

- スキーマの変更は、必ず `supabase/migrations/` の SQL で行う。Dashboard から直接変えない
- 表・シーケンス・関数を足す・消すときと、権限を変えるときは、`supabase/ci/check-grants.sql` の一覧も直す（[権限の付け方](er.md#権限の付け方)）
- 変えたら型を作り直す: `supabase gen types typescript | web/node_modules/.bin/prettier --parser typescript --no-semi > web/src/lib/supabase/database.types.ts`。CLI は整形せずに出力するので、差分を読めるように整形する

## 応答の種類

本文のある応答には、`Content-Type` を付ける。文字の応答なら、文字コード（`charset=utf-8`）も付ける。画面、静的ファイルは Next.js が付ける。付かないものは、次で補う。補えないものは、表の下に書く。

| 応答 | 付ける所 |
|------|----------|
| `proxy` でのリダイレクト | `web/src/lib/supabase/update-session.ts`。手元と CI だけ（下） |
| 画面のデータ（RSC） | `web/next.config.ts` の `headers`。`rsc` のヘッダーがある要求が対象。本番と検証用では、前もって作る画面だけ（下） |
| Route Handler | 今は `/auth/callback` だけで、いつも本文の無いリダイレクトなので、種類は要らない。本文のあるものを足したら、`web/next.config.ts` の対象から外し、その中で付ける |

Server Action の応答には、アプリから種類を付けない。`headers` は、結果を見ずに要求だけで決まるので、次の 3 つを分けられない。

| Server Action の結果 | 応答 |
|----------------------|------|
| 画面を移る | 移る先の画面のデータが入る。種類も文字コードも、上の表のとおりに付く |
| 画面を移るが、移る先のデータが無い | 本文は空で、種類も無い。ブラウザは、種類が無いことを見て、移る先を開き直す。**ここに種類を付けると、移れずにエラーの画面になる** |
| 画面を移らない（入力の誤りなど） | Next.js が付ける `text/x-component` だけで、文字コードは付かない。形式が UTF-8 と決まっているので、文字化けはしない |

画像の変換（`/_next/image`）は使っていないので、止めている（`images.unoptimized`）。要求には 404 の画面を返す。Vercel の上では、Vercel が 400 の短い文を返す。

本番と検証用（Vercel の上）では、次の応答に文字コードが付かない。種類は、どれも正しく付く。

| 応答 | 付かない理由 |
|------|--------------|
| `proxy` でのリダイレクト（`text/plain` か `text/html`） | Vercel が、本文と種類を作り直す |
| 要求のたびに作る画面のデータ（`text/x-component`） | Next.js の付けた種類が、`headers` より優先される |
| 画面を移らない Server Action の結果（`text/x-component`） | 上の表のとおり |
| 末尾の `/` や `//` を直すリダイレクト（`text/plain`） | Vercel が返す |

このままにする（2027-01-03）。初めの 2 つは直せることを検証用で確かめたが、残りは直す手段が見つからない。リダイレクトの本文は、決まった文と、符号にした行き先だけ。画面のデータと Server Action の結果は、アプリの中のプログラムが UTF-8 として読む。どれも文字化けや読み違えは起きないので、直すための仕組みは足さない。本文のある応答を返す処理を足すときは、文字コードまで付ける。

## ブラウザの守り

どの応答にも、次のヘッダーを付ける。画面、リダイレクト、静的ファイル、404、Server Action の応答のどれも同じ。例外は、URL の末尾の `/` を外す転送だけ。Next.js がヘッダーを付ける前に返し、移る先のほかに中身が無い。正は `web/src/lib/security-headers.ts`、付ける所は `web/next.config.ts` の `headers`。

| ヘッダー | 決まり |
|----------|--------|
| `Content-Security-Policy` | 画面が読み込む相手を、下の表に限る。ほかのサイトの枠には表示させない |
| `X-Content-Type-Options` | `nosniff`。[応答の種類](#応答の種類)のとおりに扱わせる |
| `Referrer-Policy` | `strict-origin-when-cross-origin`。ほかのサイトには、アプリの URL のうちホスト名までしか伝えない。`no-referrer` にすると、ブラウザが送信元（`Origin`）を伝えなくなり、Server Action が断られる |

`https://` に限る指定（HSTS）は Vercel が付ける。`http://` を `https://` に読み替える指定（`upgrade-insecure-requests`）は使わない。手元と[スマホでの確認](environment.md#同一-lan-のスマホから見る)は `http://` なので、画面が動かなくなる。

### 読み込む相手

先が増えるときは、[外との通信](#外との通信)とこの表を一緒に直す。

| 種類 | 許すもの |
|------|----------|
| スクリプト | 自分のサイト、画面に埋め込まれたもの、`challenges.cloudflare.com`（[ロボット対策の確認](auth.md#ロボット対策の確認)） |
| 枠（iframe） | `challenges.cloudflare.com` |
| 画像 | 自分のサイト、アイコンの置き場（`googleusercontent.com` と `line-scdn.net` の下）。ほかの場所のアイコンは読まず、名前の 1 文字目を出す |
| スタイル | 自分のサイト、画面に埋め込まれたもの |
| 通信、フォームの送り先、フォントなど、ほかのすべて | 自分のサイト。Google Fonts の書体は、ビルドのときに取り込む |
| `<object>`、`<base>` | 無し |

- 画面に埋め込まれたスクリプトは止めない。Next.js が画面のデータを、React が、読み込みの前に押された送信の受け止め（[E-29](e2e-cases.md#認証)）を、埋め込んで渡すため。1 つずつ見分ける方式（nonce）は、すべての画面を要求のたびに作る形に変えることになるので、使わない
- Google / LINE のログインは、画面の移動で始める。移動はこの表の対象ではないので、先を足さなくてよい
- 開発サーバーでは、スクリプトに `unsafe-eval` も許す（React が開発のときだけ使う）
- 検証用の Preview に出る Vercel のツールバー（`vercel.live`）は許さない。本番と同じ決まりで確かめるため。効かせると、ツールバーは出なくなる

### 知らせるだけのモードと、止めるモード

`CSP_MODE` で切り替える（[環境変数](#環境変数)）。

| `CSP_MODE` | 動き |
|------------|------|
| 無い、`report-only` | ほかのサイトの枠に表示させないことと、`<object>`、`<base>` の決まりだけを効かせる。表の残りは止めず、外れたものをブラウザの開発者ツールに知らせる |
| `enforce` | すべて効かせる |
| ほかの値 | ビルドが失敗する。書き間違いで、知らせるだけのままになるのを防ぐ |

この 3 つは、アプリが使っていないものなので、止めても困らない。`X-Content-Type-Options` と `Referrer-Policy` も、モードによらず効く。

知らせは、開いている人のブラウザの開発者ツールの Console に出るだけで、どこにも送らない。`Content Security Policy` で絞り込む。E2E は、どちらのモードでも、知らせが 1 件でもあると失敗する（[e2e-cases.md](e2e-cases.md#どのケースでも見ること)）。

止めるモードに変える手順。検証用、本番の順に行う。

1. 知らせるだけのまま、PC のブラウザで開発者ツールを開き、Google、LINE、メールのコードでのログイン、アイコンの出る画面、試合の保存を通す。知らせが無いことを見る。メールのコードは、開発者ツールを閉じて送り、送った後に開く。開いたまま送ると、[ロボット対策の確認](auth.md#ロボット対策の確認)が済まず、送れないことがある。開く前の知らせも残っている。検証用では、`vercel.live` と `vercel.com` のものは無視してよい
2. アイコンが、どれも許した置き場にあることを、Supabase の SQL Editor で数える。0 なら進む

   ```sql
   select count(*) from public.profiles
   where avatar_url !~ '^https://([a-z0-9-]+\.)+(googleusercontent\.com|line-scdn\.net)/';
   ```

3. Vercel の Settings → Environment Variables に `CSP_MODE` = `enforce` を足し（検証用は Preview の `staging` だけ、本番は Production）、再デプロイする
4. もう一度 1 を通す。スマホの実機でも、メールのコードを送れることを見る

戻すときは、`CSP_MODE` を消して再デプロイする。急ぐときは、Vercel で 1 つ前のデプロイに戻す。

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
    ├── templates/            # Auth が送るメールの文面（auth.md）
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

`NEXT_PUBLIC_SUPABASE_…` の 2 つは、名前に `NEXT_PUBLIC_` が付くが、サーバーだけで使い、ブラウザには届かない。ブラウザで動くコードから `web/src/lib/supabase/env.ts` の `getSupabaseEnv` を呼ばない。

鍵は、本番も検証用も新しい形式（publishable）を使う。変数の名前は古い形式（anon）のころのまま。古い形式の鍵は、本番も検証用も 2027-01-01 に無効にしたので、入れても 401 になる。古い形式は Supabase が 2027 年の初めに廃止する予定（[文書](https://supabase.com/docs/guides/api/api-keys)）。使い続けるのは、ローカルの `supabase status` の鍵だけ。

| 変数 | 置き場 | 用途 |
|------|--------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | `web/.env.local` / Vercel | プロジェクト URL（ローカルは `http://127.0.0.1:25321`）。`http://` のときだけ、[Cookie](auth.md#cookie) の `Secure` を外す |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 同上 | 公開してよいキー。Vercel には publishable キー、ローカルは `supabase status` の anon キー |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel（本番と検証用で別の値）。ローカルと CI では空 | [ロボット対策の確認](auth.md#ロボット対策の確認)のサイトキー。公開してよい。無ければ確認をしない |
| `CSP_MODE` | Vercel（本番と検証用）。ローカルと CI では空 | [読み込む相手の決まり](#知らせるだけのモードと止めるモード)を、知らせるだけにするか、止めるか。ビルドのときに決まる |

環境変数にしない鍵は、[鍵と証明書](#鍵と証明書)にある。

## 鍵と証明書

鍵を足す・無くすときは、この 2 つの表も直す。値は書かない。

- **置き場は、表に書いた所だけ**。リポジトリ、Issue と PR、CI、ログ、AI との会話には出さない。`NEXT_PUBLIC_` で始まる変数には、公開してよいものだけを入れる
- 本番と検証用で別の鍵を使う。例外は SMTP（[auth.md](auth.md#メールのコード)）
- 期限を決めた入れ替えはしない。使うのは 1 人だけで、入れ替えの間違いでログインが止まるほうが困る。入れ替えるのは、漏れた疑いがあるとき、鍵を見られる人が減ったとき、方式を変えるとき
- アプリのコードでは、暗号の処理をしない。ログインとトークンは Supabase Auth に任せる。自分で作るのは[招待コード](er.md#招待コード-community_invite_codes)だけ

| 鍵 | 方式 | 守るもの | 置き場 |
|----|------|----------|--------|
| publishable キー | 決まった文字列 | 無い。アプリを見分けるだけで、公開してよい。記録は RLS と[権限](er.md#権限の付け方)で守る | Vercel の環境変数 |
| トークンの署名鍵 | ES256（楕円曲線 P-256） | 全員のログインの状態 | Supabase の中だけ。秘密の側は取り出せない。確かめるための公開の側は、誰でも読める |
| Google のクライアントシークレット | 決まった文字列 | Google でのログイン | Supabase の Dashboard、Google Cloud |
| LINE のチャネルシークレット | 決まった文字列 | LINE でのログイン | Supabase の Dashboard、LINE Developers |
| Turnstile のシークレットキー | 決まった文字列 | [ロボット対策の確認](auth.md#ロボット対策の確認)の結果。サイトキーは公開してよい | Supabase の Dashboard、Cloudflare |
| SMTP のパスワード | 決まった文字列 | 利用者へのメールの差出人 | Supabase の Dashboard |
| DB のパスワード | 決まった文字列 | DB のすべて | どこにも置かない。CLI は、ログインの状態でつながる |
| 開発者のログインの状態（Supabase CLI、GitHub CLI） | サービスが出すトークン | 開発者のアカウントでできることのすべて | 開発コンテナ（Supabase CLI）、ホスト（GitHub CLI） |
| 手元の Supabase の鍵 | HS256 など | 無い。手元でだけ通る | `web/.env.local` |
| サイトの証明書（TLS） | サービスが決める | 通信 | Vercel と Supabase の中だけ |
| 保存されたデータの暗号化 | AES-256（[Supabase](https://supabase.com/security)） | DB のディスク | Supabase の中だけ |

GitHub Actions には鍵を登録していない。job ごとに出る `GITHUB_TOKEN` だけを使い、job が終わると使えなくなる。

| 鍵 | 発行 | 入れ替えと、古いものの廃棄 | 漏れたとき |
|----|------|----------------------------|------------|
| publishable キー | Supabase の Settings → API Keys | 新しいキーを作り、Vercel に入れて再デプロイしてから、古いキーを消す | 何もしなくてよい |
| トークンの署名鍵 | Supabase が作る | Settings → JWT Keys で Rotate する。誰もログアウトしない。トークンの期限（1 時間）が過ぎるのを、1 時間 15 分待ってから、古い鍵を Revoke する（[文書](https://supabase.com/docs/guides/auth/signing-keys)） | 待たずに Revoke する。発行済みのトークンは使えなくなる |
| Google のクライアントシークレット | Google Cloud の Clients | 2 つ目を足し、Supabase に入れ、Google でログインできることを見てから、古いほうを Disable して消す（[文書](https://support.google.com/cloud/answer/15549257)） | 同じ手順を、すぐに行う |
| LINE のチャネルシークレット | LINE Developers の「チャネル基本設定」 | 発行し直すと古いものはすぐに使えなくなるので、続けて Supabase に入れる。その間は LINE でログインできない | 同じ手順を、すぐに行う |
| Turnstile のシークレットキー | Cloudflare の Turnstile | ウィジェットの Settings で Rotate Secret Key を押し、新しいものを Supabase に入れ、コードを送れることを見る。古いものは約 2 時間で使えなくなる（[文書](https://developers.cloudflare.com/turnstile/troubleshooting/rotate-secret-key/)） | 同じ手順を、すぐに行う |
| SMTP のパスワード | メールのサービス | 新しいものを作り、本番と検証用の**両方**の Supabase に入れ、メールが届くことを見てから、古いものを消す | 先に古いものを消す。入れ直すまで、メールは届かない |
| DB のパスワード | Supabase の Database → Settings | 発行し直す。アプリも CLI も使っていないので、ほかに直す所は無い | 同じ |
| 開発者のログインの状態 | `supabase login`、`gh auth login` | 使わなくなった端末では、ログアウトする | サービスの画面でトークンを消し、ログインし直す。アカウントのパスワードも変える |
| サイトの証明書、保存の暗号化 | サービスが行う | サービスが行う | サービスの知らせに従う |

漏れた疑いがあるときは、次の順に進める。**リポジトリから消すことより、古い鍵を使えなくすることを先にする**。公開した後に消しても、写しが残っている。

1. 表の手順で、古い鍵を使えなくする。検証用の鍵も同じ場所から漏れていないかを見る
2. 使われた跡を、[ログ](#ログ)と[操作ログ](er.md#操作ログ-activity_logs)で見る。短いものは 1 時間で消えるので、先に控える
3. 漏れた経路を塞ぐ。したことを [changes/](changes/) に残す
4. 利用者の記録やメールアドレスが見られた疑いがあれば、どう知らせるかをユーザーが決める

## ログ

どこに何が残るか。ほかのサービスへは送らない（Vercel と Supabase の Drains は使わない）。期間は、どちらも無料プランのもの。

| 場所 | 残るもの | 残らないもの | 見られる人 | 期間 |
|------|----------|--------------|------------|------|
| [操作ログ](er.md#操作ログ-activity_logs)（DB の表） | 記録を誰が・いつ変えたか | 変更の前後の値、プロフィールの変更、失敗した操作 | 開発者 | 消さない |
| Vercel の実行のログ | 日時、パスとクエリ、応答の状態、ブラウザの種類、サーバーで起きた例外、[失敗した要求](#失敗した要求の記録) | 要求の本文、Cookie | 開発者 | 1 時間（[文書](https://vercel.com/docs/logs/runtime)） |
| Vercel のビルドのログ | ビルドの出力 | 利用者の情報 | 開発者 | 消えない |
| Supabase Auth のログ | 登録、ログインなどの日時と成否、Auth の ID、メールアドレス、呼び出し元の IP アドレス | ログイン用のコード、トークン | 開発者 | 1 日（[文書](https://supabase.com/docs/guides/telemetry/logs)） |
| Supabase の API のログ | 日時、パスとクエリ（行の ID が入る）、応答の状態、IP アドレス、ブラウザの種類 | 要求の本文 | 開発者 | 1 日 |
| DB（Postgres）のログ | エラーと、その SQL。表を変えた SQL | 成功した読み書き。RLS で 0 件になったこと。値は残らないが、制約に合わず断った行だけは、エラーの説明に入ることがある | 開発者 | 1 日 |
| 定期実行の結果（`cron.job_run_details`） | 実行した日時と成否 | 消した人 | 開発者 | 消さない |
| GitHub Actions | CI と点検の出力 | 鍵、利用者の情報 | **誰でも** | 90 日 |

Supabase Auth の記録を、DB にも書く設定は使わない（[auth.md](auth.md#認証の記録)）。

アプリのコードからログに書いてよいのは、処理の名前、ID、エラーのコードと応答の状態だけ。メールアドレス、名前、入力された内容、トークン、鍵は書かない。エラーの文も、値が入ることがあるので、そのまま書かない。

例外が 1 つある。ログインの更新に失敗すると、部品（`@supabase/auth-js`）が、受け取った例外を自分でログに出す。Auth の返した文、コード、応答の状態、コードの場所が入る。アプリからは変えない。

URL は Vercel のログに残るので、利用者が入力した内容を、パスにもクエリにも入れない。画面をまたぐ入力は、[大会の下書き](ui/tournament.md#作成中の下書き)のように画面の中で持ち、サーバーには要求の本文で送る。[ログインのアドレスとコード](auth.md#メールのコード)も同じ。URL に入れてよいのは、行の ID、[戻り先](auth.md#戻り先)のパス、決まった値だけ。

### 失敗した要求の記録

サーバーから Supabase への要求が失敗すると、Vercel のログに 1 行残る。例: `[failure] POST rest/rpc/join_community status=500 code=P0002`。

- 書くのは `web/src/lib/supabase/server-fetch.ts` だけ。サーバーの Supabase クライアントに `fetch` として渡すので、呼ぶ側では書かない
- 処理の名前は、メソッドと、表・関数・Auth の入口の名前。クエリは、値が入るので書かない。`code` は英数字と `_` `-` だけを通し、ほかと、無いときは `unknown`。`status=0` は、応答が無かったこと（Auth は[決めた長さ](auth.md#ログインの確認)で打ち切る）か、別の場所への転送が返ってきたこと
- 読み取りは Supabase のクライアントがやり直すので、1 回の失敗が何行かになることがある
- `/auth/callback` が失敗したときも、同じ形で残す。クエリの `error` は誰でも好きな文字にできるので書かず、見分けた結果（`denied`、`expired`、`oauth`）、`code` が無いときの `no_code`、Supabase のエラーの `code` のどれかを書く

| 起きたこと | 残し方 |
|------------|--------|
| 想定外: つながらない、5xx、権限や制約の違反、鍵の誤り、`/auth/callback` の `oauth` | `error` |
| 想定どおりの拒否: 件数の上限、名前の重複、使用中のものの変更、無効な招待コード、ログイン用のコードの誤り、メールの送りすぎ、ログアウトした後の要求、`/auth/callback` の `denied` と `expired` | `warn` |
| 要求の前の入力の検査（空欄、文字数など）、対象が見つからないこと、画面の移動 | 残さない |

### ログインの `code`

Google / LINE でのログインから戻るとき、`/auth/callback` のクエリに `code` が付く。Vercel のログに残るが、次のとおりで、ログの値からはログインできないので、残ってよい。

- 1 回しか使えず、5 分で期限が切れる（[文書](https://supabase.com/docs/guides/auth/sessions/pkce-flow)）。戻ったときに、すぐ使う
- 使うには、ログインを始めたブラウザの Cookie にある値も要る（PKCE）。この値は URL にもログにも出ない

## 外との通信

| 元 | 先 | 用途 |
|----|----|------|
| ブラウザ | Vercel | 画面、更新 |
| ブラウザ | Supabase Auth | Google / LINE のログインで、画面を移る途中に通る。スクリプトからは通信しない |
| ブラウザ | Google、LINE | ログインの画面。アイコンの画像（`avatar_url` の場所から、見る人のブラウザが直接読む。サーバーは読まない） |
| ブラウザ | Cloudflare（`challenges.cloudflare.com`） | メールでのログインの画面（`/login/email`、`/signup/email`）だけ。[ロボット対策の確認](auth.md#ロボット対策の確認)のスクリプトと欄 |
| Vercel のサーバー | Supabase | 認証とデータ API。ほかへは通信しない。別の場所への転送が返ってきても、追わずに失敗として扱う（`web/src/lib/supabase/server-fetch.ts`） |
| Supabase Auth | Google、LINE、SMTP のサーバー、Cloudflare | ログインの確認、メールの送信、ロボット対策の確認。Cloudflare に渡すのは、トークンと、呼び出し元の IP アドレス |
| GitHub Actions、Vercel のビルド | npm などの配布元 | 依存の取得。Vercel のビルドは、Google Fonts から書体も取り込む |

ブラウザが画面の中で読み込む相手は、[ヘッダーでも限る](#読み込む相手)。
