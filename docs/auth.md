# 認証

ログイン・登録・OAuth の仕組みと設定。画面は [ui/auth.md](ui/auth.md)。退会は [overview.md](overview.md#退会墓石)。環境変数とシークレットの置き場は [tech-stack.md](tech-stack.md#環境変数)。

Supabase Auth を使う。

- 方式: メール + OAuth（Google / LINE。メールを正。OAuth はローカル必須にしない。本番は両方有効）
- ほぼ全ページで認証必須（未認証はログインへリダイレクト）
- 登録すると、DB の trigger が `profiles` を 1 行作る。表示名とアイコンの決まり方は [er.md](er.md#プロフィール-profiles)。メール登録は `signUp` の `options.data.display_name` で表示名を渡す

## OAuth

ローカルでは有効化しない。クレデンシャルはコミットしない。本番は Supabase Cloud の Dashboard（Google は標準プロバイダ、LINE は Custom **OAuth2**（Manual）。Auto-discovery / OIDC は使わない。LINE の Web 用 ID トークンは HS256 で、Custom OIDC の ES256 検証に落ちる）。既存の Google / LINE クライアントのリダイレクト先は `https://hmkyrdkqqjmomggekxbj.supabase.co/auth/v1/callback`。

| 項目 | Google | LINE |
|------|--------|------|
| 種別 | 標準プロバイダ | 標準に無い。Custom **OAuth2**（Manual） |
| クライアント | `signInWithOAuth({ provider: 'google' })` | `signInWithOAuth({ provider: 'custom:line' })`。iPhone の自動ログイン失敗を避けるため、認可 URL に `disable_ios_auto_login=true` を付ける（Google には付けない） |
| 設定場所 | `config.toml` の `[auth.external.google]`（`enabled = false`）。本番 Dashboard | 本番 Dashboard の Custom Providers。identifier は `custom:line`。種別は OAuth2 / Manual。`config.toml` には書けない（`[auth.third_party.custom]` は、ほかの発行元のトークンを受け入れる設定で、別のもの） |
| シークレット | `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`（本番）。`client_id` は Google のクライアント ID | LINE チャネル ID / チャネルシークレット（Dashboard。リポジトリに置かない） |
| メールなし | 不可（既定） | あり得る。Dashboard で email optional。表示名は `name` 必須。scopes は `openid profile`（空だと LINE が `INVALID_SCOPE`） |

LINE の Custom OAuth2（Manual endpoints。本番 Dashboard。Auto-discovery は使わない）:

| 項目 | 値 |
|------|-----|
| Identifier | `custom:line` |
| 種別 | **Manual configuration**（Auto-discovery (OIDC) ではない） |
| Scopes | `openid profile`（必須。空にしない。メールが要るときだけ `email` を足す） |
| Issuer | `https://access.line.me`（Dashboard では必須。Manual なら OIDC 検証には使われない） |
| Authorization | `https://access.line.me/oauth2/v2.1/authorize` |
| Token | `https://api.line.me/oauth2/v2.1/token` |
| Userinfo | `https://api.line.me/oauth2/v2.1/userinfo` |
| JWKS URI | 空（Issuer で自動入力されたら消す） |

## メールとパスワード

メール登録・ログイン（パスワード）は Server Action から `signUp` / `signInWithPassword` を呼ぶ。スマホの LAN プレビューでも、ブラウザが `127.0.0.1` の Auth に直接届く必要はない。OAuth はクライアントから `signInWithOAuth`（共通は `web/src/lib/supabase/oauth.ts`）。callback の失敗は `auth` クエリでログイン／アカウント作成へ戻す。

パスワード再設定は `resetPasswordForEmail`。`redirectTo` は `/auth/callback?next=/reset-password`（許可リストは既存の callback）。メールのリンクは `code` のことも、ハッシュでトークンが付くこともある。callback がセッションを付けてから `/reset-password` で `updateUser({ password })`。変更後と、再設定画面の戻るはログアウトしてからログインへ。

メール確認: ローカルは `config.toml` の `enable_confirmations = false`。本番の Dashboard では確認あり（Supabase の既定メール。自前の SMTP は使わない）。

## リダイレクト

ローカルの許可リストは `config.toml` の `additional_redirect_urls`:

- コールバックパス: `/auth/callback`
- ローカル: `http://127.0.0.1:3000/auth/callback`、`http://localhost:3000/auth/callback`（再設定は `?next=/reset-password` を付ける）
- 本番: [https://our-mahjong-history.vercel.app/auth/callback](https://our-mahjong-history.vercel.app/auth/callback) を Dashboard の Site URL / Redirect URLs に足す。再設定も同じ callback（クエリ付きが弾かれるときだけ足す）
