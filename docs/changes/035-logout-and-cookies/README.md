# 035 ログアウトと Cookie

状態: **作業中**

## 目的

ログインの情報を、サーバーだけが扱う形にそろえる。Cookie、ログインの開始、サーバーからの通信の決まりを決める。

## 1 Cookie と通信

| 対象 | 決定 |
|------|------|
| Supabase のクライアント | サーバーだけで使う。作る所は 1 つ（`web/src/lib/supabase/client.ts`）にし、Cookie と通信の決まりをここで付ける |
| Google / LINE のログインの開始 | Server Action で始める（[auth.md](../../auth.md#google-と-line)）。ブラウザは、返ってきた URL を開くだけ |
| Cookie の属性と名前 | `HttpOnly`、`SameSite=Lax`、`Secure`、名前の先頭に `__Host-`（[auth.md](../../auth.md#cookie)）。分かれた Cookie と、消すときの Cookie も同じ |
| `Secure` と `__Host-` を外すとき | Supabase の URL が `http://` のときだけ。手元と CI がこれに当たる。見分けるための設定は足さない |
| Cookie に入れるもの | アクセストークン、更新用のトークン、期限だけ。利用者の情報と、Google / LINE のトークンは入れない |
| ログインの途中の Cookie | Google / LINE で始めたときだけ作り、10 分で消える |
| 前の名前の Cookie | 使わない。どの画面を開いても消す |
| サーバーから Supabase への通信 | 別の場所への転送は追わず、失敗として扱う（[tech-stack.md](../../tech-stack.md#外との通信)） |
| 環境変数の名前 | 変えない。Supabase の 2 つの値はブラウザに届かなくなるが、公開してよい値で、名前を変えると、Vercel と手元の両方で入れ直しが要る |

採らなかった案:

- 開始を Route Handler にする: 更新は Server Action にそろえている。送信元の確認を自分で書くことにもなる
- `Secure` を付けるかを、要求のヘッダー（`x-forwarded-proto`）で決める: ヘッダーが無いと、付かない側に倒れる
- `Secure` を付けるかを、Vercel の環境変数（`VERCEL`）で決める: 渡さない設定にすると、付かない側に倒れる
- `NODE_ENV` で決める: 手元と CI では、ビルドした形でも `http://` で動かす
- 前の名前の Cookie を読み、新しい名前に移す: ログインし直さずに済むが、移す処理を、前の Cookie の期限（400 日）まで残すことになる

## 利用者への影響

本番に出すと、**全員が 1 度ログインし直す**。記録は変わらない。

| 本番に出たときの状態 | 動き |
|----------------------|------|
| ログイン中 | 次に画面を開くとログイン画面。ログインすると、開こうとした画面へ進む |
| メールのコードを受け取った後 | 前の画面で送ると「通信できませんでした。…」が出る。画面を開き直し、「コードを受け取っている方」から同じコードを入れると、ログインできる |
| Google / LINE の画面にいる | 戻ると「この方法ではログインできませんでした。」が出る。もう一度押すとログインできる |
| 前の画面を開いたままで、Google / LINE を押した | 同上 |

## 本番への出し方

034 をすべて出し、migration も反映した後に出す。この作業に migration は無い。Vercel、Supabase、Google、LINE の設定も変えない。

1. 出す前に、Vercel の `NEXT_PUBLIC_SUPABASE_URL` が、本番も検証用も `https://` で始まることを見る
2. マージし、アプリが出るのを待つ。自分でログインし直し、画面を開いて保存できることを見る
3. 前のアプリで作られたログインを、Supabase の SQL Editor で終わらせる。どのブラウザからも使われなくなるが、Auth には期限なしで残るため。日時は、2 のアプリが本番に出た時刻（Vercel の Deployments）にする。後にログインした人は、そのまま使える

   ```sql
   -- 先に数を見る
   select count(*) from auth.sessions where created_at < '2027-01-01 00:00+09';
   delete from auth.sessions where created_at < '2027-01-01 00:00+09';
   ```

前のアプリに戻すと、全員がもう一度ログインし直す。

## 正

| 種類 | ファイル |
|------|----------|
| 仕様 | [auth.md](../../auth.md#cookie)、[tech-stack.md](../../tech-stack.md)（環境変数、鍵と証明書、外との通信） |
| 画面 | [ui/auth.md](../../ui/auth.md#google-と-line) |
| E2E | [e2e-cases.md](../../e2e-cases.md#認証)（E-07、E-32、E-33） |

Cookie の属性、分かれた Cookie、`https://` のときの名前は Vitest（`web/src/lib/supabase/client.test.ts`）。ログインを始めるときの戻り先と送信元も Vitest（`web/src/lib/data/auth-actions.test.ts`）。

## 作業文書

- [tasks.md](tasks.md)
