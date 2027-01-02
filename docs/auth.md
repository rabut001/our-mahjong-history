# 認証

ログイン・登録・OAuth の仕組みと設定。画面は [ui/auth.md](ui/auth.md)。退会は [overview.md](overview.md#退会墓石)。環境変数は [tech-stack.md](tech-stack.md#環境変数)、シークレットの置き場と入れ替え方は [tech-stack.md](tech-stack.md#鍵と証明書)。

Supabase Auth を使う。

- 方式: Google、LINE、メールに届く[コード](#メールのコード)（[経路の一覧](#ログインの経路)）
- ほぼ全ページで認証必須（未認証はログインへリダイレクト）。決まりは[ログインの確認](#ログインの確認)
- 登録すると、DB の trigger が `profiles` を 1 行作る。表示名とアイコンの決まり方は [er.md](er.md#登録のときの名前)。`user_metadata` には[大きさの上限](er.md#登録のときに届く情報の大きさ)がある

## ログインの確認

| 要求 | 要求の入口（`web/src/proxy.ts`） | その中 |
|------|----------------------------------|--------|
| 画面 | Auth に聞き、ログイン中でなければログインへ送る | `requireActiveProfile` など（`web/src/lib/data/auth.ts`） |
| Server Action | ログインの Cookie が無ければ断り、ログインへ送る。画面ではないパス（画像など）に送られたものも同じ。Cookie があれば、Auth に聞かずに通す | DB に触る前に、`requireSession` か `requireActiveProfile` を通す。ログインが終わっていれば、ログインへ送る |

- Server Action をその中で確かめるのは、2 つの理由から。画面を開いたままログインが終わっても、押すとログイン画面へ移れる。Auth が止まっていても、すぐに[ログアウト](#ログアウト)できる
- その中で確かめない Server Action は、ログイン用とログアウト用の 5 つだけ。一覧と、ほかがすべて確かめていることは、`web/src/lib/data/server-actions.test.ts` で見る。Supabase のクライアントを作ってよいファイルの一覧も、そこで決める
- ログインへ送るときは、元の画面を[戻り先](#戻り先)に付ける。Server Action では、押した画面
- 入口が Server Action を断るときは、401 と、行き先を入れた `x-action-redirect` を返す。画面の部品は、ふつうのリダイレクトを読めないため。Next.js の中で使われているヘッダーで、公開された仕様ではない。Next.js の版を上げたら、[E-31 と E-37](e2e-cases.md#認証) で見る
- Auth の返事を待つのは、やり直しも含めて 1 回の確認で 10 秒まで、[ログアウト](#ログアウト)で 5 秒まで（`web/src/lib/supabase/auth-limit.ts`）。返事が無いときは、ログイン画面へ送るが、ログインが終わったとは扱わない。Cookie は残し、Auth が戻ればそのまま使える。更新の途中で打ち切っても、同じ Cookie でもう一度更新できる
- ログインの更新が混雑（429）で断られたときも、返事が無いときと同じに扱う。その場ではやり直さず、すぐにログイン画面へ送る。Cookie は残し、混雑が収まればそのまま使える（`web/src/lib/supabase/client.ts`）。ほかの理由で断られたときは、ログインが終わったものとして、Cookie を消す

## ログインの経路

使うのは次の 3 つだけ。どれで入っても、できることは同じ。

| 経路 | 画面 | 確かめるもの | 本番・検証用 | 手元・CI |
|------|------|--------------|--------------|----------|
| [Google](#google-と-line) | `/login`、`/signup` → `/auth/callback` | Google でのログイン。戻ってきた `code` を、始めたブラウザで引き換える | 有効 | 無効 |
| [LINE](#google-と-line) | 同上 | 同上（LINE） | 有効 | 無い |
| [メールのコード](#メールのコード) | `/login/email`、`/signup/email` | そのアドレスに届いた 8 桁のコード | 有効 | 有効 |

- ログインせずに開けるのは、この表の 5 つのパスだけ（`web/src/lib/supabase/paths.ts` の `isPublicPath`）
- Google で登録したアドレスに、メールのコードで入ると、同じ利用者になる。LINE で登録した人がメールで入ると、別の利用者になる（[案内](ui/auth.md#表示名の登録display-name)）

Supabase Auth にあるほかの経路は使わない。画面を作らないだけでなく、次の方法で閉じる。

| 使わないもの | 閉じ方 |
|--------------|--------|
| パスワードでの登録とログイン、再設定 | DB が、パスワードをいつも[空にする](er.md#auth-の利用者)。Auth の API で付けても残らない |
| メールのリンク | [文面](#メールの文面)に、リンクを載せない。URL のハッシュに付いた値も使わない |
| 招待、再設定、再認証のメール | 文面に、リンクもコードも載せない |
| メールアドレスの変更 | DB が[断る](er.md#auth-の利用者)。文面に、リンクもコードも載せない |
| 電話番号 | 電話番号では、ログインも登録もできない。Auth の設定で決める（置き場は下の行と同じ） |
| 匿名、パスキー、Web3、SAML、Google / LINE 以外のサービス、ほかの発行元のトークン、手動でのアカウントの連携、多要素認証の登録 | Auth の設定で無効にする。手元は [`config.toml`](../supabase/config.toml)、本番と検証用は [Dashboard](#本番と検証用の設定を揃える) |

閉じられないものが 1 つある。Google でのログインを有効にしている間は、Google の ID トークンを Auth の API に直接渡しても、ログインできる（`POST /auth/v1/token?grant_type=id_token`）。アプリは使わないが、これだけを止める設定は見当たらない。

- 確かめるものは、画面からの Google と変わらない。Auth が、ID トークンの署名、発行元、宛先（このアプリのクライアント ID）、期限を見る。Google で本人がログインしないと、このトークンは手に入らない
- できることも、画面からの Google と同じ。同じ利用者になる

経路を足す・やめるときは、この 2 つの表と上の段落、`config.toml`、本番と検証用の設定を、同じ変更で直す。

## OAuth

ローカルでは有効化しない。クレデンシャルはコミットしない。本番は Supabase Cloud の Dashboard（Google は標準プロバイダ、LINE は Custom **OAuth2**（Manual）。Auto-discovery / OIDC は使わない。LINE の Web 用 ID トークンは HS256 で、Custom OIDC の ES256 検証に落ちる）。Google / LINE のクライアントは、本番と検証用で別のものを使う。リダイレクト先は、それぞれのプロジェクトの `https://<ref>.supabase.co/auth/v1/callback`（ref は [tech-stack.md](tech-stack.md#デプロイ)）。検証用は、Google Cloud のプロジェクトごと分け、公開ステータスは「テスト中」。LINE は本番と同じプロバイダーの別のチャネルで、「開発中」のまま公開しない（公開すると戻せない）。

| 項目 | Google | LINE |
|------|--------|------|
| 種別 | 標準プロバイダ | 標準に無い。Custom **OAuth2**（Manual） |
| `provider` | `google` | `custom:line`。iPhone の自動ログイン失敗を避けるため、認可 URL に `disable_ios_auto_login=true` を付ける（Google には付けない） |
| 設定場所 | `config.toml` の `[auth.external.google]`（`enabled = false`）。本番 Dashboard | 本番 Dashboard の Custom Providers。identifier は `custom:line`。種別は OAuth2 / Manual。`config.toml` には書けない（`[auth.third_party.custom]` は、ほかの発行元のトークンを受け入れる設定で、別のもの） |
| シークレット | `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`（本番）。`client_id` は Google のクライアント ID | LINE チャネル ID / チャネルシークレット（Dashboard。リポジトリに置かない） |
| メールなし | 不可（既定） | あり得る。Dashboard で email optional。表示名は `name` 必須。scopes は `openid profile`（空だと LINE が `INVALID_SCOPE`） |

LINE の Custom OAuth2（Manual endpoints。本番 Dashboard。Auto-discovery は使わない）:

| 項目 | 値 |
|------|-----|
| Identifier | `custom:line` |
| 種別 | **Manual configuration**（Auto-discovery (OIDC) ではない） |
| Scopes | `openid profile`（必須。空にしない。メールが要るときだけ `email` を足す） |
| Issuer | `https://access.line.me`。保存すると、表示が消える。この種別では使われない |
| Authorization | `https://access.line.me/oauth2/v2.1/authorize` |
| Token | `https://api.line.me/oauth2/v2.1/token` |
| Userinfo | `https://api.line.me/oauth2/v2.1/userinfo` |
| JWKS URI | `https://api.line.me/oauth2/v2.1/certs`。この種別では使われない |

## メールのコード

メールでの登録とログインは同じ流れで、届いた 8 桁のコードを入れる。画面は [ui/auth.md](ui/auth.md#メールアドレスでのログイン)。パスワードは[持たない](er.md#auth-の利用者)。

- Server Action から `signInWithOtp` で送り、`verifyOtp`（`type: "email"`）で確かめる（`web/src/lib/data/auth-actions.ts`）。スマホの LAN プレビューでも、ブラウザが `127.0.0.1` の Auth に直接届く必要はない
- `signInWithOtp` には、アドレスだけを渡す。`shouldCreateUser: false` は、登録の有無で応答が変わるので使わない。`data` と `emailRedirectTo` も使わない
- コードは、申し込んだのと違うブラウザでも使える。画面を閉じても、アドレスとコードを入れ直せば続けられる
- 送る間隔が短くて断られたとき、前のコードはまだ使える。送り直せたら、前のコードは使えない
- 登録の有無と、断られた理由は、画面に出さない。Auth は、コードの誤り、期限切れ、使用済みを、どれも `otp_expired` で返す
- 確かめた後、表示名を決めていない人は、先に[表示名の登録](ui/auth.md#表示名の登録display-name)へ進む。ほかの画面と Server Action からも送る（`web/src/lib/data/auth.ts` の `requireActiveProfile` と、トップの `getHomePageData`）。画面や Server Action を足すときは、表示だけの画面でも、どちらかを通す
- 送るときは、先に[ロボット対策の確認](#ロボット対策の確認)をする。コードを確かめるときはしない

メールの確認は、どの環境でも有効。本番と検証用のメールは自前の SMTP で送る（Supabase の標準のメールは、チームのアドレスにしか届かず、1 時間に 2 通まで）。検証用も本番と同じサーバーとアカウントで、差出人の名前だけ変える。手元のメールは外へ出ず、Mailpit（`http://127.0.0.1:25324`）に届く。

## 総当たりと連打への守り

次を組み合わせる。1 つを変えるときは、ほかの値と合わせて決め直す。

| 守り | 決まり | 置き場 |
|------|--------|--------|
| コードの桁数 | 数字 8 桁 | Auth の設定（`config.toml` の `otp_length`） |
| コードの期限 | 送ってから 10 分。1 回だけ使え、送り直すと前のコードは使えない | Auth の設定（`otp_expiry`） |
| 同じ宛先に続けて送る間隔 | 60 秒（手元は 1 秒） | Auth の設定（`max_frequency`） |
| Auth の回数の制限 | IP アドレスごとに、コードを送るのは 5 分で 30 回、コードを確かめるのは 5 分で 30 回、ログインの更新と Google / LINE の引き換えは 5 分で 150 回。メールを送る数は、全体で 1 時間ごとに数える | Auth の設定（`[auth.rate_limit]`。Dashboard では Rate Limits） |
| [ロボット対策の確認](#ロボット対策の確認) | コードを送るとき | Auth の設定と、Cloudflare |
| [画面への連打の制限](#画面への連打の制限) | ログインとアカウント作成の画面への POST を、IP アドレスごとに 10 分で 20 回まで | Vercel の Firewall |

- まちがえた回数で、アカウントを止めることはしない。ほかの人がまちがえても、本人がいつでも入れるようにするため。代わりに、桁数、期限、回数の制限を組み合わせる
- 本人への案内は、画面の[できなかったときの文](ui/auth.md#メールアドレスでのログイン)と、メールの最初の「誰にも教えない」
- Google と LINE のパスワードや 2 段階認証は、それぞれのサービスが守る

### 画面への連打の制限

Vercel の Firewall の、回数を制限するルール（[文書](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)）。本番と検証用は同じ Vercel プロジェクトなので、ルールも 1 つ。

| 項目 | 値 |
|------|-----|
| 条件（すべて満たす） | Method が `POST`、Request Path が正規表現 `^/(login\|signup)(/\|$)` に合う |
| 動作 | Rate Limit。Fixed Window、600 秒で 20 回、数える単位は IP Address |
| 超えたとき | Deny (403)。Too Many Requests (429) は、選ぼうとすると有料のプランの案内が出る（2027-01-02）。画面に出る文は同じ。Challenge は、確認の画面を開く動作なので、画面の中からの送信には合わない |

- メールでの 1 回のログインは、コードを送るのと確かめるので 2 回。Google / LINE は、始めるときの 1 回。入れ直しや、同じ回線の何人かが続けて入ることを見込んで 20 回にする
- 無料のプランでは、回数を制限するルールは 1 つだけ。ほかに使うときは、どちらを残すかを決める

入れるときは、次の順に行う。

1. Vercel のプロジェクトの Firewall → Configure → New Rule で、上の条件に「Environment が Preview」を足し、超えたときを Log にして作る。Review Changes → Publish で反映する
2. 検証用で、ふだんどおりにログインできること、ちがうコードを 20 回を超えて入れると Firewall の画面に記録が出ることを見る
3. 超えたときを Deny に変え、検証用で、止まることと、10 分たつと戻ることを見る
4. Environment の条件を外し、本番に効かせる。ログインできることを見る

ふつうの人が止められたときは、ルールを Log に戻す。アプリの再デプロイは要らない。

## ロボット対策の確認

コードを送るとき（初めてと送り直し）だけ、[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) で確かめる。ほとんどの人には何も見えず、1〜2 秒で終わる。怪しいと見なされた人にだけ、チェックの欄が出る。ほかの操作と、Google / LINE のログインでは使わない。

- ブラウザは、公式のスクリプトでトークンを受け取り、コードを送る要求に付ける（`web/src/lib/turnstile.ts`）。Server Action は、それを `signInWithOtp` の `captchaToken` に渡す
- **確かめるのは Supabase Auth だけ**。Auth で有効にすると、画面を通さない要求も、トークンが無ければ断られる（`captcha_failed`）
- トークンは 1 回だけ使え、5 分で切れる。取り置かず、送るたびに新しく取る
- ブラウザで確認が済まなかったとき（失敗、20 秒待っても終わらない、広告を止める機能でスクリプトが読めない）も、トークンを付けずに送る。Auth で無効なら送れ、有効なら断られて[決めた文](ui/auth.md#メールアドレスでのログイン)が出る。止めたいときに、Auth の設定だけで止められるようにするため
- サイトキー（`NEXT_PUBLIC_TURNSTILE_SITE_KEY`）が無いと、スクリプトを読まず、確認もしない。手元と CI はこの形で、Auth でも無効（`config.toml` の `[auth.captcha]`）

### 有効にする

検証用、本番の順に行う。**必ず、アプリが先、Supabase が後**。逆にすると、メールのコードを誰にも送れなくなる（ログイン中の人と、Google / LINE は影響を受けない）。

1. Cloudflare の Turnstile で、ウィジェットを作る。本番と検証用で別にする。Widget mode は Managed、Pre-clearance は使わない、Hostname は[アプリの URL](#リダイレクト) のホスト名だけ
2. Vercel に、`NEXT_PUBLIC_TURNSTILE_SITE_KEY` としてサイトキーを入れ（[置き場](tech-stack.md#環境変数)）、再デプロイする
3. メールのコードを送れることと、`challenges.cloudflare.com` への通信があることを見る
4. Supabase の Authentication の設定の「Bot and Abuse Protection」で、CAPTCHA を有効にし、Turnstile を選び、シークレットキーを入れて保存する
5. もう一度、コードを送れることを見る。送れなければ、すぐに 4 を無効に戻す

止めるときは、Supabase で無効にする。すぐに効き、アプリはそのままでよい。Turnstile を完全にやめるときだけ、その**後に** Vercel の変数を消して再デプロイする。サイトキーの無いアプリに戻すとき（前のデプロイに戻すときも）は、先に Supabase で無効にする。

### 手元で試す

Cloudflare の[試験用の鍵](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)を使う。Cloudflare への通信が要る。終わったら、どれも元に戻す。

1. `web/.env.local` の `NEXT_PUBLIC_TURNSTILE_SITE_KEY` に、試験用のサイトキーを入れる
2. `supabase/config.toml` の `[auth.captcha]` を `enabled = true` にし、試験用のシークレットキーを渡して起動し直す: `supabase stop && SUPABASE_AUTH_CAPTCHA_SECRET=<鍵> supabase start`

確かめるのは、成功、ブラウザでの失敗、チェックの欄、Auth での失敗、使用済み。この設定のままでは、E2E は通らない。

開発者ツールのスマホ表示では、チェックの欄が小さく見切れる（画素の比の分だけ縮む）。アプリの不具合ではないので、窓の幅を狭めるか、実機で見る。

## Google と LINE

ログインの開始は、サーバーで行う。ブラウザは、Supabase のクライアントを持たない。

1. ボタンを押すと、Server Action（`web/src/lib/data/auth-actions.ts` の `startOAuthAction`）が `signInWithOAuth` を呼ぶ。引き換えに使う値（PKCE）は Cookie に入れ、行き先の URL だけをブラウザに返す
2. ブラウザは、その URL（Supabase の `/auth/v1/authorize`）を開き、Google か LINE の画面へ進む
3. `/auth/callback` に戻ると、サーバーが `code` を Cookie の値と合わせて引き換える

- 始められるのは、アプリの画面からだけ。Next.js が、Server Action の送信元（`Origin`）を、アプリのホスト名と比べる。`Origin` の無い要求と、`null` の要求は、始めずに断る
- 戻り先の `/auth/callback` は、その `Origin` から作る。受け付けるかは、Supabase が[許可リスト](#リダイレクト)で決める

`/auth/callback` は、戻ってきた `code` だけをログインに使う。`code` が無いとき、失敗したときは、`auth` クエリでログイン／アカウント作成へ戻す。URL のハッシュ（`#` の後）に付いた値は使わない。

## メールの文面

文面の正は [`supabase/templates/`](../supabase/templates/)、件名と割り当ての正は [`config.toml`](../supabase/config.toml) の `[auth.email.template.*]`。本番と検証用には、Dashboard で同じものを入れる。

| Dashboard の名前 | `config.toml` の名前 | 届くとき | 件名 | 本文 |
|------------------|----------------------|----------|------|------|
| Confirm sign up | `confirmation` | コードを申し込んだ人の、メールの確認がまだのとき | 「俺たちの雀歴」ログイン用のコード | `login-code.html` |
| Magic link or OTP | `magic_link` | コードを申し込んだ人の、確認が済んでいるとき | 同上 | 同上 |
| Invite user | `invite` | 使わない | 「俺たちの雀歴」からのお知らせ | `not-used.html` |
| Reset password | `recovery` | 使わない | 同上 | 同上 |
| Change email address | `email_change` | 使わない | 同上 | 同上 |
| Reauthentication | `reauthentication` | 使わない | 同上 | 同上 |

- コードのメールは、初めての人にも 2 回目からの人にも、同じ件名と文面で送る
- アプリの名前は、件名でも本文でも「俺たちの雀歴」とかぎ括弧で囲む。画面にあまり出ないので、アプリの名前だと伝わるようにする
- 最初の行に「誰にも教えない」と書く。件名にはコードを入れない。通知の一覧に、コードだけが出ないようにする
- リンクは載せない。ログインは、コードを入れて行う
- 文面に差し込むのは `{{ .Token }}` だけ。申し込むときに届く情報（`.Data`）は使わない
- 使わない手続きのメールにも、文面を用意する。Supabase の初めの文面には、リンクやコードが入っているため。アプリからは申し込まないが、Auth の API には残る。コードは載せない
- Security の通知メール（Password changed など）は、すべて切ったままにする

### Dashboard に写す

検証用、本番の順に行う。文面を変えたときも同じ。

1. Authentication → Emails → Templates で、6 つのそれぞれに、上の表の件名と、ファイルの中身をそのまま貼って保存する。画面の名前は変わることがある
2. Authentication → Sign In / Providers → Email で、コードの期限を 600 秒、桁数を 8 にして保存する
3. `supabase config diff --remote=<ref>`（[読み取りだけ](#本番と検証用の設定を揃える)）で、`auth.email` の期限、桁数、件名が `config.toml` と同じことを見る。本文は比べられない
4. 本文を目で見る。6 つとも、Dashboard の表示をファイルと見比べる。コードのメールは、自分のアドレスで申し込み、届いたメールの件名と本文も見る

## Cookie

ログインの情報は、サーバーだけが読む Cookie に入れる。ブラウザのスクリプトからは読めない。Cookie の決まりは `web/src/lib/supabase/cookies.ts`、書く所は `client.ts`。

| 名前 | 中身 | 消えるとき |
|------|------|------------|
| `__Host-omh-auth`。長いときは `.0`、`.1` … に分かれる | アクセストークン、更新用のトークン、期限。利用者の情報は入れない。要るときは Auth に聞く | [ログアウト](#ログアウト)したとき、使えなくなったとき。使わなければ 400 日 |
| `__Host-omh-auth-code-verifier` | Google / LINE で始めたログインを、同じブラウザで終えるための値（PKCE） | ログインできたとき。または 10 分 |
| `__Host-omh-oauth-from` | 始めた画面（`login` か `signup`）。失敗したときに戻す | `/auth/callback` に戻ったとき。または 10 分 |

- どれも `HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/` で、`Domain` は付けない。消すときも同じものを付ける。`Secure` が無いと、`__Host-` の付いた Cookie は消えない
- 手元と CI では、`Secure` を付けず、名前の `__Host-` を外す。見分けるのは、Supabase の URL（`NEXT_PUBLIC_SUPABASE_URL`）が `http://` かどうかだけ。それ以外は必ず付ける。付けるべきでない所で付くと、ログインできないので気づく
- Google / LINE のトークンは、Auth から届いた所で捨てる（`web/src/lib/supabase/server-fetch.ts`）。アプリは使わない
- 途中の値が 10 分なのは、Auth が、始めてから 5 分を過ぎたログインを断るため
- Cookie を足すときも、同じ `options` を使う

### 前の名前の Cookie

`sb-<ref>-auth-token…` と `omh_oauth_from` は、前に使っていた名前。読まずに、どの画面を開いても消す（`web/src/lib/supabase/update-session.ts`）。残りうるのは、名前を変えてから 400 日。過ぎたら、消す処理を外してよい。

## ログアウト

終わらせる範囲は、操作ごとに決まっている。Server Action を範囲ごとに分け、画面からは範囲を受け取らない（`web/src/lib/data/`）。

| 操作 | 終わらせるログイン | Server Action |
|------|--------------------|---------------|
| [プロフィール](ui/community.md#プロフィール)の「ログアウト」、[表示名の登録](ui/auth.md#表示名の登録display-name)の「戻る」 | 押した端末だけ | `signOutToLoginAction` |
| プロフィールの「すべての端末からログアウト」 | 押した端末も含めた、すべての端末 | `signOutAllDevicesAction` |
| [退会](overview.md#退会墓石)と、その続き | すべての端末。DB が、退会と一緒に消す | `withdrawAccountAction`、`finishWithdrawalAction` |
| 退会が終わっていない人への[案内](ui/community.md#トップcommunities)の「ログアウト」 | すべての端末 | `signOutEverywhereAction` |
| ログインし直したとき | そのブラウザの、前のログインだけ | `verifyLoginCodeAction` と `/auth/callback` |

- 1 回のログインを、1 つの端末と数える。同じスマホでも、別のブラウザは別の端末になる
- ログアウトすると、Auth がそのセッションを消す。発行済みのトークンは、期限が残っていても、画面でもデータ API でもすぐに使えなくなる。画面は `getUser` が、データ API は[入口の関数](er.md#データ-api-の入口)が、セッションが続いているかを確かめる
- Auth への要求が失敗しても、押した端末の [Cookie](#cookie) は必ず消し、ログイン画面へ進む。Auth を待つのは、トークンの更新も含めて 5 秒まで。失敗は[ログ](tech-stack.md#失敗した要求の記録)に残る。Cookie が消えるので、その端末からは、もう使えない
- 「すべての端末からログアウト」だけは、できなかったことを画面に出す。ほかの端末がログインしたまま残ったことに気づけて、やり直せるように、Cookie は残す
- ログインし直したときは、新しいログインができた後に、前のものを終わらせる。できなくても、新しいログインは続ける

## ログインの期限

ログインに期限は付けない。一度ログインした端末は、ログアウトするか、400 日使わないまで、ログインしたままになる。同時にログインできる端末の数にも、上限は無い。

- 理由: 対局の合間に、スマホですぐ記録できることを優先する。扱うのは対局の記録だけ。Supabase で期限や端末の数を決める[設定](https://supabase.com/docs/guides/auth/sessions)は、有料のプランにしか無い
- 代わりに、すべての端末をいつでも[ログアウト](#ログアウト)できるようにする。アクセストークンは 1 時間で切れ、更新用のトークンは 1 回使うと替わる。古いものがもう一度使われると、そのログインは終わる（`config.toml` の `enable_refresh_token_rotation`）
- 決め直すのは、有料のプランにしたとき、対局の記録のほかに本人の情報を扱うとき

### Google と LINE のログインとの関係

Google と LINE に本人かを確かめるのは、ログインするときの 1 回だけ。その後は、アプリのログインと、Google / LINE のログインは、互いに関わらない。

| 起きたこと | アプリのログイン |
|------------|------------------|
| Google / LINE からログアウトした、パスワードを変えた、アプリとの連携を解除した | 続く。終わらせるには、アプリで[ログアウト](#ログアウト)する |
| アプリからログアウトした | 終わる。Google / LINE のログインは残るので、同じブラウザでは、パスワードを聞かれずに、またログインできることがある |

- 理由: Google / LINE の側の変化を、アプリは受け取っていない。受け取るには、渡されたトークンを持ち続ける必要があり、[捨てる](#cookie)と決めている
- Google / LINE のアカウントを他人に使われたときは、先にそのサービスで取り戻し、次にアプリで「すべての端末からログアウト」を押す

### 端末をなくしたとき

1. なくした端末で、Google、LINE、メールにログインしたままなら、それぞれのサービスの画面で、その端末をログアウトする。残っていると、その端末から、またログインできるため
2. 別の端末で、いつもの方法でログインする
3. トップの「編集」からプロフィールを開き、「すべての端末からログアウト」を押す。なくした端末は、すぐに使えなくなる。今使っている端末も、ログインし直す

本人がログインできないときは、本人からの頼みだと確かめてから、開発者が Supabase の SQL Editor で、その人のすべてのログインを終わらせる。

```sql
-- 先に、その人の auth_user_id を調べる（同じ表示名の人がいることがある）
select id, auth_user_id, display_name, created_at from public.profiles where display_name = '<表示名>';
delete from auth.sessions where user_id = '<auth_user_id>';
```

## 認証の記録

Supabase Auth の記録（Audit Logs）を DB に書く設定（Dashboard の Authentication → Audit Logs）は、本番も検証用も切ったままにする。書くと、`auth.audit_log_entries` にメールアドレスが残り続け、退会しても消えない。登録やログインの記録は、短い期間だけ残る [Auth のログ](tech-stack.md#ログ)で見る。

- 入れるときは、退会した人の行を消す仕組みを先に作る
- 手元では書かれる

## 戻り先

画面の戻り先を URL で受け取るのは、ログインの後の `next` と、ユーザ詳細の「戻る」の `from`。どちらも `web/src/lib/supabase/paths.ts` の `safeReturnPath` を通し、返った値だけを使う。戻り先を受け取る所を足すときも同じにする。

- 使うのは、アプリの中のパスだけ。クエリとハッシュは残す
- Server Action からログインへ送るときの戻り先は、要求の入口が、要求の URL から作って渡す（`RETURN_PATH_HEADER`）。ブラウザが付けた同じ名前の値は、どのパスでも、入口で消す
- URL として解釈した後の値で見分け、解釈した後の値を返す。受け取った文字はそのまま使わない。日本語は符号になる
- 次のときは使わず、決まった画面（指定が無ければトップ）へ行く: ほかのサイト、パスではないもの、空、同じ名前で 2 つ以上、区切りが続くなど読み方が 1 つに決まらないパス、ログイン・アカウント作成・`/auth/` の画面、Vercel が受け付ける URL の長さ（14 KB）を超えるもの

## リダイレクト

Google / LINE から戻る先。メールのコードでは使わない。ローカルの許可リストは `config.toml` の `additional_redirect_urls`:

- コールバックパス: `/auth/callback`
- ローカル: `http://127.0.0.1:3000/auth/callback`、`http://localhost:3000/auth/callback`
- 本番: Dashboard で、`https://our-mahjong-history.vercel.app` を Site URL に、`/auth/callback` を付けたものを Redirect URLs に入れてある
- 検証用: 本番と同じ形で、`https://our-mahjong-history-git-staging-rabut001s-projects.vercel.app` を入れてある。`staging` ブランチの固定の URL

## 本番と検証用の設定を揃える

片方の認証の設定を変えたら、もう片方も合わせる。`supabase config diff --remote=<ref>` で、Cloud の設定と `config.toml` の違いを読み取りだけで出せる。両方の結果を比べる。シークレットの値は出ないが、SMTP のアドレスは出るので、結果をリポジトリに置かない。

違ってよいもの: Site URL、Redirect URLs、SMTP の差出人の名前、Google / LINE のクライアント ID とシークレット、Turnstile の鍵。

それ以外は同じにする。特に見るもの:

| 項目 | 本番の値 |
|------|----------|
| メールでの登録 / メールの確認 | 有効 / 有効 |
| パスワードの長さ・文字の種類 | `config.toml` と同じ（6 文字以上、指定なし）。パスワードは[持たない](er.md#auth-の利用者)ので、使われない |
| メールの再送の間隔 | 60 秒（手元は 1 秒） |
| [回数の制限](#総当たりと連打への守り)（Rate Limits） | `config.toml` の `[auth.rate_limit]` と同じ。1 時間に送るメールの数だけは、手元の値に合わせず、本番と検証用で同じにする |
| メールのコードの桁数 / 期限 | 8 桁 / 10 分（`config.toml` と同じ） |
| メールの件名と文面 | [`supabase/templates/`](#メールの文面) と同じ |
| [使わない経路](#ログインの経路)（匿名、電話番号、パスキー、Web3、SAML、手動での連携、多要素認証など） | 無効 |
| [ロボット対策の確認](#ロボット対策の確認)（CAPTCHA） | 有効。Turnstile（手元は無効） |
| Google | 有効。メールアドレスなしは不可 |

Custom Providers（LINE）、メールの本文と、Google の「メールアドレスなし」などの一部の項目は、このコマンドでは比べられない。Dashboard を見比べる。LINE の値は[上の表](#oauth)。
