# 023 キックオフ

## 決まっていること

2026-12-31 にユーザーと決めた。

| 項目 | 内容 |
|------|------|
| 目的 | 中心は DB の変更（列の追加など）の確認。認証の確認にも使う |
| 構成 | Supabase に検証用のプロジェクトを作り、Vercel の Preview をそちらにつなぐ |
| 分離 | 本番のデータと鍵を、検証用に置かない。Preview に本番の接続情報を入れない |
| 時期 | [021](../021-supabase-cli-v3/) の後、[024](../024-auto-merge-and-claude-fix/) の前 |

## 論点と結論

2026-12-31 にユーザーと決めた。

| # | 論点 | 結論 | 理由 |
|---|------|------|------|
| A | Dependabot の PR でも Preview を作るか | 自動では作らない。確かめたいときだけ、B の方法で写す | 作ると、新しいパッケージがビルド中に検証用の接続情報を読める。写す前に人が選べる |
| B | どの PR で Preview を作るか | `staging` という名前の専用のブランチを 1 つ使う。確かめたい PR のブランチの中身を `staging` に写したときだけ作る。`main` へは元の PR をマージし、`staging` は `main` に入れない | 検証用の DB は 1 つなので、同時に確かめるのも 1 件にする。URL が変わらないので、ログインの戻り先を 1 つ登録すれば済む。接続情報は、Vercel で `staging` ブランチだけに渡せる |
| C | migration をいつ、どう反映するか | 毎回、検証用の DB を `main` の状態（`main` の migration とテスト用のデータ）に作り直してから、PR の migration を反映する（[流れ](../../development.md#db-の変更を確かめる流れ)）。検証用の DB は、いつでも作り直してよい | 本番と同じ「データが入った、1 つ前の状態」から始めないと、列の追加で起きる問題が見えない。取りやめた変更の migration も残らない |
| D | ログインの設定 | Google と LINE のクライアントを、検証用に別に作る。戻り先は固定の URL | 本番の鍵を検証用に置かない |
| E | Preview を見られる人 | 自分だけ。Vercel の保護（Vercel Authentication の Standard Protection）を使う | 外部の人に見せる予定が無い |
| F | 確かめる内容 | ログインと主な画面は毎回。パスワード再設定・退会・Google / LINE は、関係する変更のとき（[一覧](../../development.md#検証用の環境で確かめる)） | 毎回すべて見ると続かない |
| G | 検証用のデータ | スクリプトで入れ直す。アカウントと麻雀グループだけでなく、すべての表に行を入れる。三麻と四麻、ゲスト、退会した人、空の項目など、既存のデータにありうる形を含める。PR の migration より先に、`main` にあるデータを入れる | 行が無い表では、列の追加や制約の変更を確かめたことにならない |

### 進め方の中で決めたこと

ユーザーに見せて進めた。

| 対象 | 決めたこと | 理由 |
|------|------------|------|
| Google のクライアント | Google Cloud のプロジェクトごと、検証用に別に作る。公開状態は「テスト」のまま | 同じプロジェクトに作ると、同意画面の設定を本番と共有し、変更が本番に及ぶ。テストのままなら、登録した人しかログインできない |
| LINE のチャネル | 今のプロバイダーに、チャネルを 1 つ足す。「開発中」のまま公開しない | 開発中なら、チャネルの権限を持つ人しかログインできない。一度公開すると戻せない |
| メール | 本番と同じ SMTP を使う（ユーザーが決めた）。差出人の名前だけ、検証用と分かるものにする | 標準のメールは 1 時間に 2 通までで、登録とパスワード再設定を続けて試せない |
| API の鍵 | 新しい形式（publishable / secret）を使う。環境変数の名前は変えない | 今の形式（anon / service_role）は 2027 年の初めに廃止の予定。本番を切り替える前に、検証用で動くことを確かめられる |
| DB の操作 | 専用のスクリプトを通す。リンク先（本番）は変えず、接続先を毎回 ref で指定する。本番に当たるときは止まる | リンクを付け替えると、戻し忘れたときに `--remote` の意味が変わる |
| `staging` への push で CI を動かすか | 動かさない | 写す commit は、元の PR の CI で同じ検査を受けている |

## 正

| 種類 | ファイル |
|------|----------|
| 確かめる内容と流れ、`staging` の使い方 | [development.md](../../development.md#検証用の環境で確かめる) |
| 構成、環境変数 | [tech-stack.md](../../tech-stack.md#デプロイ) |
| ログインの設定、本番と揃える項目 | [auth.md](../../auth.md#本番と検証用の設定を揃える) |

## 確認した制約

2026-12-31 に確認した。

Supabase:

- 無料プランで持てる有効なプロジェクトは 2 つまで。停止中は数えない。自分が Owner / Administrator の組織をすべて合わせて数える（[文書](https://supabase.com/docs/guides/platform/billing-on-supabase)）。有効なのは本番の 1 つだけなので、作れる
- 7 日間ほとんど使わないと停止する。1 年以内なら Dashboard の「Resume project」で、データと設定ごと戻る（[文書](https://supabase.com/docs/guides/platform/free-project-pausing)）
- 標準のメールは、プロジェクトのチームのアドレスにしか届かず、1 時間に 2 通まで（[文書](https://supabase.com/docs/guides/auth/auth-smtp)）
- Custom Provider は、無料プランで 3 つまで（[文書](https://supabase.com/docs/guides/auth/custom-oauth-providers)）
- anon / service_role の鍵は、2027 年の初めに廃止の予定。日付は決まっていない（[文書](https://supabase.com/docs/guides/api/api-keys)）

Vercel:

- ブランチの URL は `<プロジェクト>-git-<ブランチ>-<スコープ>.vercel.app` で、push しても変わらない（[文書](https://vercel.com/docs/deployments/generated-urls)）。`staging` は `https://our-mahjong-history-git-staging-rabut001s-projects.vercel.app` になる
- Preview の環境変数は、特定のブランチだけに限定できる。変えたら、再デプロイするまで効かない（[文書](https://vercel.com/docs/environment-variables)）
- `git.deploymentEnabled` は、複数に当てはまるとき、1 つでも `true` ならデプロイされる（[文書](https://vercel.com/docs/project-configuration/git-configuration)）
- 同じ commit をすでにデプロイしていると、新しく作らず、前のものを返す（[文書](https://vercel.com/docs/project-configuration/project-settings)）
- 保護のログインの状態は、URL ごとに保たれる（[文書](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)）。Google / LINE の戻り先と、開いている URL を同じにする必要がある
- ブラウザごとに、最初の 1 回は Vercel のログインが要る。スマホも同じ
- 共有リンクなら Vercel のログイン無しで開けるが、リンクを知る人は誰でも開ける。無料プランでは、アカウント全体で 1 つまで（[文書](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/sharable-links)）

LINE:

- 開発中のチャネルにログインできるのは、そのチャネルの Admin か Tester だけ。その開発者アカウントが、LINE アカウントと連携している必要がある。公開すると、開発中には戻せない（[文書](https://developers.line.biz/en/docs/line-login/getting-started/)）

`web/vercel.json` の `ignoreCommand` は、`git clone --depth=10` を模した一時的なリポジトリで試した。別の PR への強制 push ではビルドする。`web/` に差分が無い commit を足したときはビルドせず、前の Preview が残る。アプリの中身は同じなので困らない。

環境変数を入れた後の Redeploy は、同じ commit なので差分が無いと判断され、中止（Canceled）になった。最後に成功した commit と同じときは、必ずビルドするように直した。同じ commit で動くのは Redeploy のときだけ。本番でも、環境変数を変えた後の Redeploy が中止されなくなる。

CLI と、作った検証用のプロジェクト:

- リンクは本番のまま、`--remote=<ref>` だけで検証用につながる。リンクの無いフォルダからでもつながる。DB のパスワードも要らない
- 出力の `Target:` の `production` は、検証用でも付く。どちらが相手かは、名前と ref で見分ける
- 作り直し（`db reset`）で、足した表、`auth.users` の利用者、`pg_cron` の予定も消える。11 秒ほどで終わる
- 鍵は、新旧両方の形式が最初から用意されている。新しい形式で、ログイン、読み取り、退会の Auth の削除ができる
- Postgres は、本番が 17.6、検証用が 17.12。新しく作るときに細かい版は選べない
- 作った直後の既定の権限は、[027](../027-same-db-privileges/) の前の本番と同じ形。migration を反映すると、権限は 167 件すべて一覧と一致した

作った後の設定と動作（2027-01-01）:

- `config diff` で比べると、本番との違いは Site URL、Redirect URLs、SMTP の差出人の名前だけ
- Google と LINE のログイン、メールでの登録、パスワード再設定は、Vercel の保護をかけたまま戻ってこられる。メールのリンクは、申し込んだのと同じブラウザで開く
- 先に Google で登録したアドレスでメール登録をすると、「確認メールを送信しました。」と出るが、メールは届かない。登録済みかどうかを他人に知らせないための Supabase の動きで、本番も同じはず
- Vercel に入れる値を間違えると、次のように見える。鍵の値に変数名を貼ると、ログインが 401 で失敗する。伏せ字（•）ごと Secret key を貼ると、退会で Auth の削除だけが送信前に失敗する
