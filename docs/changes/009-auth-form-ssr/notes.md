# 009 調査メモ

2026-12-31 に `main`（`0c78cba`、Next.js 16.5.3）で確認した。更新前の 16.3.1 でも同じエラーを確認しており、Next.js の更新が原因ではない。

## 原因

OAuth の戻り先 URL を、**描画中に** `window.location.origin` から組み立てている。`"use client"` の部品も最初の HTML はサーバーで描画されるので、`window` が無く例外になる。

| ファイル | 箇所 |
|----------|------|
| `web/src/components/LoginForm.tsx` | 22 行目の `callbackUrl(next)`。`<OAuthButtons redirectTo={callbackUrl(next)}>` で描画のたびに呼ぶ |
| `web/src/components/SignupForm.tsx` | 13 行目の `callbackUrl()`。`<OAuthButtons redirectTo={callbackUrl()}>` で描画のたびに呼ぶ |

次の `window` は問題ない。触らない。

- `web/src/components/AuthContinue.tsx`: `useEffect` の中だけ
- `web/src/lib/supabase/oauth.ts` の `window.location.assign`: ボタンを押した後だけ

## 影響

- サーバーが返す HTML は「読み込み中です。」（`web/src/app/loading.tsx`）だけ。入力欄もボタンも入らない
- ブラウザの JavaScript が描画し直すので、最終的にフォームは表示される。HTTP の状態は 200 のまま
- フォームが出るのは JavaScript の読み込み後になる
- 開かれるたびにサーバーのログへエラーが残る
- 今の E2E（E-01 / E-02 / E-03 / E-07）はブラウザで描画し直した後を見るため、合格してしまう

最初の HTML にある要素の数。本番とローカルの本番ビルドで同じだった。

| 画面 | `<input>` | `<button>` |
|------|-----------|------------|
| `/login` | 0 | 0 |
| `/signup` | 0 | 0 |
| `/forgot-password`（正常な例） | 5 | 1 |

`<input>` には、フォームの送信に使う非表示の欄も含む。

## 再現

コンテナの中で実行する。Supabase は起動しなくてよい。`web/.env.local` は要る。

```bash
bash scripts/in-container.sh 'cd web && npm run build && npm run start'
```

別の端末から見る。直る前は 0、直った後は 1 以上になる。`npm run start` の側に `ReferenceError: window is not defined` が出る。

```bash
curl -s http://localhost:3000/login | grep -o '<button' | wc -l
```

```bash
curl -s http://localhost:3000/signup | grep -o '<button' | wc -l
```

## 直し方の案（推奨）

戻り先 URL の組み立てを、描画中からボタンを押した時へ移す。

1. `web/src/lib/supabase/paths.ts` に `oauthCallbackUrl(origin, next)` を足す。既存の `recoveryCallbackUrl(origin)` と同じ形にする。`next` が `HOME_PATH` のときは `next` を付けない（今の動作）
2. `OAuthButtons` の `redirectTo` をやめ、`next` を受け取る。`startOAuth` の中で `oauthCallbackUrl(window.location.origin, next)` を呼ぶ
3. `LoginForm` は `next` をそのまま渡す。`SignupForm` は `HOME_PATH` を渡す（今も `next` を付けていない）
4. 両方の `callbackUrl` を消す

採らない案:

| 案 | 理由 |
|----|------|
| `typeof window === "undefined"` で空文字を返す | エラーは消えるが、描画中に環境で分岐する書き方が残る |
| `next/dynamic` の `ssr: false` | 最初の HTML にフォームが入らないまま |
| 環境変数でサイトの URL を固定する | プレビュー、ローカル、LAN のスマホで URL が違う |

## 変えてはいけない動作

- 戻り先 URL の値。`/login` は `<origin>/auth/callback`。`next` があれば `?next=<path>` が付く。`/signup` は常に `<origin>/auth/callback`
- `OAUTH_FROM_COOKIE` を `startOAuth` で書くこと。失敗時に戻る画面の判定に使う
- `safeNextPath` による `next` の検査（`web/src/app/login/page.tsx`）
